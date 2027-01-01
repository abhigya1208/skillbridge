package in.skillbridge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class SkillBridge {
    public static void main(String[] args) {
        if (args.length==1 && args[0].equals("--hash-admin")) {
            var input=new java.util.Scanner(System.in).nextLine();
            if (input.length()<14 || input.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>72)
                throw new IllegalArgumentException("Use 14 or more characters, up to 72 bytes.");
            System.out.print(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(12).encode(input));
            return;
        }
        if (args.length == 1 && (args[0].equals("--extract-pdf") || args[0].equals("--validate-pdf") || args[0].equals("--validate-proof"))) {
            PdfTextExtractor.runWorker(!args[0].equals("--extract-pdf"),args[0].equals("--validate-proof"));
            return;
        }
        SpringApplication.run(SkillBridge.class, args);
    }
}
