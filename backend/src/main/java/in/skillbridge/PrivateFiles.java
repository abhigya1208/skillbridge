package in.skillbridge;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
class PrivateFiles {
    private final SecretKeySpec key;
    private final SecureRandom random = new SecureRandom();
    private final PdfTextExtractor pdf;

    PrivateFiles(PdfTextExtractor pdf) {
        this.pdf=pdf;
        String config = System.getenv().getOrDefault("VERIFICATION_KEY","");
        if (config.isBlank()) { key=null; return; }
        byte[] bytes = Base64.getDecoder().decode(config);
        if (bytes.length!=32) throw new IllegalStateException("VERIFICATION_KEY must encode 32 random bytes.");
        key=new SecretKeySpec(bytes,"AES");
    }

    boolean configured() { return key!=null; }

    byte[] seal(String context, byte[] plain) { return process(context,plain,true); }
    byte[] open(String context, byte[] sealed) { return process(context,sealed,false); }

    private byte[] process(String context,byte[] input,boolean encrypt) {
        if (key==null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Private document storage is not configured.");
        try {
            byte[] nonce = new byte[12];
            if (encrypt) random.nextBytes(nonce);
            else System.arraycopy(input,0,nonce,0,nonce.length);
            var cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(encrypt ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,nonce));
            cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            if (!encrypt) return cipher.doFinal(input,nonce.length,input.length-nonce.length);
            byte[] sealed=cipher.doFinal(input);
            return ByteBuffer.allocate(nonce.length+sealed.length).put(nonce).put(sealed).array();
        } catch (GeneralSecurityException | IndexOutOfBoundsException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Private document unavailable. Contact the project team.");
        }
    }

    record Upload(String type,byte[] bytes) {}

    Upload validate(MultipartFile file) {
        if (file.isEmpty() || file.getSize()>4L*1024*1024) throw invalid();
        String name=Objects.toString(file.getOriginalFilename(),"").toLowerCase(Locale.ROOT);
        try {
            byte[] bytes=file.getBytes();
            if (name.endsWith(".pdf")) {
                pdf.validate(new ByteArrayInputStream(bytes),name);
                return new Upload("application/pdf",bytes);
            }
            String type=name.endsWith(".png") ? "png" : name.matches(".*\\.jpe?g") ? "jpeg" : "";
            if (type.isEmpty()) throw invalid();
            try (var in=new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers=ImageIO.getImageReaders(in);
                if (!readers.hasNext()) throw invalid();
                var reader=readers.next();
                try {
                    if (!reader.getFormatName().equalsIgnoreCase(type)) throw invalid();
                    reader.setInput(in,true,true);
                    int w=reader.getWidth(0), h=reader.getHeight(0);
                    if (w<1 || h<1 || w>8000 || h>8000 || (long)w*h>12_000_000) throw invalid();
                    var image=reader.read(0);
                    // Re-encode only pixels. Omit camera coordinates and other metadata.
                    var clean=new ByteArrayOutputStream();
                    if (!ImageIO.write(image,type,clean) || clean.size()>4L*1024*1024) throw invalid();
                    return new Upload("image/"+type,clean.toByteArray());
                } finally { reader.dispose(); }
            }
        } catch (IOException | IllegalArgumentException ex) { throw invalid(); }
    }

    private ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use a valid PDF, JPG or PNG up to 4 MB per document. Images must be at most 12 megapixels.");
    }
}
