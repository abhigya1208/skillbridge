package in.skillbridge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class SkillBridge {
    public static void main(String[] args) {
        if (args.length == 1 && (args[0].equals("--extract-pdf") || args[0].equals("--validate-pdf"))) {
            PdfTextExtractor.runWorker(args[0].equals("--validate-pdf"));
            return;
        }
        SpringApplication.run(SkillBridge.class, args);
    }
}
