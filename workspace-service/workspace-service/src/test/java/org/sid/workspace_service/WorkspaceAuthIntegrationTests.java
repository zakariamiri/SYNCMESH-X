package org.sid.workspace_service;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sid.workspace_service.repository.ProfileRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class WorkspaceAuthIntegrationTests {
    static final String ISSUER = "https://identity.example/auth/v1";
    static final String USER_ID = UUID.randomUUID().toString();
    static final RSAKey KEY;
    static final HttpServer JWKS;
    static {
        try {
            KEY = new RSAKeyGenerator(2048).keyID("workspace-test").generate();
            JWKS = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JWKS.createContext("/keys", exchange -> {
                byte[] body = new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                try (var output = exchange.getResponseBody()) { output.write(body); }
            });
            JWKS.start();
        } catch (Exception exception) { throw new ExceptionInInitializerError(exception); }
    }
    @DynamicPropertySource
    static void identityConfig(DynamicPropertyRegistry properties) {
        properties.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", () -> ISSUER);
        properties.add("spring.security.oauth2.resourceserver.jwt.jwk-set-uri", () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/keys");
    }
    @Autowired MockMvc mvc;
    @Autowired ProfileRepository profiles;
    @BeforeEach void clearProfiles() { profiles.deleteAll(); }
    @AfterAll static void stopJwksServer() { JWKS.stop(0); }

    static String token(Map<String, Object> overrides) throws Exception {
        var builder = new JWTClaimsSet.Builder().issuer(ISSUER).subject(USER_ID).audience("authenticated")
                .issueTime(Date.from(Instant.now().minusSeconds(1))).expirationTime(Date.from(Instant.now().plusSeconds(300)))
                .claim("role", "authenticated").claim("email", "member@example.com")
                .claim("user_metadata", Map.of("full_name", "Membre Test"));
        overrides.forEach(builder::claim);
        var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(KEY.getKeyID()).build(), builder.build());
        jwt.sign(new RSASSASigner(KEY));
        return jwt.serialize();
    }
    @Test void rejectsMissingAndMalformedTokens() throws Exception {
        mvc.perform(get("/api/workspace/me")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/workspace/me").header("Authorization", "Bearer invalid-token")).andExpect(status().isUnauthorized());
        assertThat(profiles.count()).isZero();
    }
    @Test void validatesSignatureAndCreatesOnlyTheSignedInIdentityIdempotently() throws Exception {
        String bearer = "Bearer " + token(Map.of());
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(post("/api/workspace/me").header("Authorization", bearer)
                    .contentType("application/json").content("{\"id\":\"" + UUID.randomUUID() + "\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(USER_ID))
                    .andExpect(jsonPath("$.displayName").value("Membre Test")).andExpect(jsonPath("$.password").doesNotExist());
        }
        assertThat(profiles.count()).isEqualTo(1);
        mvc.perform(get("/api/workspace/me").header("Authorization", bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value("member@example.com"));
    }
    @Test void rejectsWrongIssuerAudienceRoleSubjectAndAnonymousIdentities() throws Exception {
        for (var claims : java.util.List.of(Map.<String,Object>of("iss", "https://untrusted.example"), Map.<String,Object>of("aud", "another-api"),
                Map.<String,Object>of("role", "anon"), Map.<String,Object>of("sub", "not-a-uuid"), Map.<String,Object>of("is_anonymous", true))) {
            mvc.perform(post("/api/workspace/me").header("Authorization", "Bearer " + token(claims))).andExpect(status().isUnauthorized());
        }
        assertThat(profiles.count()).isZero();
    }
    @Test void rejectsExpiredAndForgedSignatures() throws Exception {
        mvc.perform(post("/api/workspace/me").header("Authorization", "Bearer " + token(Map.of("iat", Date.from(Instant.now().minusSeconds(600)), "exp", Date.from(Instant.now().minusSeconds(300))))))
                .andExpect(status().isUnauthorized());
        var parsed = SignedJWT.parse(token(Map.of()));
        var jwt = new SignedJWT(parsed.getHeader(), parsed.getJWTClaimsSet());
        jwt.sign(new RSASSASigner(new RSAKeyGenerator(2048).generate()));
        mvc.perform(post("/api/workspace/me").header("Authorization", "Bearer " + jwt.serialize())).andExpect(status().isUnauthorized());
        assertThat(profiles.count()).isZero();
    }
    @Test void isolatesProfilesByTokenSubject() throws Exception {
        mvc.perform(post("/api/workspace/me").header("Authorization", "Bearer " + token(Map.of()))).andExpect(status().isOk());
        String otherUser = UUID.randomUUID().toString();
        mvc.perform(get("/api/workspace/me").header("Authorization", "Bearer " + token(Map.of("sub", otherUser)))).andExpect(status().isNotFound());
    }
    @Test void permitsOnlyTheConfiguredBrowserOrigin() throws Exception {
        mvc.perform(options("/api/workspace/me").header("Origin", "http://localhost:4200").header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:4200"));
        mvc.perform(options("/api/workspace/me").header("Origin", "https://untrusted.example").header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
    }
}
