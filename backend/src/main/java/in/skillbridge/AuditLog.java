package in.skillbridge;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
class AuditLog {
    private final JdbcTemplate db;
    AuditLog(JdbcTemplate db) { this.db = db; }

    void record(String actor, String action, String target) {
        db.update("INSERT INTO admin_audit_logs(actor_id,action,target_id) VALUES (?,?,?)",actor,action,target);
    }
}
