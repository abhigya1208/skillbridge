package in.skillbridge;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
class AuthController {
    @Value("${app.secure-cookies}") private boolean secureCookies;
    private final JdbcTemplate db;
    private final JwtEncoder tokens;
    private final PasswordEncoder passwords;
    private final SecureRandom random = new SecureRandom();
    private final String dummyHash;
    private final VerificationService verification;
    private final AuditLog audit;
    private final Map<String,Integer> attempts = new ConcurrentHashMap<>();

    // Local, single-server limit on expensive BCrypt operations. Ignore client-supplied IP headers.
    @Scheduled(fixedRate=60000)
    void clearAttempts() { attempts.clear(); }

    private void limit(HttpServletRequest request) {
        if (attempts.merge(request.getRemoteAddr(),1,Integer::sum)>30)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Too many sign-in attempts. Please wait a minute.");
    }

    AuthController(JdbcTemplate db, JwtEncoder tokens, PasswordEncoder passwords,VerificationService verification,AuditLog audit) {
        this.verification=verification;
        this.audit=audit;
        this.db = db;
        this.tokens = tokens;
        this.passwords = passwords;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    record Credentials(@NotBlank @Email @Size(max=200) String email, @NotBlank @Size(max=72) String password,
                       @NotNull @Pattern(regexp="STUDENT|EMPLOYER") String role,
                       @Size(max=100) String name, @Size(max=72) String confirmPassword, VerificationService.Submission verification) {}

    @GetMapping("/csrf")
    Map<String,String> csrf(CsrfToken csrf) {
        return Map.of("token", csrf.getToken());
    }

    @PostMapping("/verification/upload")
    Map<String,String> proof(HttpServletRequest request,@RequestHeader("X-XSRF-TOKEN") String browser,
                             @RequestParam String kind,@RequestParam boolean consent,
                             @RequestParam org.springframework.web.multipart.MultipartFile file) {
        if (attempts.merge("proof:"+request.getRemoteAddr(),1,Integer::sum)>40)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Please wait a minute before uploading more files.");
        return Map.of("id",verification.stage(hash(browser),kind,consent,file));
    }

    private void checkPassword(String password,String confirmation) {
        if (password.length()<8 || password.getBytes(StandardCharsets.UTF_8).length>72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use at least 8 characters and at most 72 bytes for your password.");
        if (!password.equals(confirmation))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"The passwords do not match.");
    }

    @PostMapping("/register")
    @Transactional
    Map<String,Object> register(@Valid @RequestBody Credentials form, HttpServletRequest request, HttpServletResponse response,
                                @RequestHeader("X-XSRF-TOKEN") String browser) {
        limit(request);
        boolean student=form.role().equals("STUDENT");
        checkPassword(form.password(),student ? form.password() : form.confirmPassword());
        if (student && (form.name()==null || form.name().isBlank()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter your full name.");
        if (!student) verification.validate(form.verification(),hash(browser));
        String name=student ? form.name() : form.verification().name();
        String id=UUID.randomUUID().toString();
        // Same employer response for a new or already registered address. Never change an existing account.
        Map<String,Object> receipt=Map.of("submitted",true);
        try {
            db.update("INSERT INTO users(id,email,name,password_hash,role) VALUES (?,?,?,?,?)",
                id,form.email().strip().toLowerCase(Locale.ROOT),name.strip(),passwords.encode(form.password()),form.role());
        } catch (DuplicateKeyException ex) {
            if (student) throw new ResponseStatusException(HttpStatus.CONFLICT,"Unable to create this account. Check your details or try logging in.");
            verification.discard(form.verification());
            return receipt;
        }
        if (student) {
            db.update("INSERT INTO student_profiles(user_id) VALUES (?)",id);
            return start(id,request,response);
        }
        db.update("INSERT INTO employer_profiles(user_id,company) VALUES (?,?)",id,form.verification().company().strip());
        verification.submit(id,form.verification());
        return receipt;
    }

    record PasswordChange(@NotBlank @Size(max=72) String currentPassword,
                          @NotBlank @Size(max=72) String newPassword,
                          @NotBlank @Size(max=72) String confirmPassword) {}

    @PostMapping("/employer/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void changePassword(java.security.Principal user,@Valid @RequestBody PasswordChange form,HttpServletRequest request,HttpServletResponse response) {
        String id=user.getName();
        if (attempts.merge("password:"+id,1,Integer::sum)>5)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Please wait a minute before changing your password again.");
        var rows=db.queryForList("""
            SELECT u.password_hash FROM users u JOIN employer_profiles e ON e.user_id=u.id
            WHERE u.id=? AND u.suspended=FALSE AND e.verification_status='VERIFIED' FOR UPDATE
            """,String.class,id);
        if (rows.isEmpty() || form.currentPassword().getBytes(StandardCharsets.UTF_8).length>72 ||
            !passwords.matches(form.currentPassword(),rows.getFirst()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Your current password is incorrect.");
        checkPassword(form.newPassword(),form.confirmPassword());
        if (form.newPassword().equals(form.currentPassword()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a different new password.");
        db.update("UPDATE users SET password_hash=? WHERE id=?",passwords.encode(form.newPassword()),id);
        db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=?",id);
        audit.record(id,"PASSWORD_CHANGED",id);
        cookie(response,request,"",0);
    }

    @PostMapping("/login")
    @Transactional
    Map<String,Object> login(@Valid @RequestBody Credentials form, HttpServletRequest request, HttpServletResponse response) {
        return signIn(form.email(),form.password(),form.role(),request,response);
    }

    record AdminCredentials(@NotBlank @Email @Size(max=200) String email,@NotBlank @Size(max=72) String password) {}

    @PostMapping("/admin/login")
    @Transactional
    Map<String,Object> admin(@Valid @RequestBody AdminCredentials form,HttpServletRequest request,HttpServletResponse response) {
        return signIn(form.email(),form.password(),"ADMIN",request,response);
    }

    private Map<String,Object> signIn(String email,String password,String role,HttpServletRequest request,HttpServletResponse response) {
        limit(request);
        var accounts = db.queryForList("SELECT id,password_hash,role FROM users WHERE email=? AND password_hash IS NOT NULL FOR UPDATE",
            email.strip().toLowerCase(Locale.ROOT));
        Map<String,Object> account = accounts.isEmpty() ? Map.of() : accounts.getFirst();
        if (password.getBytes(StandardCharsets.UTF_8).length>72 ||
            !passwords.matches(password, (String)account.getOrDefault("password_hash", dummyHash)) ||
            !role.equals(account.get("role")) || (role.equals("ADMIN") && !AdminAccount.ID.equals(account.get("id"))))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Check your account type, email and password.");
        String id=(String)account.get("id");
        if (role.equals("EMPLOYER")) {
            if (Boolean.TRUE.equals(db.queryForObject("SELECT suspended FROM users WHERE id=?",Boolean.class,id)))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,"This account is suspended. Contact the project team.");
            var verificationState=verification.status(id);
            String status=(String)verificationState.get("status");
            if ("PENDING".equals(status)) return Map.of("verification",verificationState);
            if (!"VERIFIED".equals(status)) {
                // No portal session or refresh cookie. This short-lived token can only submit a correction.
                Instant now=Instant.now();
                var claims=JwtClaimsSet.builder().issuer("skillbridge").subject(id).issuedAt(now)
                    .expiresAt(now.plusSeconds(900)).claim("scope","resubmit")
                    .claim("previous",verification.latest(id)).build();
                return Map.of("verification",verificationState,"resubmitToken",sign(claims));
            }
        }
        return start(id,request,response);
    }

    private Map<String,Object> start(String userId, HttpServletRequest request, HttpServletResponse response) {
        if (Boolean.TRUE.equals(db.queryForObject("SELECT suspended FROM users WHERE id=? FOR UPDATE",Boolean.class,userId)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"This account is suspended. Contact the project team.");
        if (request.getCookies()!=null) {
            for (var c : request.getCookies()) if (c.getName().equals("sb_refresh")) revoke(c.getValue());
        }
        String sid = UUID.randomUUID().toString();
        String secret = randomSecret();
        db.update("DELETE FROM refresh_tokens WHERE user_id=? AND (revoked=TRUE OR expires_at<=NOW())", userId);
        db.update("INSERT INTO refresh_tokens(id,user_id,token_hash,expires_at) VALUES (?,?,?,NOW()+INTERVAL 7 DAY)",
            sid, userId, hash(secret));
        return issue(sid, userId, secret, request, response);
    }

    @PostMapping("/refresh")
    @Transactional
    ResponseEntity<?> refresh(@CookieValue(name="sb_refresh", required=false) String old,
                              HttpServletRequest request, HttpServletResponse response) {
        if (old==null) return ResponseEntity.noContent().build();
        var rows = db.queryForList("""
            SELECT t.id,t.user_id FROM refresh_tokens t JOIN users u ON u.id=t.user_id
            LEFT JOIN employer_profiles e ON e.user_id=u.id
            WHERE t.token_hash=? AND t.revoked=FALSE AND t.expires_at>NOW() AND u.suspended=FALSE
              AND (u.role<>'EMPLOYER' OR e.verification_status='VERIFIED') FOR UPDATE
            """, hash(old));
        if (rows.isEmpty()) return ResponseEntity.noContent().build();
        var row = rows.getFirst();
        String sid = (String)row.get("id");
        String secret = randomSecret();
        db.update("UPDATE refresh_tokens SET token_hash=? WHERE id=?", hash(secret), sid);
        return ResponseEntity.ok(issue(sid, (String)row.get("user_id"), secret, request, response));
    }

    private Map<String,Object> issue(String sid, String userId, String secret, HttpServletRequest request, HttpServletResponse response) {
        var user = db.queryForMap("SELECT id,name,email,role FROM users WHERE id=?", userId);
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("skillbridge").subject(userId)
            .issuedAt(now).expiresAt(now.plusSeconds(900)).claim("role",user.get("role")).claim("sid",sid).build();
        cookie(response,request,secret,604800);
        return Map.of("user",user,"token",sign(claims));
    }

    private String sign(JwtClaimsSet claims) {
        var headers=JwsHeader.with(MacAlgorithm.HS256).build();
        return tokens.encode(JwtEncoderParameters.from(headers,claims)).getTokenValue();
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@CookieValue(name="sb_refresh",required=false) String refresh, HttpServletRequest request, HttpServletResponse response) {
        if (refresh!=null) revoke(refresh);
        cookie(response,request,"",0);
    }

    private void revoke(String value) {
        db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE token_hash=?",hash(value));
    }

    private void cookie(HttpServletResponse response,HttpServletRequest request,String value,long seconds) {
        response.addHeader(HttpHeaders.SET_COOKIE,ResponseCookie.from("sb_refresh",value)
            .httpOnly(true).sameSite("Strict").secure(secureCookies || request.isSecure()).path("/api/auth").maxAge(seconds).build().toString());
    }

    private String randomSecret() {
        byte[] secret = new byte[32];
        random.nextBytes(secret);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
    }

    static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
