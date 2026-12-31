package in.skillbridge;

import java.io.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.encryption.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class PdfTextExtractorTest {
    private final PdfTextExtractor parser = new PdfTextExtractor();

    private byte[] document(int pages, boolean locked) throws IOException {
        try (var pdf = new PDDocument(); var bytes = new ByteArrayOutputStream()) {
            for (int i=0; i<pages; i++) pdf.addPage(new PDPage());
            if (locked) pdf.protect(new StandardProtectionPolicy("example-owner","example-reader",new AccessPermission()));
            pdf.save(bytes);
            return bytes.toByteArray();
        }
    }

    private void rejects(byte[] input,String message) {
        var error = assertThrows(ResponseStatusException.class,
            ()->parser.extract(new ByteArrayInputStream(input),"sample.pdf"));
        assertTrue(error.getReason().contains(message),error.getReason());
    }

    @Test void rejectsInaccessibleContent() throws IOException {
        rejects(document(1,true),"protected");
        rejects(document(1,false),"No readable text");
        rejects(document(21,false),"20 pages");
    }

    @Test void checksSizeAndFileType() {
        rejects(new byte[0],"empty");
        rejects(new byte[8*1024*1024+1],"8 MB");
        rejects("Not a pdf".getBytes(),"valid PDF");
        assertThrows(ResponseStatusException.class,()->parser.extract(InputStream.nullInputStream(),"resume.docx"));
    }
}
