package in.skillbridge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SkillBridge {
    public static void main(String[] args) {
        if (args.length == 1 && args[0].equals("--extract-pdf")) {
            PdfTextExtractor.runWorker();
            return;
        }
        SpringApplication.run(SkillBridge.class, args);
    }
}
