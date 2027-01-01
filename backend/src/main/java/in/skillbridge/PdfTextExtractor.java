package in.skillbridge;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdfparser.PDFParser;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class PdfTextExtractor {
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private static final int MAX_CHARS = 100_000;
    private static final int MAX_PAGES = 20;
    private static final int INVALID = 2, LOCKED = 3, TOO_LONG = 4, UNMASKED = 5;
    private final Semaphore slots = new Semaphore(2);

    String extract(InputStream source, String filename) throws IOException {
        return read(source,filename,"--extract-pdf");
    }

    void validate(InputStream source,String filename) throws IOException {
        read(source,filename,"--validate-pdf");
    }

    void validateProof(InputStream source,String filename) throws IOException {
        read(source,filename,"--validate-proof");
    }

    private String read(InputStream source, String filename, String mode) throws IOException {
        if (filename == null || !filename.toLowerCase(Locale.ROOT).endsWith(".pdf"))
            throw invalid("Analysis requires a PDF. You can still use DOCX files for applications.");
        if (!slots.tryAcquire())
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Analysis is busy. Please try again shortly.");
        try {
            byte[] bytes = source.readNBytes(MAX_BYTES + 1);
            if (bytes.length==0) throw invalid("The PDF is empty. Choose another resume.");
            if (bytes.length>MAX_BYTES) throw invalid("Choose a PDF up to 8 MB.");
            if (!new String(bytes,0,Math.min(5,bytes.length),StandardCharsets.US_ASCII).equals("%PDF-"))
                throw invalid("This file is not a valid PDF. Export your resume as a PDF and try again.");
            return readInWorker(bytes,mode);
        } finally {
            slots.release();
        }
    }

    // A stuck PDF parser cannot be reliably stopped by interrupting a request thread.
    // Bound the worker heap and lifetime. Only pipes carry the PDF and its text.
    private String readInWorker(byte[] bytes, String mode) throws IOException {
        String java = Path.of(System.getProperty("java.home"),"bin","java").toString();
        String path = System.getProperty("surefire.test.class.path",System.getProperty("java.class.path"));
        List<String> command = new ArrayList<>(List.of(java,"-Xmx128m","-XX:+UseSerialGC","-Djava.awt.headless=true"));
        if (path.endsWith(".jar") && !path.contains(File.pathSeparator)) command.addAll(List.of("-jar",path));
        else command.addAll(List.of("-cp",path,SkillBridge.class.getName()));
        command.add(mode);
        var builder = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.DISCARD);
        builder.environment().keySet().removeIf(k -> !Set.of("SYSTEMROOT","WINDIR","PATH","TEMP","TMP","HOME","USERPROFILE",
            "LOCALAPPDATA","LANG","FONTCONFIG_PATH").contains(k.toUpperCase(Locale.ROOT)));
        var child = builder.start();
        var task = new FutureTask<String>(() -> {
            try (var out = child.getOutputStream()) { out.write(bytes); }
            try (var in = child.getInputStream()) {
                return new String(in.readNBytes(MAX_CHARS*4+1), StandardCharsets.UTF_8);
            }
        });
        Thread.startVirtualThread(task);
        try {
            if (!child.waitFor(12,TimeUnit.SECONDS)) throw invalid("This PDF took too long to read. Try a simpler PDF.");
            if (child.exitValue()==UNMASKED) throw invalid("A 12-digit number was detected. Mask the first eight Aadhaar digits before uploading.");
            if (child.exitValue()==LOCKED) throw invalid("This PDF is protected. Upload an unlocked, text-based copy.");
            if (child.exitValue()==TOO_LONG) throw invalid("Choose a resume with up to 20 pages and 100,000 characters.");
            if (child.exitValue()!=0) throw invalid("The PDF is damaged or unsupported. Export a new PDF and try again.");
            String text = task.get(2,TimeUnit.SECONDS).strip();
            if (!mode.equals("--extract-pdf")) return "";
            long letters = text.codePoints().filter(Character::isLetter).count();
            if (letters < 2 || letters * 8 < text.length() || text.chars().filter(c->c==0xfffd).count()>letters/4)
                throw invalid("No readable text found. Upload a PDF with selectable text instead of a scan.");
            return text;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IOException(ex);
        } catch (ExecutionException | TimeoutException ex) {
            throw new IOException(ex);
        } finally {
            child.destroyForcibly();
            task.cancel(true);
        }
    }

    private ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,message);
    }

    static void runWorker(boolean validateOnly, boolean proof) {
        PrintStream output = System.out;
        System.setOut(new PrintStream(OutputStream.nullOutputStream()));
        try (var source = new RandomAccessReadBuffer(System.in);
             var document = new PDFParser(source).parse(false)) {
            if (document.isEncrypted() || !document.getCurrentAccessPermission().canExtractContent()) {
                System.exit(LOCKED);
            }
            if (document.getNumberOfPages()==0) System.exit(INVALID);
            if (document.getNumberOfPages()>MAX_PAGES) System.exit(TOO_LONG);
            if (validateOnly) {
                var catalog = document.getDocumentCatalog();
                var names = catalog.getNames();
                if (names!=null && (names.getEmbeddedFiles()!=null || names.getJavaScript()!=null)) System.exit(INVALID);
                if (proof) {
                    var check=new PDFTextStripper();
                    if (VerificationService.ID_NUMBER.matcher(check.getText(document)).find()) System.exit(UNMASKED);
                }
                return;
            }
            var stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String text = stripper.getText(document);
            if (text.length()>MAX_CHARS) System.exit(TOO_LONG);
            output.write(text.getBytes(StandardCharsets.UTF_8));
            output.flush();
        } catch (InvalidPasswordException ex) {
            System.exit(LOCKED);
        } catch (IOException | RuntimeException ex) {
            System.exit(INVALID);
        }
    }
}
