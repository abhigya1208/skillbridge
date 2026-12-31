package in.skillbridge;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;
import org.springframework.stereotype.Service;

@Service
class ResumeParserService {
    record Candidate(String name, String email, List<String> education, List<String> experience, List<String> projects) {}
    record Parsed(Candidate candidate, String skillText) {}

    private static final Pattern EMAIL = Pattern.compile("(?i)[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\\.[a-z]{2,24}\\b");
    private static final Pattern HEADING = Pattern.compile(
        "(?i)^(?:[•#\\-]+\\s*)?((?:education(?:al)?(?: background| details| qualifications?)?|academics?|qualifications?)"
        + "|(?:(?:work|professional|relevant|industry|employment|internship) )?(?:experience[s]?|history)|employment|internships?"
        + "|(?:(?:personal|key|selected|academic|major|relevant|technical) )?projects?"
        + "|(?:(?:soft|technical|core|key|professional) )?skills?|technologies|(?:professional )?summary|(?:career )?objective|profile|about me|(?:programming )?languages"
        + "|certifications?|achievements?|awards|interests|hobbies|references|contact(?: details)?|activities|publications)"
        + "\\s*(?:[:|–—-]\\s*(.*))?$");
    private static final Pattern NAME = Pattern.compile("[\\p{L}][\\p{L}\\p{M}.'’-]*(?: +[\\p{L}][\\p{L}\\p{M}.'’-]*){1,4}");
    private static final Pattern NOT_NAME = Pattern.compile(
        "(?i)\\b(email|phone|curriculum|vitae|resume|engineer|developer|student|designer|analyst|college|university|institute|"
        + "school|manager|intern|bachelor|master|technology|experience|skills|address|software|data science|graduate|location|contact)\\b");

    Parsed parse(String text) {
        String normalized = Normalizer.normalize(text,Normalizer.Form.NFKC).replace("\u00ad","");
        Matcher email = EMAIL.matcher(normalized);
        String address = email.find() ? email.group() : null;
        String name = null;
        List<String> education = new ArrayList<>(), experience = new ArrayList<>(), projects = new ArrayList<>();
        List<String> section = null;
        StringBuilder skills = new StringBuilder();
        boolean header = true;
        int lineNumber = 0;
        for (String original : normalized.split("\\R")) {
            String line = original.replaceAll("\\h+"," ").strip();
            if (line.isEmpty()) continue;
            lineNumber++;
            Matcher heading = HEADING.matcher(line);
            if (heading.matches()) {
                header = false;
                String title = heading.group(1).toLowerCase(Locale.ROOT);
                if (title.contains("project")) section=projects;
                else if (title.startsWith("educat") || title.startsWith("academic") || title.startsWith("qualification")) section=education;
                else if (title.contains("experience") || title.contains("history") || title.startsWith("internship") || title.equals("employment")) section=experience;
                else section=null;
                line = Objects.toString(heading.group(2),"").strip();
                if (line.isEmpty()) continue;
            }
            if (header && lineNumber<=5 && name==null && line.length()<=200 && !line.equals(normalized.strip())) {
                String first = line.split("[|•]|\\s+[-–—]\\s+",2)[0].replaceFirst("(?i)^(?:full )?name\\s*[:\\-]\\s*","").strip();
                if (first.length()<=80 && NAME.matcher(first).matches() && !NOT_NAME.matcher(first).find()
                        && !first.matches("(?i).*(?:,|\\band\\b).*")) {
                    name = first;
                    if (first.equals(line) && address!=null) continue;
                }
            }
            String entry = line.replaceFirst("^[•·–*-]\\s*","").strip();
            if (section!=null && !entry.isEmpty() && section.size()<30)
                section.add(entry.substring(0,Math.min(500,entry.length())));
            skills.append(EMAIL.matcher(line).replaceAll(" ").replaceAll("(?i)(?:https?://|www\\.)\\S+"," ")).append('\n');
        }
        return new Parsed(new Candidate(name,address,education,experience,projects),skills.toString());
    }
}
