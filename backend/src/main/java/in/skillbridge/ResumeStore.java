package in.skillbridge;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.ZipFile;
import javax.xml.stream.*;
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
    private final PdfTextExtractor pdfReader;
    private final PrivateFiles vault;
    private final boolean useDatabase;

    ResumeStore(@Value("${app.storage}") String folder,JdbcTemplate db,PdfTextExtractor pdfReader,
                PrivateFiles vault,@Value("${app.mysql-resumes}") boolean useDatabase) throws IOException {
        root = Files.createDirectories(Path.of(folder).toAbsolutePath().normalize());
        this.db = db;
        this.pdfReader = pdfReader;
        this.vault=vault;
        this.useDatabase=useDatabase;
        if (useDatabase && !vault.configured()) throw new IllegalStateException("Set VERIFICATION_KEY before enabling MYSQL_RESUMES.");
    }

    // The opaque storage key is always generated here. Original filenames are for display only.
    String save(String owner, MultipartFile file, boolean personal, String jobId) {
        String name = Objects.toString(file.getOriginalFilename(),"").replace('\\','/');
        name = name.substring(name.lastIndexOf('/')+1).strip();
        String lower = name.toLowerCase(Locale.ROOT);
        boolean pdf = lower.endsWith(".pdf");
        if (file.isEmpty() || file.getSize()>8L*1024*1024 || name.length()>220 || name.chars().anyMatch(Character::isISOControl)
            || !(pdf || (personal && lower.endsWith(".docx"))))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,personal ? "Choose a PDF or DOCX resume." : "Choose a PDF resume.");

        String id = UUID.randomUUID().toString();
        Path filePath = root.resolve(id);
        if (!useDatabase) deleteWhen(filePath,TransactionSynchronization.STATUS_ROLLED_BACK);
        byte[] protectedBytes=null;
        try {
            file.transferTo(filePath);
            if (pdf) {
                try (var input = Files.newInputStream(filePath)) {
                    pdfReader.validate(input,name);
                }
            } else {
                validateDocx(filePath);
            }
            if (useDatabase) protectedBytes=vault.seal("resume:"+id,Files.readAllBytes(filePath));
        } catch (IOException | IllegalArgumentException | XMLStreamException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Could not save the resume. Check the file and its format.");
        } finally {
            if (useDatabase) {
                try { Files.deleteIfExists(filePath); }
                catch (IOException ex) { throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,"Temporary file cleanup failed."); }
            }
        }

        db.update("INSERT INTO resumes(id,owner_id,filename,size_bytes,kind,job_id,private_content) VALUES (?,?,?,?,?,?,?)",
            id,owner,name,file.getSize(),personal ? "personal" : "direct",jobId,protectedBytes);
        return id;
    }

    private void validateDocx(Path path) throws IOException, XMLStreamException {
        try (var zip = new ZipFile(path.toFile())) {
            var document = zip.getEntry("word/document.xml");
            if (document==null || zip.getEntry("[Content_Types].xml")==null || zip.size()>1000 ||
                document.getSize()>8L*1024*1024 || zip.stream().anyMatch(entry -> {
                    String name = entry.getName().toLowerCase(Locale.ROOT);
                    return name.contains("vbaproject") || name.startsWith("word/embeddings/") || name.contains("../");
                })) throw new IOException();
            var factory = XMLInputFactory.newFactory();
            factory.setProperty(XMLInputFactory.SUPPORT_DTD,false);
            factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES,false);
            try (var in = zip.getInputStream(document)) {
                var xml = factory.createXMLStreamReader(in);
                try {
                    if (xml.nextTag()!=XMLStreamConstants.START_ELEMENT || !"document".equals(xml.getLocalName())
                        || !Set.of("http://schemas.openxmlformats.org/wordprocessingml/2006/main",
                                   "http://purl.oclc.org/ooxml/wordprocessingml/main").contains(Objects.toString(xml.getNamespaceURI(),"")))
                        throw new IOException();
                    while (xml.hasNext()) xml.next();
                } finally { xml.close(); }
            }
        }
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
        return find(resume.id(),owner);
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

    record Download(byte[] bytes,String filename) {
        InputStream open() { return new ByteArrayInputStream(bytes); }
    }
    Download find(String id,String owner) {
        var files = db.query("""
            SELECT r.id,r.filename,r.private_content FROM resumes r WHERE r.id=? AND
              (r.owner_id=? OR EXISTS (
                  SELECT 1 FROM applications a JOIN jobs j ON j.id=a.job_id
                  WHERE a.resume_id=r.id AND j.employer_id=?))
            """, (rs,n) -> {
                String key=rs.getString("id");
                byte[] stored=rs.getBytes("private_content");
                byte[] content;
                if (stored!=null) content=vault.open("resume:"+key,stored);
                else {
                    Path path=root.resolve(key);
                    if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) return null;
                    try { content=Files.readAllBytes(path); }
                    catch (IOException ex) { return null; }
                }
                return new Download(content,rs.getString("filename"));
            },id,owner,owner);
        if (files.isEmpty() || files.getFirst()==null)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Resume not found.");
        return files.getFirst();
    }
}
