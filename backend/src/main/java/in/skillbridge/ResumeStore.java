package in.skillbridge;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.ZipFile;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
class ResumeStore {
    private final Path root;
    private final JdbcTemplate db;

    ResumeStore(@Value("${app.storage}") String folder,JdbcTemplate db) throws IOException {
        root = Files.createDirectories(Path.of(folder).toAbsolutePath().normalize());
        this.db = db;
    }

    // The opaque storage key is always generated here. Original filenames are for display only.
    String save(String owner, MultipartFile file, boolean personal, String jobId) {
        String name = Objects.toString(file.getOriginalFilename(),"").replace('\\','/');
        name = name.substring(name.lastIndexOf('/')+1).strip();
        String lower = name.toLowerCase(Locale.ROOT);
        boolean pdf = lower.endsWith(".pdf");
        if (file.isEmpty() || name.length()>220 || name.chars().anyMatch(Character::isISOControl)
            || !(pdf || (personal && lower.endsWith(".docx"))))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,personal ? "Choose a PDF or DOCX resume." : "Choose a PDF resume.");

        String id = UUID.randomUUID().toString();
        Path filePath = root.resolve(id);
        deleteWhen(filePath,TransactionSynchronization.STATUS_ROLLED_BACK);
        try {
            file.transferTo(filePath);
            if (pdf) {
                try (var input = Files.newInputStream(filePath)) {
                    if (!Arrays.equals(input.readNBytes(5), new byte[]{37,80,68,70,45})) throw new IOException();
                }
            } else {
                try (var zip = new ZipFile(filePath.toFile())) {
                    if (zip.getEntry("word/document.xml")==null || zip.getEntry("[Content_Types].xml")==null) throw new IOException();
                }
            }
        } catch (IOException | IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Could not save the resume. Check the file and its format.");
        }

        db.update("INSERT INTO resumes(id,owner_id,filename,size_bytes,kind,job_id) VALUES (?,?,?,?,?,?)",
            id,owner,name,file.getSize(),personal ? "personal" : "direct",jobId);
        return id;
    }

    String requirePersonal(String id,String owner) {
        return personal(id,owner,true).id();
    }

    private record Personal(String id, String filename) {}

    private Personal personal(String id,String owner,boolean lock) {
        var rows = db.query("""
            SELECT id,filename FROM resumes WHERE id=? AND owner_id=? AND kind='personal' AND removed=FALSE
            """ + (lock ? " FOR UPDATE" : ""), (rs,n)->new Personal(rs.getString("id"),rs.getString("filename")), id,owner);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Resume not found.");
        return rows.getFirst();
    }

    Download personalForAnalysis(String id, String owner) {
        var resume = personal(id,owner,false);
        return new Download(root.resolve(resume.id()),resume.filename());
    }

    void remove(String id,String owner) {
        String key = requirePersonal(id,owner);
        // Keep the exact version that belongs to an application.
        if (db.queryForObject("SELECT COUNT(*) FROM applications WHERE resume_id=?",Integer.class,key)>0)
            db.update("UPDATE resumes SET removed=TRUE WHERE id=?",key);
        else {
            db.update("DELETE FROM resumes WHERE id=?",key);
            deleteWhen(root.resolve(key),TransactionSynchronization.STATUS_COMMITTED);
        }
    }

    private void deleteWhen(Path file,int outcome) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            public void afterCompletion(int status) {
                if (status == outcome) {
                    try { Files.deleteIfExists(file); }
                    catch (IOException e) { System.getLogger("resume").log(System.Logger.Level.WARNING,"Cannot remove " + file,e); }
                }
            }
        });
    }

    record Download(Path path,String filename) {}
    Download find(String id,String owner) {
        var files = db.query("""
            SELECT r.id,r.filename FROM resumes r WHERE r.id=? AND
              (r.owner_id=? OR EXISTS (
                  SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
                  WHERE a.resume_id=r.id AND j.employer_id=?))
            """, (rs,n) -> new Download(root.resolve(rs.getString("id")),rs.getString("filename")),id,owner,owner);
        if (files.isEmpty() || !Files.isRegularFile(files.getFirst().path()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Resume not found.");
        return files.getFirst();
    }
}
