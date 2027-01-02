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

    static final String PENDING_MESSAGE="Your account is currently under verification. Our team is reviewing your submitted documents. This process usually takes up to 48 hours. You will be able to access your employer account once your verification is approved.";
    private static final Set<String> REQUIRED=Set.of("identity","pan","business");
    private static final Set<String> BUSINESS=Set.of("GST","UDYAM","REGISTRATION","SHOP","TRADE","PARTNERSHIP","OTHER");
    private static final Set<String> RESUBMIT=Set.of("NOT_SUBMITTED","REJECTED","CORRECTION_REQUESTED");

    record Submission(String name, String company, String mobile, String address, String identityType,
                      Boolean gstRegistered, String businessType, String explanation,
                      boolean consent, Boolean masked, Map<String,String> uploads) {}

    Map<String,Object> status(String owner) {
        var result=db.queryForMap("""
            SELECT e.verification_status AS status FROM employer_profiles e WHERE e.user_id=?
            """,owner);
        String state=(String)result.get("status");
        if ("PENDING".equals(state)) result.put("message",PENDING_MESSAGE);
        if (RESUBMIT.contains(state)) {
            result.put("details",db.queryForMap("""
                SELECT u.name,e.company,e.mobile,e.business_address AS address
                FROM users u JOIN employer_profiles e ON e.user_id=u.id WHERE u.id=?
                """,owner));
            if (!"NOT_SUBMITTED".equals(state)) {
                result.put("reason",db.queryForObject("""
                    SELECT reason FROM employer_verifications WHERE employer_id=? AND status=?
                    ORDER BY consent_at DESC LIMIT 1
                    """,String.class,owner,state));
            }
        }
        return result;
    }

    String latest(String owner) {
        return db.queryForObject("""
            SELECT COALESCE((SELECT id FROM employer_verifications WHERE employer_id=?
            ORDER BY consent_at DESC LIMIT 1),'')
            """,String.class,owner);
    }

    // Only opaque receipts leave the server. The registering browser must also present its CSRF token.
    String stage(String browser,String kind,boolean consent,MultipartFile file) {
        if (!consent) throw invalid("Please consent before uploading documents.");
        if (!REQUIRED.contains(kind) && !kind.matches("extra[1-5]")) throw invalid("Invalid document slot.");
        if (!vault.configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Private document storage is not configured.");
        var upload=vault.validate(file);
        String id=UUID.randomUUID().toString();
        db.update("""
            INSERT INTO verification_uploads(id,owner_hash,kind,media_type,ciphertext,expires_at)
            VALUES (?,?,?,?,?,NOW(3)+INTERVAL 30 MINUTE)
            """,id,browser,kind,upload.type(),vault.seal("upload:"+kind+":"+id,upload.bytes()));
        return id;
    }

    private void required(String value,int max,String label) {
        if (value==null || value.isBlank() || value.length()>max || ID_NUMBER.matcher(value).find())
            throw invalid("Check "+label+" and omit identity numbers.");
    }

    void validate(Submission form,String browser) {
        if (form==null || !form.consent()) throw invalid("Submit the required documents with consent.");
        required(form.name(),100,"your name");
        required(form.company(),100,"your company");
        required(form.address(),300,"the business address");
        if (form.mobile()==null || !form.mobile().matches("(?:[+]91)?[6-9][0-9]{9}"))
            throw invalid("Enter a 10-digit Indian mobile number, optionally beginning with +91.");
        if (!Set.of("MASKED_AADHAAR","OTHER").contains(Objects.toString(form.identityType(),""))
                || ("MASKED_AADHAAR".equals(form.identityType()) && !Boolean.TRUE.equals(form.masked())))
            throw invalid("Choose a valid government ID. Only masked Aadhaar is accepted.");
        if (form.gstRegistered()==null || !BUSINESS.contains(Objects.toString(form.businessType(),""))
                || form.gstRegistered()!="GST".equals(form.businessType()))
            throw invalid("Choose the business proof that matches your GST registration.");
        if ("OTHER".equals(form.businessType()) || "OTHER".equals(form.identityType()))
            required(form.explanation(),500,"the alternative proof explanation");
        var proofs=form.uploads();
        if (proofs==null || !proofs.keySet().containsAll(REQUIRED) || proofs.size()>8 ||
                new HashSet<>(proofs.values()).size()!=proofs.size())
            throw invalid("Provide separate government ID, PAN and business proofs with up to five supporting documents.");
        for (var entry:proofs.entrySet()) {
            String kind=entry.getKey(), id=entry.getValue();
            if ((!REQUIRED.contains(kind) && !kind.matches("extra[1-5]")) || id==null || !id.matches("[a-f0-9-]{36}") ||
                db.queryForList("""
                    SELECT id FROM verification_uploads WHERE id=? AND owner_hash=? AND kind=?
                    AND expires_at>NOW(3) FOR UPDATE
                    """,id,browser,kind).isEmpty())
                throw invalid("A document is invalid or expired. Please submit the files again.");
        }
    }

    void discard(Submission form) {
        for (var id:form.uploads().values()) db.update("DELETE FROM verification_uploads WHERE id=?",id);
    }

    @Transactional
    void resubmit(String owner,String previous,Submission form,String browser) {
        var profile=db.queryForMap("""
            SELECT ep.verification_status,u.suspended FROM employer_profiles ep
            JOIN users u ON u.id=ep.user_id WHERE u.id=? FOR UPDATE
            """,owner);
        if (Boolean.TRUE.equals(profile.get("suspended")) || !RESUBMIT.contains(profile.get("verification_status"))
                || !latest(owner).equals(previous))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Your verification status changed. Sign in again.");
        validate(form,browser);
        db.update("UPDATE users SET name=? WHERE id=?",form.name().strip(),owner);
        submit(owner,form);
    }

    // Called inside the registration or resubmission transaction, with all receipts locked.
    void submit(String owner,Submission form) {
        String request=UUID.randomUUID().toString();
        String note="OTHER".equals(form.identityType()) || "OTHER".equals(form.businessType()) ? form.explanation().strip() : null;
        db.update("""
            INSERT INTO employer_verifications(id,employer_id,identity_type,business_type,explanation,expires_at)
            VALUES (?,?,?,?,?,NOW(3)+INTERVAL 30 DAY)
            """,request,owner,form.identityType(),form.businessType(),note);
        for (var entry:form.uploads().entrySet()) {
            String kind=entry.getKey(),id=entry.getValue();
            var row=db.queryForMap("SELECT media_type,ciphertext FROM verification_uploads WHERE id=?",id);
            byte[] content=vault.open("upload:"+kind+":"+id,(byte[])row.get("ciphertext"));
            db.update("INSERT INTO verification_documents(id,request_id,kind,media_type,ciphertext) VALUES (?,?,?,?,?)",
                id,request,kind,row.get("media_type"),vault.seal(request+":"+kind+":"+id,content));
        }
        discard(form);
        db.update("""
            UPDATE employer_profiles SET verification_status='PENDING',company=?,mobile=?,business_address=? WHERE user_id=?
            """,form.company().strip(),form.mobile(),form.address().strip(),owner);
        audit.record(owner,"VERIFICATION_SUBMITTED",request);
    }

    @Transactional
    ResponseEntity<byte[]> download(String actor,String id) {
        var docs=db.queryForList("""
            SELECT d.kind,d.media_type,d.ciphertext,d.request_id FROM verification_documents d
            JOIN employer_verifications v ON v.id=d.request_id WHERE d.id=? AND v.status='PENDING'
            AND v.expires_at>NOW(3) FOR SHARE
            """,id);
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
    void decide(String actor,String id,String decision,String reason,boolean reviewed) {
        if (!Set.of("VERIFIED","REJECTED","CORRECTION_REQUESTED").contains(decision)) throw invalid("Choose a verification decision.");
        String note="VERIFIED".equals(decision) ? "" : Objects.toString(reason,"").strip();
        if (!"VERIFIED".equals(decision)) required(note,500,"the reason");
        var owners=db.queryForList("""
            SELECT v.employer_id FROM employer_verifications v JOIN users u ON u.id=v.employer_id
            JOIN employer_profiles e ON e.user_id=u.id WHERE v.id=? AND v.status='PENDING'
            AND v.expires_at>NOW(3) AND e.verification_status='PENDING' AND u.suspended=FALSE FOR UPDATE
            """,String.class,id);
        if(owners.isEmpty()) throw unavailable();
        if ("VERIFIED".equals(decision)) {
            var docs=db.queryForList("""
                SELECT d.kind,(SELECT COUNT(*) FROM admin_audit_logs a WHERE a.target_id=d.id
                    AND a.action='DOCUMENT_ACCESSED' AND a.actor_id=?) AS opened
                FROM verification_documents d WHERE d.request_id=?
                """,actor,id);
            if (!reviewed || !docs.stream().map(d->d.get("kind")).toList().containsAll(REQUIRED)
                || docs.stream().anyMatch(d->((Number)d.get("opened")).intValue()==0))
                throw invalid("Review all submitted documents, including separate ID, PAN and business proof, before approving.");
        }
        db.update("""
            UPDATE employer_verifications SET status=?,reason=?,reviewed_at=NOW(3),reviewer_id=?,explanation=NULL WHERE id=?
            """,decision,note,actor,id);
        // Even a session from the previous V07 workflow must not become a portal session on approval.
        db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=? AND revoked=FALSE",owners.getFirst());
        db.update("UPDATE employer_profiles SET verification_status=? WHERE user_id=?",decision,owners.getFirst());
        purge(id);
        audit.record(actor,"VERIFICATION_"+decision,id);
    }

    private void purge(String id) {
        db.update("DELETE FROM verification_documents WHERE request_id=?",id);
    }

    void identityChanged(String owner) {
        db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=?",owner);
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
        db.update("DELETE FROM verification_uploads WHERE expires_at<=NOW(3)");
        for (var row:db.queryForList("""
            SELECT id,employer_id FROM employer_verifications WHERE status='PENDING' AND expires_at<=NOW(3) FOR UPDATE
            """)) {
            cancel((String)row.get("id"),"EXPIRED",null);
            db.update("UPDATE employer_profiles SET verification_status='NOT_SUBMITTED' WHERE user_id=? AND verification_status='PENDING'",row.get("employer_id"));
        }
    }
}
