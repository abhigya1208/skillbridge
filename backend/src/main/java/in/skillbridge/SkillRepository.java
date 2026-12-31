package in.skillbridge;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class SkillRepository {
    private final JdbcTemplate db;
    SkillRepository(JdbcTemplate db) { this.db = db; }

    record Term(String label, String canonical, boolean soft) {}

    List<Term> dictionary() {
        return db.query("""
            SELECT name, name AS label, category FROM skills
            UNION ALL
            SELECT s.name, a.alias, s.category FROM skill_aliases a JOIN skills s ON a.skill_id=s.id
            ORDER BY name, label
            """, (rs,row) -> new Term(rs.getString("label"), rs.getString("name"), "SOFT".equals(rs.getString("category"))));
    }
}
