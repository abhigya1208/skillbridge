package in.skillbridge;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.security.Principal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/employer/jobs/{jobId}")
class ScreeningController {
    private final JdbcTemplate db;
    private final ResumeStore files;
    private final PdfTextExtractor extractor;
    private final ResumeParserService parser;
    private final SkillMatchingService matcher;

    ScreeningController(JdbcTemplate db, ResumeStore files, PdfTextExtractor extractor,
                        ResumeParserService parser, SkillMatchingService matcher) {
        this.db=db;
        this.files=files;
        this.extractor=extractor;
        this.parser=parser;
        this.matcher=matcher;
    }

    record Batch(@NotEmpty @Size(max=5) List<@NotBlank @Size(max=36) String> resumeIds) {}
    record Result(String resumeId, String name, List<String> matchingSkills, List<String> missingSkills,
                  BigDecimal matchPercentage, boolean shortlisted, String error) {}
    private record Source(String id, String name, boolean shortlisted) {}

    @PostMapping("/screening")
    List<Result> screen(Principal employer, @PathVariable String jobId, @Valid @RequestBody Batch batch) {
        String owner = employer.getName();
        var jobs = db.queryForList("""
            SELECT description,skills FROM jobs WHERE id=? AND employer_id=? AND status<>'DELETED'
            """,jobId,owner);
        if (jobs.isEmpty()) throw missing();

        // Authorize the whole batch before opening a file. A different vacancy of the
        // same employer does not grant access to its applicants in this screening.
        var ids = batch.resumeIds();
        var params = new ArrayList<String>(List.of(jobId,jobId,owner,jobId));
        params.addAll(ids);
        var sources = db.query("""
            SELECT r.id,u.name,IF(a.id IS NULL,d.resume_id IS NOT NULL,a.status='Shortlisted') AS shortlisted
            FROM resumes r
            LEFT JOIN applications a ON a.resume_id=r.id AND a.job_id=?
            LEFT JOIN users u ON u.id=a.student_id
            LEFT JOIN direct_shortlists d ON d.resume_id=r.id AND d.job_id=?
            WHERE (a.id IS NOT NULL OR (r.kind='direct' AND r.owner_id=? AND (r.job_id IS NULL OR r.job_id=?)))
            AND r.id IN (
            """ + String.join(",",Collections.nCopies(ids.size(),"?")) + ")",
            (rs,n) -> new Source(rs.getString("id"),rs.getString("name"),rs.getBoolean("shortlisted")),
            params.toArray());
        if (sources.size()!=ids.size()) throw missing();
        var job = jobs.getFirst();
        var compare = matcher.forJob((String)job.get("description"),(String)job.get("skills"));
        var results = new ArrayList<Result>();
        for (Source source : sources) {
            String error;
            try {
                var file = files.find(source.id(),owner);
                if (!file.filename().toLowerCase(Locale.ROOT).endsWith(".pdf")) {
                    error = "DOCX file. Review the downloaded CV manually.";
                } else try (var in = Files.newInputStream(file.path())) {
                    var parsed = parser.parse(extractor.extract(in,file.filename()));
                    var match = compare.apply(parsed.skillText());
                    String name = source.name()!=null ? source.name() : parsed.candidate().name();
                    results.add(new Result(source.id(),name,match.matchingSkills(),match.missingSkills(),
                        match.matchPercentage(),source.shortlisted(),null));
                    continue;
                }
            } catch (IOException ex) {
                error = "This file could not be opened.";
            } catch (ResponseStatusException ex) {
                if (ex.getStatusCode().value()==429) throw ex;
                error = ex.getReason();
            }
            results.add(new Result(source.id(),source.name(),List.of(),List.of(),null,source.shortlisted(),error));
        }
        return results;
    }

    @PutMapping("/shortlist/{resumeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void shortlist(Principal employer, @PathVariable String jobId, @PathVariable String resumeId,
                   @RequestParam boolean selected) {
        var rows = db.queryForList("""
            SELECT r.id FROM jobs j JOIN resumes r ON r.owner_id=j.employer_id
            WHERE j.id=? AND j.employer_id=? AND j.status<>'DELETED' AND r.id=? AND r.kind='direct'
              AND (r.job_id IS NULL OR r.job_id=j.id)
            """,jobId,employer.getName(),resumeId);
        if (rows.isEmpty()) throw missing();
        if (selected) db.update("INSERT IGNORE INTO direct_shortlists(job_id,resume_id) VALUES (?,?)",jobId,resumeId);
        else db.update("DELETE FROM direct_shortlists WHERE job_id=? AND resume_id=?",jobId,resumeId);
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,"Vacancy or resume unavailable. Refresh your dashboard.");
    }
}
