package in.skillbridge;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
class AdminController {
    private final JdbcTemplate db;
    private final AuditLog audit;
    AdminController(JdbcTemplate db,AuditLog audit) { this.db=db; this.audit=audit; }

    @GetMapping("/dashboard")
    Map<String,Object> dashboard() {
        var totals=db.queryForMap("""
            SELECT
            (SELECT COUNT(*) FROM users WHERE role='STUDENT') AS students,
            COUNT(*) AS employers,
            COUNT(IF(u.suspended=FALSE AND e.verification_status='VERIFIED',1,NULL)) AS verified,
            (SELECT COUNT(*) FROM employer_verifications v JOIN users a ON a.id=v.employer_id
             WHERE v.status='PENDING' AND v.expires_at>NOW(3) AND a.suspended=FALSE) AS pending,
            COUNT(IF(u.suspended=FALSE AND e.verification_status='REJECTED',1,NULL)) AS rejected,
            COUNT(IF(u.suspended,1,NULL)) AS suspended,
            (SELECT COUNT(DISTINCT job_id) FROM reports WHERE target='JOB') AS reportedJobs,
            (SELECT COUNT(DISTINCT employer_id) FROM reports WHERE target='EMPLOYER') AS reportedEmployers,
            (SELECT COUNT(*) FROM reports WHERE status='PENDING') AS openReports
            FROM employer_profiles e JOIN users u ON u.id=e.user_id WHERE u.role='EMPLOYER' AND u.password_hash IS NOT NULL
            """);
        totals.put("activeJobs",db.queryForObject("SELECT COUNT(*) FROM jobs WHERE "+JobController.PUBLIC,Integer.class));
        return totals;
    }

    @GetMapping("/employers")
    List<?> employers() {
        return db.queryForList("""
            SELECT u.id,u.name,u.email,u.suspended,u.created_at AS registeredAt,e.mobile,e.business_address AS address,
                   e.company,e.designation,e.industry,e.location,e.website,
                   e.verification_status AS verificationStatus
            FROM users u JOIN employer_profiles e ON e.user_id=u.id WHERE u.role='EMPLOYER'
            AND u.password_hash IS NOT NULL ORDER BY u.created_at DESC,u.id
            """);
    }

    @GetMapping("/verifications")
    List<?> requests() {
        var requests=db.queryForList("""
            SELECT v.id,v.employer_id AS employerId,u.name,u.email,e.company,e.designation,e.location,e.industry,e.website,
                u.created_at AS registeredAt,e.mobile,e.business_address AS address,v.status,
                v.identity_type AS identityType,v.business_type AS businessType,v.explanation,
                v.consent_at AS submittedAt,v.expires_at AS expiresAt
            FROM employer_verifications v JOIN employer_profiles e ON e.user_id=v.employer_id
            JOIN users u ON u.id=e.user_id
            WHERE v.status='PENDING' AND v.expires_at>NOW(3) AND u.suspended=FALSE ORDER BY v.consent_at
            """);
        var files=db.queryForList("""
            SELECT d.id,d.request_id,d.kind FROM verification_documents d
            JOIN employer_verifications v ON d.request_id=v.id JOIN users u ON u.id=v.employer_id
            WHERE v.status='PENDING' AND v.expires_at>NOW(3) AND u.suspended=FALSE
            ORDER BY FIELD(d.kind,'identity','pan','business')=0,FIELD(d.kind,'identity','pan','business'),d.kind
            """).stream().collect(java.util.stream.Collectors.groupingBy(row->row.get("request_id")));
        for (var row:requests) row.put("documents",files.getOrDefault(row.get("id"),List.of()));
        return requests;
    }

    @GetMapping("/students")
    List<?> students() {
        return db.queryForList("""
            SELECT u.id,u.name,u.email,u.suspended,p.college,p.course FROM users u
            JOIN student_profiles p ON p.user_id=u.id WHERE u.role='STUDENT' ORDER BY u.name
            """);
    }

    record AccountChange(@NotNull Boolean suspended) {}
    @PatchMapping("/users/{id}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void change(Principal admin,@PathVariable String id,@Valid @RequestBody AccountChange change) {
        if(db.update("""
            UPDATE users SET suspended=? WHERE id=? AND role IN ('STUDENT','EMPLOYER') AND password_hash IS NOT NULL
              AND suspended<>?
            """,change.suspended(),id,change.suspended())!=1) throw unavailable();
        db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=? AND revoked=FALSE",id);
        audit.record(admin.getName(),change.suspended() ? "ACCOUNT_SUSPENDED" : "ACCOUNT_RESTORED",id);
    }

    @GetMapping("/jobs")
    List<?> jobs() {
        return db.queryForList("""
            SELECT j.id,j.title,j.company,j.location,j.description,j.skills,j.status,j.employer_id AS employerId,
                u.email,u.suspended,e.verification_status AS verificationStatus,e.company AS profileCompany
            FROM jobs j JOIN users u ON u.id=j.employer_id JOIN employer_profiles e ON e.user_id=u.id
            WHERE j.sample=FALSE AND j.status<>'DELETED' ORDER BY j.created_at DESC
            """);
    }

    @DeleteMapping("/jobs/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(Principal admin,@PathVariable String id) {
        if(db.update("UPDATE jobs SET status='DELETED',removed_by_admin=TRUE WHERE id=? AND sample=FALSE AND status<>'DELETED'",id)!=1)
            throw unavailable();
        audit.record(admin.getName(),"JOB_REMOVED",id);
    }

    @GetMapping("/reports")
    List<?> reports() {
        return db.queryForList("""
            SELECT r.id,r.target,r.category,r.details,r.status,r.created_at AS createdAt,r.job_title AS title,
                r.job_id AS jobId,r.company,r.employer_id AS employerId,j.status AS jobStatus,j.description,u.suspended,
                s.name AS reporter,s.email AS reporterEmail
            FROM reports r JOIN jobs j ON j.id=r.job_id JOIN users u ON u.id=r.employer_id JOIN users s ON s.id=r.student_id
            ORDER BY r.status='PENDING' DESC,r.created_at DESC
            """);
    }

    record ReportStatus(@NotNull @Pattern(regexp="PENDING|RESOLVED|DISMISSED") String status) {}
    @PatchMapping("/reports/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeReport(Principal admin,@PathVariable String id,@Valid @RequestBody ReportStatus form) {
        if(db.update("UPDATE reports SET status=? WHERE id=?",form.status(),id)!=1) throw unavailable();
        audit.record(admin.getName(),"REPORT_"+form.status(),id);
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,"Record unavailable or already updated. Refresh the list.");
    }
}
