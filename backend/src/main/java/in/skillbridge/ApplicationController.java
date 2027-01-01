package in.skillbridge;

import java.security.Principal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class ApplicationController {
    private final JdbcTemplate db;
    private final ResumeStore files;
    ApplicationController(JdbcTemplate db,ResumeStore files) { this.db = db; this.files = files; }

    @PostMapping("/student/applications")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,String> apply(Principal student,@RequestParam String jobId,@RequestParam(required=false) String resumeId,
                             @RequestParam(required=false) MultipartFile file) {
        String owner = student.getName();
        var available = db.queryForList("SELECT id FROM jobs WHERE id=? AND "+JobController.PUBLIC+" FOR SHARE",String.class,jobId);
        if (available.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT,"This vacancy is no longer available.");
        if (db.queryForObject("SELECT COUNT(*) FROM applications WHERE student_id=? AND job_id=?",Integer.class,owner,jobId)>0)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"You have already applied to this vacancy.");
        if ((resumeId==null)==(file==null))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose one saved resume or upload a CV.");

        String key = resumeId!=null ? files.requirePersonal(resumeId,owner) : files.save(owner,file,true,null);
        String id = UUID.randomUUID().toString();
        db.update("INSERT INTO applications(id,student_id,job_id,resume_id) VALUES (?,?,?,?)",id,owner,available.getFirst(),key);
        return Map.of("id",id);
    }

    @GetMapping("/student/applications")
    List<?> submitted(Principal user) {
        return db.queryForList("""
            SELECT a.id,j.id AS jobId,j.title AS jobTitle,j.company,
                   IF(j.status='OPEN' AND (j.sample OR u.suspended OR ep.verification_status<>'VERIFIED'
                      OR BINARY ep.company<>BINARY j.company),'CLOSED',j.status) AS jobStatus,a.status,
                   a.created_at AS createdAt,r.filename,r.id AS resumeId
            FROM applications a JOIN jobs j ON j.id=a.job_id JOIN resumes r ON r.id=a.resume_id
            JOIN users u ON u.id=j.employer_id JOIN employer_profiles ep ON ep.user_id=u.id
            WHERE a.student_id=? ORDER BY a.created_at DESC
            """,user.getName());
    }

    @GetMapping("/employer/applications")
    List<?> applicants(Principal user) {
        return db.queryForList("""
            SELECT a.id,u.name,u.email,j.id AS jobId,j.title AS jobTitle,a.status,
                   a.created_at AS createdAt,r.filename,r.id AS resumeId
            FROM applications a JOIN jobs j ON j.id=a.job_id JOIN resumes r ON r.id=a.resume_id
            JOIN users u ON u.id=a.student_id WHERE j.employer_id=? ORDER BY a.created_at DESC
            """,user.getName());
    }

    @PatchMapping("/employer/applications/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeStatus(Principal user,@PathVariable String id,@RequestParam String status) {
        if (!Set.of("Submitted","Under Review","Shortlisted","Rejected","Selected").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid application status.");
        if (db.update("""
            UPDATE applications a JOIN jobs j ON j.id=a.job_id SET a.status=?
            WHERE a.id=? AND j.employer_id=?
            """,status,id,user.getName())==0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Application not found.");
    }
}
