package in.skillbridge;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
class VerificationService {
    private final JdbcTemplate db;
    private final PrivateFiles vault;
    private final AuditLog audit;
    static final Pattern ID_NUMBER=Pattern.compile("(?<!\\d)\\d{4}[\\s-]?\\d{4}[\\s-]?\\d{4}(?!\\d)");

    VerificationService(JdbcTemplate db,PrivateFiles vault,AuditLog audit) {
        this.db=db;
        this.vault=vault;
        this.audit=audit;
    }

    private ResponseStatusException invalid(String reason) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,reason); }
    private ResponseStatusException unavailable() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"Request unavailable."); }

    Map<String,Object> status(String owner) {
        var result=db.queryForMap("""
            SELECT verification_status AS status FROM employer_profiles WHERE user_id=?
            """,owner);
        result.put("configured",vault.configured());
        var latest=db.queryForList("""
            SELECT id,status,reason,consent_at AS submittedAt,expires_at AS expiresAt
            FROM employer_verifications WHERE employer_id=? ORDER BY consent_at DESC LIMIT 1
            """,owner);
        if (!latest.isEmpty()) {
            var row=latest.getFirst();
            if ("REJECTED".equals(result.get("status"))) result.put("reason",row.get("reason"));
            if ("PENDING".equals(result.get("status"))) {
                result.put("submittedAt",row.get("submittedAt"));
                result.put("expiresAt",row.get("expiresAt"));
                result.put("documents",db.queryForList("SELECT id,kind FROM verification_documents WHERE request_id=?",row.get("id")));
            }
        }
        return result;
    }

    @Transactional
    void submit(String owner,String identityType,String businessType,String explanation,
                boolean consent,MultipartFile identity,MultipartFile business) {
        if (!consent) throw invalid("Consent is required before submitting documents.");
        if (!Set.of("MASKED_AADHAAR","PAN","OTHER").contains(identityType)
            || !Set.of("GST","UDYAM","REGISTRATION","OTHER").contains(businessType)) throw invalid("Choose valid proof types.");
        boolean other="OTHER".equals(identityType) || "OTHER".equals(businessType);
        String note=other ? explanation.strip() : "";
        if (other && (note.isBlank() || note.length()>500 || ID_NUMBER.matcher(note).find()))
            throw invalid("Explain alternative documents in up to 500 characters. Omit identity numbers.");
        if (!vault.configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Private document storage is not configured.");
        var idFile=vault.validate(identity);
        var companyFile=vault.validate(business);
        var profile=db.queryForMap("""
            SELECT ep.verification_status,ep.company,ep.location,ep.designation,u.suspended
            FROM employer_profiles ep JOIN users u ON u.id=ep.user_id WHERE u.id=? FOR UPDATE
            """,owner);
        if (Boolean.TRUE.equals(profile.get("suspended")) || !Set.of("NOT_SUBMITTED","REJECTED").contains(profile.get("verification_status")))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"This account cannot submit a new request right now.");
        for (String field:List.of("company","designation","location"))
            if (Objects.toString(profile.get(field),"").isBlank()) throw invalid("Complete your company, designation and location in My profile first.");
        String id=UUID.randomUUID().toString();
        db.update("""
            INSERT INTO employer_verifications(id,employer_id,identity_type,business_type,explanation,expires_at)
            VALUES (?,?,?,?,?,NOW(3)+INTERVAL 30 DAY)
            """,id,owner,identityType,businessType,note);
        store(id,"identity",idFile);
        store(id,"business",companyFile);
        db.update("UPDATE employer_profiles SET verification_status='PENDING' WHERE user_id=?",owner);
        audit.record(owner,"VERIFICATION_SUBMITTED",id);
    }

    private void store(String request,String kind,PrivateFiles.Upload file) {
        String id=UUID.randomUUID().toString();
        db.update("INSERT INTO verification_documents(id,request_id,kind,media_type,ciphertext) VALUES (?,?,?,?,?)",
            id,request,kind,file.type(),vault.seal(request+":"+kind+":"+id,file.bytes()));
    }

    @Transactional
    ResponseEntity<byte[]> download(String actor,String id,boolean admin) {
        var docs=db.queryForList("""
            SELECT d.kind,d.media_type,d.ciphertext,d.request_id FROM verification_documents d
            JOIN employer_verifications v ON v.id=d.request_id WHERE d.id=? AND v.status='PENDING'
            AND v.expires_at>NOW(3) AND (? OR v.employer_id=?) FOR SHARE
            """,id,admin,actor);
        if (docs.isEmpty()) throw unavailable();
        var doc=docs.getFirst();
        String kind=(String)doc.get("kind"), type=(String)doc.get("media_type");
        byte[] data=vault.open(doc.get("request_id")+":"+kind+":"+id,(byte[])doc.get("ciphertext"));
        audit.record(actor,"DOCUMENT_ACCESSED",id);
        String ext=switch(type) { case "application/pdf" -> "pdf"; case "image/jpeg" -> "jpg"; default -> "png"; };
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_OCTET_STREAM)
            .header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(kind+"-proof."+ext).build().toString())
            .body(data);
    }

    @Transactional
    void decide(String actor,String id,String decision,String reason) {
        if (!Set.of("VERIFIED","REJECTED").contains(decision)) throw invalid("Choose approve or reject.");
        String note="REJECTED".equals(decision) ? Objects.toString(reason,"").strip() : "";
        if ("REJECTED".equals(decision) && (note.isBlank() || note.length()>500 || ID_NUMBER.matcher(note).find()))
            throw invalid("Give a rejection reason without identity numbers, up to 500 characters.");
        var owners=db.queryForList("""
            SELECT v.employer_id FROM employer_verifications v JOIN users u ON u.id=v.employer_id
            JOIN employer_profiles e ON e.user_id=u.id WHERE v.id=? AND v.status='PENDING'
            AND v.expires_at>NOW(3) AND e.verification_status='PENDING' AND u.suspended=FALSE FOR UPDATE
            """,String.class,id);
        if(owners.isEmpty()) throw unavailable();
        if ("VERIFIED".equals(decision) && db.queryForObject("""
            SELECT COUNT(DISTINCT d.id) FROM verification_documents d JOIN admin_audit_logs a
            ON a.target_id=d.id AND a.action='DOCUMENT_ACCESSED' AND a.actor_id=? WHERE d.request_id=?
            """,Integer.class,actor,id)!=2)
            throw invalid("Open both verification documents before approving.");
        db.update("""
            UPDATE employer_verifications SET status=?,reason=?,reviewed_at=NOW(3),reviewer_id=?,explanation=NULL WHERE id=?
            """,decision,note,actor,id);
        db.update("UPDATE employer_profiles SET verification_status=? WHERE user_id=?",decision,owners.getFirst());
        purge(id);
        audit.record(actor,"VERIFICATION_"+decision,id);
    }

    private void purge(String id) {
        db.update("DELETE FROM verification_documents WHERE request_id=?",id);
    }

    void identityChanged(String owner) {
        for (String id:db.queryForList("SELECT id FROM employer_verifications WHERE employer_id=? AND status='PENDING' FOR UPDATE",String.class,owner))
            cancel(id,"WITHDRAWN",owner);
        db.update("UPDATE employer_profiles SET verification_status='NOT_SUBMITTED' WHERE user_id=?",owner);
        audit.record(owner,"IDENTITY_CHANGED",owner);
    }

    private void cancel(String id,String state,String actor) {
        if (db.update("UPDATE employer_verifications SET status=?,explanation=NULL WHERE id=? AND status='PENDING'",state,id)==1) {
            purge(id);
            audit.record(actor,"VERIFICATION_"+state,id);
        }
    }

    @Scheduled(fixedDelay=60000)
    @Transactional
    public void expire() {
        for (var row:db.queryForList("""
            SELECT id,employer_id FROM employer_verifications WHERE status='PENDING' AND expires_at<=NOW(3) FOR UPDATE
            """)) {
            cancel((String)row.get("id"),"EXPIRED",null);
            db.update("UPDATE employer_profiles SET verification_status='NOT_SUBMITTED' WHERE user_id=? AND verification_status='PENDING'",row.get("employer_id"));
        }
    }
}
