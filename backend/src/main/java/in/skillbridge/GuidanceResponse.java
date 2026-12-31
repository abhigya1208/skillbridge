package in.skillbridge;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import tools.jackson.databind.*;
import tools.jackson.databind.json.JsonMapper;

// One schema for generation and validation. No field can supply or change a match result.
final class GuidanceResponse {
    private static final Map<String,String> TEXT = Map.of("type","string");
    private static final Map<String,Object> ITEMS = list(TEXT,4);
    static final JsonNode SCHEMA = JsonMapper.builder().build().valueToTree(object(Map.of(
        "feedback",object(Map.of("strengths",ITEMS,"weaknesses",ITEMS,"resumeImprovements",ITEMS,"rolePreparation",ITEMS)),
        "roadmap",list(object(Map.of("skill",TEXT,"sequence",TEXT,"project",TEXT,
            "weeks",Map.of("type","integer","minimum",1,"maximum",52),"resourceSearch",TEXT)),5),
        "careers",list(object(Map.of("role",TEXT,"reason",TEXT,"skillsToLearn",ITEMS)),3),
        "interview",object(Map.of("technicalQuestions",ITEMS,"hrQuestions",ITEMS,"topics",ITEMS))
    )));

    private static Map<String,Object> object(Map<String,Object> properties) {
        return Map.of("type","object","properties",properties,"required",properties.keySet(),"additionalProperties",false);
    }

    private static Map<String,Object> list(Object item, int max) {
        return Map.of("type","array","items",item,"minItems",1,"maxItems",max);
    }

    private static final Pattern UNSAFE = Pattern.compile(
        "(?iu)[%٪<>@\\p{Cc}\\p{Cf}]|://|www\\.|\\]\\(|\\b(?:mailto|javascript):|"
        + "\\b(?!(?:[bm]\\.(?:tech|sc|com|ca|ba)|ph\\.d|asp\\.net|(?:node|next|nuxt|react|vue|express|three|d3)\\.js)\\b)"
        + "[\\p{L}\\d-]+\\.[a-z]{2,24}\\b|"
        + "\\b(?:per\\s*cent(?:age)?s?|scores?|rating|match rate|out of (?:ten|a hundred|\\d+))\\b|"
        + "\\d\\s*/\\s*\\d|\\b(?:fit|match|compatibility)\\s*(?:is|of|:)?\\s*\\d|\\d+\\s*(?:fit|match)\\b");

    static boolean valid(JsonNode result, GuidanceFacts facts) {
        if (!validField(result,SCHEMA)) return false;
        List<String> priorities = facts.missingSkills().isEmpty() ? facts.matchedSkills() : facts.missingSkills();
        var seen = new HashSet<String>();
        for (var step : result.path("roadmap")) {
            String skill = step.path("skill").stringValue();
            if (!priorities.contains(skill) || !seen.add(skill)) return false;
        }
        return true;
    }

    private static boolean validField(JsonNode value, JsonNode schema) {
        switch (schema.path("type").stringValue()) {
            case "object":
                JsonNode fields = schema.path("properties");
                if (!value.isObject() || value.size()!=fields.size()) return false;
                for (var field : fields.properties()) {
                    if (!validField(value.path(field.getKey()),field.getValue())) return false;
                }
                return true;
            case "array":
                if (!value.isArray() || value.size()<schema.path("minItems").asInt()
                    || value.size()>schema.path("maxItems").asInt()) return false;
                for (var item : value) if (!validField(item,schema.path("items"))) return false;
                return true;
            case "integer":
                return value.isIntegralNumber() && value.canConvertToInt()
                    && value.asInt()>=schema.path("minimum").asInt() && value.asInt()<=schema.path("maximum").asInt();
            case "string":
                return value.isString() && !value.stringValue().isBlank() && value.stringValue().length()<=500
                    && !UNSAFE.matcher(Normalizer.normalize(value.stringValue(),Normalizer.Form.NFKC)).find();
            default:
                return false;
        }
    }
}
