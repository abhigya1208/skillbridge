package in.skillbridge;

import javax.crypto.SecretKey;
import javax.crypto.KeyGenerator;
import java.util.List;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

@Configuration
class SecurityConfig {
    @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(12); }

    // One local Spring process. On restart, saved refresh sessions issue new access tokens.
    @Bean SecretKey signingKey() throws Exception {
        var generator = KeyGenerator.getInstance("HmacSHA256");
        generator.init(256);
        return generator.generateKey();
    }

    @Bean JwtEncoder encoder(SecretKey key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    @Bean JwtDecoder decoder(SecretKey key) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("skillbridge"));
        return decoder;
    }

    @Bean SecurityFilterChain security(HttpSecurity http, JdbcTemplate db) throws Exception {
        var csrf = new CookieCsrfTokenRepository();
        // Only authentication endpoints use cookies. Resource requests use bearer JWTs.
        csrf.setCookieCustomizer(cookie -> cookie.sameSite("Strict").path("/api/auth"));
        return http
            .headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(
                "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(c -> c.csrfTokenRepository(csrf).csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                // One-time analysis accepts only the attached PDF and never reads or changes account data.
                .ignoringRequestMatchers("/api/analysis"))
            .logout(l -> l.disable())
            .authorizeHttpRequests(a -> a
                .requestMatchers("/", "/index.html", "/assets/**", "/error", "/api/auth/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/jobs").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/analysis").permitAll()
                .requestMatchers("/api/student/**").hasRole("STUDENT")
                .requestMatchers("/api/employer/**").hasRole("EMPLOYER")
                .requestMatchers("/api/profile", "/api/resumes/*/file").authenticated()
                .anyRequest().denyAll())
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(jwt -> {
                String role = jwt.getClaimAsString("role");
                Integer live = db.queryForObject("""
                    SELECT COUNT(*) FROM refresh_tokens t JOIN users u ON u.id=t.user_id
                    WHERE t.id=? AND u.id=? AND u.role=? AND t.revoked=FALSE AND t.expires_at>NOW()
                    """, Integer.class, jwt.getClaimAsString("sid"), jwt.getSubject(), role);
                if (live != 1) throw new InvalidBearerTokenException("Session ended");
                return new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
            }))).build();
    }
}
