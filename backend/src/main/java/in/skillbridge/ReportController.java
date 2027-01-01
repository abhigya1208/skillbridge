package in.skillbridge;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ReportController {
    private final JdbcTemplate db;
    ReportController(JdbcTemplate db) { this.db=db; }

    record Report(@NotBlank @Size(max=36) String jobId,
                  @NotNull @Pattern(regexp="JOB|EMPLOYER") String target,
                  @NotNull @Pattern(regexp="FAKE_JOB|SUSPICIOUS_EMPLOYER|FEES|MISLEADING|OTHER") String category,
                  @NotBlank @Size(max=1000) String details) {}

    @PostMapping("/api/student/reports")
    @ResponseStatus(HttpStatus.CREATED)
    void report(Principal student,@Valid @RequestBody Report form) {
        if (VerificationService.ID_NUMBER.matcher(form.details()).find())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Remove identity numbers before reporting.");
        int count=db.update("""
            INSERT INTO reports(id,student_id,target,category,details,job_id,employer_id,job_title,company)
            SELECT ?,?,?,?,?,id,employer_id,title,company FROM jobs WHERE id=? AND
            """+JobController.PUBLIC,UUID.randomUUID().toString(),student.getName(),form.target(),
            form.category(),form.details().strip(),form.jobId());
        if (count==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Vacancy no longer available.");
    }
}
