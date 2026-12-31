package in.skillbridge;

import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SkillMatchingTest {
    private final SkillMatchingService matcher = new SkillMatchingService(new SkillRepository(null) {
        @Override List<Term> dictionary() {
            var terms = new ArrayList<Term>();
            for (String name : List.of("CSS","Java","JavaScript","Node.js","React","C","C++","C#",".NET","SQL",
                    "MySQL","Git","GitHub","R","Go","Docker","Python","Spring Boot","Machine Learning"))
                terms.add(new Term(name,name,false));
            terms.add(new Term("JS","JavaScript",false));
            terms.add(new Term("React.js","React",false));
            terms.add(new Term("ReactJS","React",false));
            terms.add(new Term("ML","Machine Learning",false));
            terms.add(new Term("Problem-solving","Problem solving",true));
            terms.add(new Term("Problem solving","Problem solving",true));
            return terms;
        }
    });

    @Test void normalizesAliasesAndCountsEachSkillOnce() {
        var result = matcher.match("js, JavaScript, Js, JS, CSS, Problem-solving, ML, React.js",
            "JS and ReactJS with machine learning, problem solving", "JavaScript, JS, Python, Docker");
        assertEquals(List.of("JavaScript","Machine Learning","Problem solving","React"), result.matchingSkills());
        assertEquals(List.of("CSS"),result.additionalSkills());
        assertEquals(List.of("Docker","Python"),result.missingSkills());
        assertEquals(List.of("Problem solving"),result.softSkills());
        assertEquals(new BigDecimal("66.67"),result.matchPercentage());
    }

    @Test void respectsPunctuationAndWholeTerms() {
        var result = matcher.match("C++ / C# / .NET / Node.js / GitHub / MySQL / JavaScript / React.js",
            "Java, SQL, C, Git", "");
        assertEquals(List.of(".NET","C#","C++","GitHub","JavaScript","MySQL","Node.js","React"), result.extractedSkills());
        assertEquals(0,result.matchPercentage().signum());
        assertTrue(matcher.match("reactive digital projects and javascripted code","", "").extractedSkills().isEmpty());
    }

    @Test void filtersOptionalAndNegatedRequirements() {
        var result = matcher.match("Java, Python","Java is required. Docker is optional. No experience with Git required.\n"
            + "Nice-to-have:\n- React\n- SQL\nRequired skills:\nPython", "");
        assertEquals(List.of("Java","Python"),result.requiredSkills());
        assertEquals(new BigDecimal("100.00"),result.matchPercentage());
        assertEquals(List.of("Java","SQL"),matcher.match("","Java, SQL, Docker is optional.","").requiredSkills());
        assertEquals(List.of("Python"),matcher.match("","Python required; no Java experience needed.","").requiredSkills());
        assertEquals(List.of("Java"),matcher.match("","Java and React are not required.","Java").requiredSkills());
    }

    @Test void unknownsAndOrdinaryWordsDoNotProduceInventedScores() {
        assertNull(matcher.match("Java","Go to our careers page for more details.","").matchPercentage());
        assertTrue(matcher.match("R&D and R & D","", "").extractedSkills().isEmpty());
        var custom = matcher.match("Built pipelines in CloudTool+","", "CloudTool+, cloudtool+");
        assertEquals(List.of("CloudTool+"),custom.matchingSkills());
    }

    @Test void readsSectionsWithoutUsingContactAddressesAsSkills() {
        var parsed = new ResumeParserService().parse("""
            Name: Asha Rao
            js@python.example | https://github.com/example
            EDUCATION: B.Tech
            Internship Experience
            Developer
            Academic Projects
            A portfolio in React
            Technical Skills: CSS, Java
            """);
        assertEquals("Asha Rao",parsed.candidate().name());
        assertEquals(List.of("B.Tech"),parsed.candidate().education());
        assertEquals(List.of("Developer"),parsed.candidate().experience());
        assertEquals(List.of("A portfolio in React"),parsed.candidate().projects());
        assertEquals(List.of("CSS","Java","React"),matcher.match(parsed.skillText(),"","").extractedSkills());
    }
}
