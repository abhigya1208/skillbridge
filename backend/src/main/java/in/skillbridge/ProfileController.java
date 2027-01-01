package in.skillbridge;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/profile")
class ProfileController {
    private final JdbcTemplate db;
    private final VerificationService verification;
    ProfileController(JdbcTemplate db,VerificationService verification) { this.db = db; this.verification=verification; }

    record Profile(@NotBlank @Size(max=100) String name,
        @Size(max=150) String college, @Size(max=100) String course, @Size(max=100) String branch,
        @Pattern(regexp="([0-9]{4})?") String graduationYear, @Size(max=400) String skills, @Size(max=30) String phone,
        @Size(max=100) String company, @Size(max=100) String designation, @Size(max=100) String industry,
        @Size(max=100) String location, @Size(max=240) String website,
        @Size(max=16) String mobile, @Size(max=300) String address) {}

    @GetMapping
    Map<String,Object> profile(Authentication auth) {
        return db.queryForMap(isStudent(auth) ? """
            SELECT name,email,college,course,branch,graduation_year AS graduationYear,skills,phone
            FROM users JOIN student_profiles ON user_id=users.id WHERE users.id=?
            """ : """
            SELECT name,email,company,designation,industry,location,website,mobile,business_address AS address,verification_status AS verificationStatus
            FROM users JOIN employer_profiles ON user_id=users.id WHERE users.id=?
            """, auth.getName());
    }

    @PutMapping
    @Transactional
    Map<String,Object> save(Authentication auth,@Valid @RequestBody Profile form) {
        String id = auth.getName();
        if (!isStudent(auth)) {
            if (form.company()==null || form.company().isBlank())
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Company name is required.");
            var old=db.queryForMap("""
                SELECT name,company,designation,industry,location,website,mobile,business_address,verification_status FROM users
                JOIN employer_profiles ON users.id=user_id WHERE users.id=? FOR UPDATE
                """,id);
            if (!"VERIFIED".equals(old.get("verification_status")))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Verification required.");
            if (form.mobile()!=null && !form.mobile().matches("(?:[+]91)?[6-9][0-9]{9}") ||
                form.address()!=null && (form.address().isBlank() || VerificationService.ID_NUMBER.matcher(form.address()).find()))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Check your mobile number and business address.");
            boolean changed=form.mobile()!=null && differs(form.mobile(),old.get("mobile"))
                || form.address()!=null && differs(form.address(),old.get("business_address")) || !form.name().strip().equals(old.get("name")) || !form.company().strip().equals(old.get("company"))
                || differs(form.website(),old.get("website")) || differs(form.location(),old.get("location"))
                || differs(form.designation(),old.get("designation")) || differs(form.industry(),old.get("industry"));
            if (changed)
                verification.identityChanged(id);
        }
        db.update("UPDATE users SET name=? WHERE id=?",form.name().strip(),id);
        if (isStudent(auth)) {
            db.update("""
                UPDATE student_profiles SET college=?,course=?,branch=?,graduation_year=?,skills=?,phone=? WHERE user_id=?
                """,form.college(),form.course(),form.branch(),form.graduationYear(),form.skills(),form.phone(),id);
        } else {
            db.update("""
                UPDATE employer_profiles SET company=?,designation=?,industry=?,location=?,website=?,
                    mobile=COALESCE(?,mobile),business_address=COALESCE(?,business_address) WHERE user_id=?
                """,form.company().strip(),form.designation(),form.industry(),form.location(),form.website(),form.mobile(),form.address(),id);
        }
        return profile(auth);
    }

    private boolean differs(String value,Object old) {
        return !java.util.Objects.toString(value,"").equals(java.util.Objects.toString(old,""));
    }

    private boolean isStudent(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_STUDENT"));
    }
}
