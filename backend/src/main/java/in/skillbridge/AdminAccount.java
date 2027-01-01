package in.skillbridge;

import java.util.Locale;
import org.springframework.boot.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
class AdminAccount implements ApplicationRunner {
    static final String ID = "platform-admin";
    private final JdbcTemplate db;

    AdminAccount(JdbcTemplate db) { this.db=db; }

    @Override @Transactional
    public void run(ApplicationArguments args) {
        String email = System.getenv().getOrDefault("ADMIN_EMAIL","").strip().toLowerCase(Locale.ROOT);
        String hash = System.getenv().getOrDefault("ADMIN_PASSWORD_HASH","");
        var existing = db.queryForList("SELECT email,password_hash FROM users WHERE id=? AND role='ADMIN'",ID);
        if (email.isEmpty() && hash.isEmpty()) {
            db.update("UPDATE users SET suspended=TRUE WHERE role='ADMIN'");
            db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=?",ID);
            return;
        }
        if (email.length()>200 || !email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
            || !hash.matches("\\$2[aby]\\$1[0-4]\\$[a-zA-Z0-9./]{53}"))
            throw new IllegalStateException("Set ADMIN_EMAIL and a valid BCrypt ADMIN_PASSWORD_HASH together.");
        if (db.queryForObject("SELECT COUNT(*) FROM users WHERE email=? AND id<>?",Integer.class,email,ID)>0)
            throw new IllegalStateException("Use a dedicated admin email. Existing accounts cannot be promoted.");
        if (existing.isEmpty()) {
            db.update("INSERT INTO users(id,email,name,password_hash,role) VALUES (?,?,'Project administrator',?,'ADMIN')",
                ID,email,hash);
        } else {
            if (!email.equals(existing.getFirst().get("email")) || !hash.equals(existing.getFirst().get("password_hash")))
                db.update("UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=?",ID);
            db.update("UPDATE users SET email=?,password_hash=?,suspended=FALSE WHERE id=? AND role='ADMIN'",email,hash,ID);
        }
    }
}
