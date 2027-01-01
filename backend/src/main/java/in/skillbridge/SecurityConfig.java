package in.skillbridge;

import javax.crypto.SecretKey;
import javax.crypto.KeyGenerator;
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
                .requestMatchers("/api/auth/employer/password").hasAuthority("VERIFIED_EMPLOYER")
                .requestMatchers("/", "/index.html", "/assets/**", "/error", "/api/auth/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/jobs").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/analysis").permitAll()
                .requestMatchers("/api/student/**").hasRole("STUDENT")
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST,"/api/employer/verification").hasAuthority("RESUBMIT")
                .requestMatchers("/api/employer/**").hasAuthority("VERIFIED_EMPLOYER")
                .requestMatchers("/api/profile").hasAnyRole("STUDENT","EMPLOYER")
                .requestMatchers("/api/resumes/*/file").hasAnyAuthority("ROLE_STUDENT","VERIFIED_EMPLOYER")
                .anyRequest().denyAll())
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(jwt -> {
                if ("resubmit".equals(jwt.getClaimAsString("scope"))) {
                    var eligible=db.queryForList("""
                        SELECT u.id FROM users u JOIN employer_profiles e ON u.id=e.user_id
                        WHERE u.id=? AND u.role='EMPLOYER' AND u.suspended=FALSE
                        AND e.verification_status IN ('NOT_SUBMITTED','REJECTED','CORRECTION_REQUESTED')
                        """,jwt.getSubject());
                    if (eligible.isEmpty()) throw new InvalidBearerTokenException("Verification status changed");
                    return new JwtAuthenticationToken(jwt,java.util.List.of(new SimpleGrantedAuthority("RESUBMIT")));
                }
                String role = jwt.getClaimAsString("role");
                var live = db.queryForList("""
                    SELECT COALESCE(e.verification_status,'') FROM refresh_tokens t JOIN users u ON u.id=t.user_id
                    LEFT JOIN employer_profiles e ON e.user_id=u.id
                    WHERE t.id=? AND u.id=? AND u.role=? AND u.suspended=FALSE AND t.revoked=FALSE AND t.expires_at>NOW()
                    """, String.class, jwt.getClaimAsString("sid"), jwt.getSubject(), role);
                if (live.isEmpty() || ("EMPLOYER".equals(role) && !"VERIFIED".equals(live.getFirst()))
                        || ("ADMIN".equals(role) && !AdminAccount.ID.equals(jwt.getSubject())))
                    throw new InvalidBearerTokenException("Session ended");
                var authorities = new java.util.ArrayList<SimpleGrantedAuthority>();
                authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
                if ("EMPLOYER".equals(role) && "VERIFIED".equals(live.getFirst()))
                    authorities.add(new SimpleGrantedAuthority("VERIFIED_EMPLOYER"));
                return new JwtAuthenticationToken(jwt, authorities);
            }))).build();
    }
}
