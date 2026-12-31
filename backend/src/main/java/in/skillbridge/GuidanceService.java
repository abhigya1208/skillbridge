package in.skillbridge;

import java.time.*;
import java.util.*;
import java.util.concurrent.Semaphore;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@Service
class GuidanceService {
    record Preview(String analysisId, GuidanceFacts facts, boolean configured) {}
    private record Entry(String owner, GuidanceFacts facts, Instant expires) {}

    // A short-lived reference lets us reuse exactly what the student reviewed, without
    // storing PDFs, accepting client-supplied prompts or running matching a second time.
    private final Map<String,Entry> previews = new LinkedHashMap<>();
    private final Map<String,Instant> cooldowns = new HashMap<>();
    private final Semaphore slots = new Semaphore(4);
    private final GeminiClient gemini;

    GuidanceService(GeminiClient gemini) { this.gemini = gemini; }

    Preview prepare(String student, String title, ResumeParserService.Candidate candidate, SkillMatchingService.Match match) {
        var facts = GuidanceFacts.from(title,candidate,match);
        if (facts.matchedSkills().isEmpty() && facts.missingSkills().isEmpty()) return null;
        String id = UUID.randomUUID().toString();
        synchronized (this) {
            if (previews.size() >= 256) previews.remove(previews.keySet().iterator().next());
            previews.put(id,new Entry(student,facts,Instant.now().plusSeconds(900)));
        }
        return new Preview(id,facts,gemini.configured());
    }

    @Scheduled(fixedDelay=60000)
    synchronized void expire() {
        Instant now = Instant.now();
        previews.values().removeIf(e -> !e.expires.isAfter(now));
        cooldowns.values().removeIf(t -> !t.isAfter(now));
    }

    JsonNode generate(String student, String id, boolean includeBackground) {
        GuidanceFacts facts;
        synchronized (this) {
            Entry entry = previews.get(id);
            Instant now = Instant.now();
            if (entry==null || !entry.owner.equals(student) || !entry.expires.isAfter(now))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,"This analysis is unavailable. Generate a new analysis to request guidance.");
            if (cooldowns.getOrDefault(student,Instant.EPOCH).isAfter(now) || !slots.tryAcquire())
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Please wait a minute before requesting guidance again.");
            cooldowns.put(student,now.plusSeconds(30));
            facts = includeBackground ? entry.facts : entry.facts.withoutBackground();
        }
        try {
            var advice = gemini.generate(facts);
            synchronized (this) { previews.remove(id); }
            return advice;
        } finally {
            slots.release();
        }
    }
}
