package in.skillbridge;

import java.math.*;
import java.text.Normalizer;
import java.util.*;
import java.util.function.Function;
import java.util.regex.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
class SkillMatchingService {
    record Match(List<String> extractedSkills, List<String> requiredSkills, List<String> matchingSkills,
                 List<String> missingSkills, List<String> additionalSkills, List<String> softSkills,
                 BigDecimal matchPercentage) {}

    private final SkillRepository skills;
    SkillMatchingService(SkillRepository skills) { this.skills = skills; }

    Match match(String resume, String description, String listedSkills) {
        return forJob(description,listedSkills).apply(resume);
    }

    // Compile the same requirements once per screening batch.
    Function<String,Match> forJob(String description, String listedSkills) {
        var terms = new Dictionary(skills.dictionary());
        var required = new TreeSet<String>(String.CASE_INSENSITIVE_ORDER);
        // Employer-entered requirements take priority, including new names outside the dictionary.
        for (String label : listedSkills.split(",")) {
            if (!label.isBlank()) required.add(terms.addRequirement(label.strip()));
        }
        terms.compile();
        required.addAll(terms.extract(description,true));
        return resume -> compare(resume,terms,required);
    }

    private Match compare(String resume, Dictionary terms, Set<String> required) {
        var extracted = terms.extract(resume,false);
        var matching = required.stream().filter(extracted::contains).toList();
        var missing = required.stream().filter(s -> !extracted.contains(s)).toList();
        var additional = extracted.stream().filter(s -> !required.contains(s)).toList();
        var soft = extracted.stream().filter(terms.soft::contains).toList();
        BigDecimal score = required.isEmpty() ? null :
            BigDecimal.valueOf(100L * matching.size()).divide(BigDecimal.valueOf(required.size()),2,RoundingMode.HALF_UP);
        return new Match(List.copyOf(extracted),List.copyOf(required),matching,missing,additional,soft,score);
    }

    private static class Dictionary {
        private static final Pattern EXCLUDE = Pattern.compile(
            "\\b(?:nice[ -]to[ -]haves?|preferred|optional|desirable|bonus|(?:a|an) (?:plus|advantage)|not (?:required|needed|necessary|mandatory|essential)|not a requirement)\\b");
        private static final Pattern NEGATED = Pattern.compile(
            "\\b(?:no (?:prior )?(?:knowledge|experience|skills?|proficiency|background)|without (?:any )?(?:knowledge|experience)|"
            + "not (?:familiar|experienced|proficient)|lack(?:ing)? (?:knowledge|experience))\\b|^(?:no|not|without)\\b");
        private static final Pattern OPTIONAL_HEADING = Pattern.compile(
            "(?:preferred(?: qualifications?| skills?)?|optional(?: skills?)?|nice[ -]to[ -]haves?|bonus(?: skills?)?)\\s*:?$");
        private static final Pattern REQUIRED_HEADING = Pattern.compile(
            "^(?:requirements?|required(?: skills?| qualifications?)?|must[ -]haves?|essential(?: skills?)?|qualifications?|responsibilities|mandatory(?: skills?)?)\\s*(?::|$)");
        // Keep lists together for "Docker, Git are optional", but isolate singular
        // qualifiers in mixed lists such as "Java, SQL, Docker is optional".
        private static final Pattern CLAUSES = Pattern.compile(
            "(?<=[.!?;])\\s+|;|\\s+(?:but|however|whereas|while)\\s+"
            + "|(?:,\\s*| and | with )(?=(?:optional|preferred|bonus|nice[ -]to[ -]have|no|not|must|required)\\b)"
            + "|(?:,\\s*| and | with )(?=[^,;]{1,65}\\s(?:is |would be |\\()(?:optional|preferred|not required|a plus|a bonus|nice[ -]to[ -]have)\\b)"
            + "|(?<=required),\\s*|(?<=optional),\\s*|(?<=preferred),\\s*");
        private static final Pattern GO_VERB = Pattern.compile(" (?:to|for|live|through|beyond|ahead|into|on|above|back|out)\\b");
        private static final Pattern RESEARCH = Pattern.compile("\\br\\s*&\\s*d\\b");
        private static final Pattern CONTACT = Pattern.compile("(?:https?://|www\\.)\\S+|\\S+@\\S+");
        private final Map<String,String> names = new HashMap<>();
        private final Set<String> soft = new HashSet<>();
        private Pattern pattern;

        Dictionary(List<SkillRepository.Term> dictionary) {
            for (var term : dictionary) {
                names.put(key(term.label()),term.canonical());
                if (term.soft()) soft.add(term.canonical());
            }
        }

        String addRequirement(String label) {
            return names.computeIfAbsent(key(label), ignored -> label);
        }

        private String key(String text) {
            return Normalizer.normalize(text,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
                .replaceAll("[‐‑–—]","-").replaceAll("\\h+"," ").strip();
        }

        void compile() {
            // Consume the longest literal first. "React.js" should never contribute "JS".
            String choices = names.keySet().stream().sorted(Comparator.comparingInt(String::length).reversed())
                .map(Pattern::quote).collect(Collectors.joining("|"));
            pattern = Pattern.compile("(?<![\\p{L}\\p{N}_])(?<![\\p{L}\\p{N}_]\\.)(?:" + choices + ")(?![\\p{L}\\p{N}_+#])");
        }

        Set<String> extract(String text, boolean job) {
            var found = new TreeSet<String>(String.CASE_INSENSITIVE_ORDER);
            boolean optional = false;
            for (String raw : text.split("\\R")) {
                String line = key(raw).replaceFirst("^[*•-]\\s*","");
                if (job && (line.contains("@") || line.contains("://") || line.contains("www.")))
                    line = CONTACT.matcher(line).replaceAll(" ");
                line = RESEARCH.matcher(line).replaceAll(" ");
                if (job) {
                    if (OPTIONAL_HEADING.matcher(line).matches()) { optional=true; continue; }
                    if (REQUIRED_HEADING.matcher(line).find() || line.isBlank()) optional=false;
                    if (optional) continue;
                }
                for (String part : CLAUSES.split(line)) {
                    if (NEGATED.matcher(part).find() || (job && EXCLUDE.matcher(part).find())) continue;
                    var matches = pattern.matcher(part);
                    while (matches.find()) {
                        String label = matches.group();
                        if (label.equals("go") && GO_VERB.matcher(part).region(matches.end(),part.length()).lookingAt()) continue;
                        found.add(names.get(label));
                    }
                }
            }
            return found;
        }
    }
}
