package in.skillbridge;

import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.util.*;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class ResumeController {
    private final JdbcTemplate db;
    private final ResumeStore files;

    ResumeController(JdbcTemplate db,ResumeStore files) { this.db = db; this.files = files; }

    @GetMapping("/student/resumes")
    List<?> personal(Principal user) {
        return db.queryForList("""
            SELECT id,filename,size_bytes AS size,created_at AS createdAt FROM resumes
            WHERE owner_id=? AND kind='personal' AND removed=FALSE ORDER BY created_at DESC
            """,user.getName());
    }

    @PostMapping("/student/resumes")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Map<String,String> upload(Principal user,@RequestParam MultipartFile file,@RequestParam(required=false) String replaceId) {
        if (replaceId!=null) files.remove(replaceId,user.getName());
        return Map.of("id",files.save(user.getName(),file,true,null));
    }

    @DeleteMapping("/student/resumes/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(Principal user,@PathVariable String id) { files.remove(id,user.getName()); }

    @GetMapping("/employer/resumes")
    List<?> external(Principal user) {
        return db.queryForList("""
            SELECT r.id,r.filename,r.created_at AS createdAt,r.job_id AS jobId,j.title AS jobTitle FROM resumes r
            LEFT JOIN jobs j ON r.job_id=j.id WHERE r.owner_id=? AND r.kind='direct' ORDER BY r.created_at DESC
            """,user.getName());
    }

    @PostMapping("/employer/resumes")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Map<String,String> uploadExternal(Principal user,@RequestParam MultipartFile file,@RequestParam(required=false) String jobId) {
        if (jobId!=null && db.queryForObject("""
            SELECT COUNT(*) FROM jobs WHERE id=? AND employer_id=? AND status<>'DELETED'
            """,Integer.class,jobId,user.getName())==0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Vacancy not found.");
        return Map.of("id",files.save(user.getName(),file,false,jobId));
    }

    @GetMapping("/resumes/{id}/file")
    ResponseEntity<FileSystemResource> download(Principal user,@PathVariable String id) {
        var doc = files.find(id,user.getName());
        var name = ContentDisposition.attachment().filename(doc.filename(),StandardCharsets.UTF_8).build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
            .cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options","nosniff")
            .header(HttpHeaders.CONTENT_DISPOSITION,name.toString())
            .body(new FileSystemResource(doc.path()));
    }
}
