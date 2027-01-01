package in.skillbridge;

import java.security.Principal;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
class VerificationController {
    private final VerificationService service;
    VerificationController(VerificationService service) { this.service=service; }

    @GetMapping("/employer/verification")
    Map<String,Object> status(Principal user) { return service.status(user.getName()); }

    @PostMapping("/employer/verification")
    @ResponseStatus(HttpStatus.CREATED)
    void submit(Principal user,@RequestParam String identityType,@RequestParam String businessType,
                @RequestParam(defaultValue="") String explanation,@RequestParam(defaultValue="false") boolean consent,
                @RequestParam MultipartFile identity,@RequestParam MultipartFile business) {
        service.submit(user.getName(),identityType,businessType,explanation,consent,identity,business);
    }

    @GetMapping("/employer/verification/documents/{id}")
    ResponseEntity<byte[]> own(Principal user,@PathVariable String id) {
        return service.download(user.getName(),id,false);
    }

    @GetMapping("/admin/documents/{id}")
    ResponseEntity<byte[]> admin(Principal user,@PathVariable String id) {
        return service.download(user.getName(),id,true);
    }

    record Decision(String status,String reason) {}
    @PatchMapping("/admin/verifications/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decide(Principal user,@PathVariable String id,@RequestBody Decision form) {
        service.decide(user.getName(),id,java.util.Objects.toString(form.status(),""),form.reason());
    }
}
