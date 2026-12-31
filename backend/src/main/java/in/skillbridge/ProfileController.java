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
    ProfileController(JdbcTemplate db) { this.db = db; }

    record Profile(@NotBlank @Size(max=100) String name,
        @Size(max=150) String college, @Size(max=100) String course, @Size(max=100) String branch,
        @Pattern(regexp="([0-9]{4})?") String graduationYear, @Size(max=400) String skills, @Size(max=30) String phone,
        @Size(max=100) String company, @Size(max=100) String designation, @Size(max=100) String industry,
        @Size(max=100) String location, @Size(max=240) String website) {}

    @GetMapping
    Map<String,Object> profile(Authentication auth) {
        return db.queryForMap(isStudent(auth) ? """
            SELECT name,email,college,course,branch,graduation_year AS graduationYear,skills,phone
            FROM users JOIN student_profiles ON user_id=users.id WHERE users.id=?
            """ : """
            SELECT name,email,company,designation,industry,location,website
            FROM users JOIN employer_profiles ON user_id=users.id WHERE users.id=?
            """, auth.getName());
    }

    @PutMapping
    @Transactional
    Map<String,Object> save(Authentication auth,@Valid @RequestBody Profile form) {
        String id = auth.getName();
        db.update("UPDATE users SET name=? WHERE id=?",form.name().strip(),id);
        if (isStudent(auth)) {
            db.update("""
                UPDATE student_profiles SET college=?,course=?,branch=?,graduation_year=?,skills=?,phone=? WHERE user_id=?
                """,form.college(),form.course(),form.branch(),form.graduationYear(),form.skills(),form.phone(),id);
        } else {
            if (form.company()==null || form.company().isBlank())
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Company name is required.");
            db.update("""
                UPDATE employer_profiles SET company=?,designation=?,industry=?,location=?,website=? WHERE user_id=?
                """,form.company().strip(),form.designation(),form.industry(),form.location(),form.website(),id);
        }
        return profile(auth);
    }

    private boolean isStudent(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_STUDENT"));
    }
}
