package in.skillbridge;

import java.io.*;
import java.nio.file.Files;
import java.security.Principal;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api")
class AnalysisController {
    private final JdbcTemplate db;
    private final PdfTextExtractor pdf;
    private final ResumeParserService parser;
    private final SkillMatchingService matcher;
    private final ResumeStore resumes;
    private final GuidanceService guidance;

    AnalysisController(JdbcTemplate db, PdfTextExtractor pdf, ResumeParserService parser, SkillMatchingService matcher,
                       ResumeStore resumes, GuidanceService guidance) {
        this.db = db;
        this.pdf = pdf;
        this.parser = parser;
        this.matcher = matcher;
        this.resumes = resumes;
        this.guidance = guidance;
    }

    record Requirements(String description, String listed, String title) {}
    record Analysis(ResumeParserService.Candidate candidate, SkillMatchingService.Match match, GuidanceService.Preview guidance) {}

    @PostMapping(value="/analysis", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    Analysis uploaded(Authentication user, @RequestParam(required=false) MultipartFile file,
                      @RequestParam(required=false) String jobId,
                      @RequestParam(required=false) String title,
                      @RequestParam(required=false) String description,
                      @RequestParam(required=false) String resumeId) {
        if (file==null || resumeId!=null) throw bad("Choose a PDF file for one-time analysis.");
        var job = requirements(jobId,description,title);
        boolean student = user!=null && user.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_STUDENT"));
        return analyze(file::getInputStream,file.getOriginalFilename(),job,student ? user.getName() : null);
    }

    @PostMapping("/student/analysis")
    Analysis saved(Principal student, @RequestParam(required=false) String resumeId,
                   @RequestParam(required=false) String jobId, @RequestParam(required=false) String description,
                   @RequestParam(required=false) String title) {
        if (resumeId==null || resumeId.isBlank()) throw bad("Select one of your saved resumes.");
        var file = resumes.personalForAnalysis(resumeId,student.getName());
        var job = requirements(jobId,description,title);
        return analyze(() -> Files.newInputStream(file.path()), file.filename(),job,student.getName());
    }

    private Requirements requirements(String id,String text,String title) {
        if ((id==null)==(text==null)) throw bad("Choose a vacancy or enter a job description.");
        if (text!=null) {
            if (text.isBlank() || text.length()>5000) throw bad("Enter a job description of up to 5,000 characters.");
            return new Requirements(text,"",title);
        }
        var jobs = db.query("SELECT description,skills,title FROM jobs WHERE id=? AND status='OPEN' AND sample=FALSE",
            (rs,row) -> new Requirements(rs.getString("description"),rs.getString("skills"),rs.getString("title")),id);
        if (jobs.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"This vacancy is no longer open.");
        return jobs.getFirst();
    }

    @FunctionalInterface
    private interface Source { InputStream open() throws IOException; }

    private Analysis analyze(Source source,String name,Requirements job,String student) {
        try (InputStream input = source.open()) {
            var parsed = parser.parse(pdf.extract(input,name));
            var match = matcher.match(parsed.skillText(),job.description(),job.listed());
            var preview = student==null ? null : guidance.prepare(student,job.title(),parsed.candidate(),match);
            return new Analysis(parsed.candidate(),match,preview);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,"Could not read this PDF. Please try another file.");
        }
    }

    record GuidanceRequest(String analysisId, boolean consent, boolean includeBackground) {}

    @PostMapping("/student/guidance")
    JsonNode guidance(Principal student, @RequestBody GuidanceRequest request) {
        if (!request.consent()) throw bad("Please review and agree to share the selected details with Google Gemini.");
        return guidance.generate(student.getName(),request.analysisId(),request.includeBackground());
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);
    }
}
