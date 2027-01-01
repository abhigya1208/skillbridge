package in.skillbridge;

import java.security.Principal;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

@RestController
@RequestMapping("/api")
class VerificationController {
    private final VerificationService service;
    VerificationController(VerificationService service) { this.service=service; }

    @GetMapping("/employer/verification")
    Map<String,Object> status(Principal user) { return service.status(user.getName()); }

    @PostMapping("/employer/verification")
    @ResponseStatus(HttpStatus.CREATED)
    void submit(JwtAuthenticationToken user,@RequestBody VerificationService.Submission form,
                @RequestHeader("X-XSRF-TOKEN") String browser) {
        service.resubmit(user.getName(),user.getToken().getClaimAsString("previous"),form,AuthController.hash(browser));
    }

    @GetMapping("/admin/documents/{id}")
    ResponseEntity<byte[]> admin(Principal user,@PathVariable String id) {
        return service.download(user.getName(),id);
    }

    record Decision(String status,String reason,Boolean reviewed) {}
    @PatchMapping("/admin/verifications/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decide(Principal user,@PathVariable String id,@RequestBody Decision form) {
        service.decide(user.getName(),id,java.util.Objects.toString(form.status(),""),form.reason(),Boolean.TRUE.equals(form.reviewed()));
    }
}
