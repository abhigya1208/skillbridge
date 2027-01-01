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
@RequestMapping("/api")
class JobController {
    // All public reads, analysis, reports and applications use the same visibility rule.
    static final String PUBLIC = """
        jobs.status='OPEN' AND jobs.sample=FALSE AND jobs.removed_by_admin=FALSE
        AND EXISTS (SELECT 1 FROM employer_profiles ep JOIN users u ON u.id=ep.user_id
          WHERE ep.user_id=jobs.employer_id AND ep.verification_status='VERIFIED'
          AND u.suspended=FALSE AND BINARY ep.company=BINARY jobs.company)
        """;
    private final JdbcTemplate db;
    JobController(JdbcTemplate db) { this.db = db; }

    record Vacancy(@NotBlank @Size(max=100) String title, @NotBlank @Size(max=100) String company,
                   @NotBlank @Size(max=100) String location,
                   @NotNull @Pattern(regexp="Internship|Full-time|Part-time|Contract") String type,
                   @NotEmpty @Size(max=12) List<@NotBlank @Size(max=50) @Pattern(regexp="[^,\\p{Cntrl}]+") String> skills,
                   @NotBlank @Size(max=5000) String description) {
        String skillsText() {
            String value = String.join(", ",skills.stream().map(String::strip).distinct().toList());
            if (value.length()>400) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use up to 400 characters for skills.");
            return value;
        }
    }

    private List<Map<String,Object>> jobs(String criteria, Object... params) {
        var rows = db.queryForList("""
            SELECT id,title,company,location,employment_type AS type,skills,description,status
            FROM jobs WHERE
            """ + criteria + " ORDER BY created_at DESC",params);
        for (var row : rows) row.put("skills",row.get("skills").toString().split(", *"));
        return rows;
    }

    @GetMapping("/jobs")
    List<?> open() { return jobs(PUBLIC); }

    @GetMapping("/employer/jobs")
    List<?> mine(Principal user) { return jobs("employer_id=? AND status<>'DELETED'",user.getName()); }

    private String company(Principal owner,Vacancy job) {
        var names=db.queryForList("""
            SELECT ep.company FROM employer_profiles ep JOIN users u ON ep.user_id=u.id
            WHERE ep.user_id=? AND ep.verification_status='VERIFIED' AND u.suspended=FALSE FOR SHARE
            """,String.class,owner.getName());
        if (names.isEmpty() || !names.getFirst().equals(job.company().strip()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Use your verified company name.");
        return names.getFirst();
    }

    @PostMapping("/employer/jobs")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,String> publish(Principal user,@Valid @RequestBody Vacancy v) {
        String id = UUID.randomUUID().toString();
        db.update("""
            INSERT INTO jobs(id,employer_id,title,company,location,employment_type,skills,description)
            VALUES (?,?,?,?,?,?,?,?)
            """,id,user.getName(),v.title().strip(),company(user,v),v.location().strip(),v.type(),v.skillsText(),v.description().strip());
        return Map.of("id",id);
    }

    @PutMapping("/employer/jobs/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(Principal user,@PathVariable String id,@Valid @RequestBody Vacancy v) {
        requireOwned(db.update("""
            UPDATE jobs SET title=?,company=?,location=?,employment_type=?,skills=?,description=?
            WHERE id=? AND employer_id=? AND status<>'DELETED'
            """,v.title().strip(),company(user,v),v.location().strip(),v.type(),v.skillsText(),v.description().strip(),id,user.getName()));
    }

    @PatchMapping("/employer/jobs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeStatus(Principal user,@PathVariable String id,@RequestParam String status) {
        if (!Set.of("OPEN","CLOSED").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid vacancy status.");
        setStatus(user.getName(),id,status);
    }

    @DeleteMapping("/employer/jobs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Principal user,@PathVariable String id) {
        setStatus(user.getName(),id,"DELETED");
    }

    private void setStatus(String owner,String id,String status) {
        requireOwned(db.update("UPDATE jobs SET status=? WHERE id=? AND employer_id=? AND status<>'DELETED'",status,id,owner));
    }

    private void requireOwned(int changed) {
        if (changed==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Vacancy not found.");
    }
}
