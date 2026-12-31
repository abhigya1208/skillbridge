package in.skillbridge;

import java.util.*;
import java.util.regex.Pattern;

// This is the entire user-data payload sent to Gemini. Never serialize Analysis or Candidate there.
record GuidanceFacts(String role, List<String> matchedSkills, List<String> missingSkills,
                     List<String> otherSkills, Map<String,List<String>> background) {
    private static final Pattern LABEL = Pattern.compile("[\\p{L}\\p{N} ./&+#()_-]{1,100}");
    private static final Pattern CONTACT = Pattern.compile("(?i)\\d(?:[\\s()-]*\\d){5}|www\\.|\\.(com|org|edu|net|in|co|io)\\b");
    // Only extract these labels, never whole lines containing names, dates or employers.
    private static final Pattern EDUCATION = Pattern.compile(
        "(?i)\\b(?:[bm]\\.? ?(?:tech|sc|ca|ba|com)|ph\\.? ?d|bachelor(?:'s)?|master(?:'s)?|diploma|"
        + "computer science|computing|engineering|information technology|data science|artificial intelligence|"
        + "electronics|mathematics|statistics|business administration|computer applications)\\b");
    private static final Pattern EXPERIENCE = Pattern.compile(
        "(?i)\\b(?:intern(?:ship)?|trainee|apprentice|freelance[r]?|research assistant|developer|analyst|"
        + "engineer|designer|tester|consultant|project manager|team lead|front[ -]?end|back[ -]?end|full[ -]?stack)\\b");

    static GuidanceFacts from(String title, ResumeParserService.Candidate candidate, SkillMatchingService.Match match) {
        var background = new LinkedHashMap<String,List<String>>();
        addLabels(background,"education",EDUCATION,candidate.education());
        addLabels(background,"experience",EXPERIENCE,candidate.experience());
        addSkills(background,"workSkills",candidate.experience(),match.extractedSkills());
        addSkills(background,"projectSkills",candidate.projects(),match.extractedSkills());
        return new GuidanceFacts(safe(title) ? title.strip() : "", labels(match.matchingSkills()),
            labels(match.missingSkills()),labels(match.additionalSkills()),background);
    }

    GuidanceFacts withoutBackground() {
        return new GuidanceFacts(role,matchedSkills,missingSkills,otherSkills,Map.of());
    }

    private static boolean safe(String value) {
        return value!=null && !value.isBlank() && LABEL.matcher(value).matches() && !CONTACT.matcher(value).find();
    }

    private static List<String> labels(List<String> values) {
        return values.stream().filter(GuidanceFacts::safe).toList();
    }

    private static void addLabels(Map<String,List<String>> target, String name, Pattern pattern, List<String> lines) {
        var values = pattern.matcher(String.join(" ",lines)).results().map(m -> m.group()).distinct().limit(8).toList();
        if (!values.isEmpty()) target.put(name,values);
    }

    private static void addSkills(Map<String,List<String>> target, String name, List<String> lines, List<String> skills) {
        if (lines.isEmpty()) return;
        String text = String.join(" ",lines);
        var mentions = labels(skills).stream().filter(skill ->
            Pattern.compile("(?i)(?<![\\p{L}\\d])"+Pattern.quote(skill)+"(?![\\p{L}\\d])").matcher(text).find()
        ).limit(10).toList();
        if (!mentions.isEmpty()) target.put(name,mentions);
    }
}
