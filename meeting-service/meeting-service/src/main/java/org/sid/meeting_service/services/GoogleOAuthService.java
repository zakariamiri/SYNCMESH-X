package org.sid.meeting_service.services;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.sid.meeting_service.entities.GoogleConnection;
import org.sid.meeting_service.entities.GoogleOAuthState;
import org.sid.meeting_service.repository.GoogleConnectionRepository;
import org.sid.meeting_service.repository.GoogleOAuthStateRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.web.util.UriComponentsBuilder;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.UUID;

@Service
public class GoogleOAuthService {
    private static final String SCOPE = "https://www.googleapis.com/auth/meetings.space.created";
    private final GoogleConnectionRepository connections;
    private final GoogleOAuthStateRepository states;
    private final RestClient http;
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;
    private final byte[] encryptionKey;

    public GoogleOAuthService(GoogleConnectionRepository connections,
            GoogleOAuthStateRepository states, RestClient.Builder builder,
            @Value("${meeting.google.client-id:}") String clientId,
            @Value("${meeting.google.client-secret:}") String clientSecret,
            @Value("${meeting.google.redirect-uri:http://localhost:8087/api/meetings/oauth/google/callback}") String redirectUri,
            @Value("${meeting.google.token-encryption-key:}") String key) {
        this.connections = connections;
        this.states = states;
        this.http = builder.build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.redirectUri = redirectUri;
        byte[] decoded;
        try { decoded = Base64.getDecoder().decode(key); }
        catch (IllegalArgumentException e) { decoded = new byte[0]; }
        this.encryptionKey = decoded;
    }

    @Transactional
    public String authorizationUrl(Jwt jwt) {
        ensureConfigured();
        states.deleteByExpiresAtBefore(OffsetDateTime.now());
        UUID userId = userId(jwt);
        String state = UUID.randomUUID() + UUID.randomUUID().toString().replace("-", "");
        states.save(new GoogleOAuthState(state, userId, OffsetDateTime.now().plusMinutes(10)));
        return UriComponentsBuilder.fromUriString("https://accounts.google.com/o/oauth2/v2/auth")
                .queryParam("client_id", clientId).queryParam("redirect_uri", redirectUri)
                .queryParam("response_type", "code").queryParam("scope", SCOPE)
                .queryParam("access_type", "offline").queryParam("prompt", "consent")
                .queryParam("include_granted_scopes", "true").queryParam("state", state)
                .build().encode().toUriString();
    }

    public boolean isConnected(UUID userId) { return connections.existsById(userId); }

    @Transactional
    public void completeAuthorization(String code, String state) {
        ensureConfigured();
        GoogleOAuthState pending = states.findById(state)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "OAuth state is invalid or expired"));
        states.delete(pending);
        if (pending.getExpiresAt().isBefore(OffsetDateTime.now()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "OAuth state is invalid or expired");
        TokenResponse tokens;
        try {
            tokens = http.post().uri("https://oauth2.googleapis.com/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body("code=" + enc(code) + "&client_id=" + enc(clientId) + "&client_secret=" + enc(clientSecret)
                            + "&redirect_uri=" + enc(redirectUri) + "&grant_type=authorization_code")
                    .retrieve().body(TokenResponse.class);
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Google OAuth authorization code could not be exchanged. Restart Google sign-in and approve access.");
        }
        String refreshToken = tokens == null ? null : tokens.refreshToken();
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Google n'a pas fourni de nouveau jeton de renouvellement. Révoquez l'accès MeshX dans votre compte Google, puis reconnectez-le.");
        }
        connections.save(new GoogleConnection(pending.getUserId(), encrypt(refreshToken), OffsetDateTime.now()));
    }

    public String accessToken(UUID userId) {
        ensureConfigured();
        GoogleConnection connection = connections.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "Connect a Google account before creating meetings"));
        TokenResponse result;
        try {
            result = http.post().uri("https://oauth2.googleapis.com/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body("client_id=" + enc(clientId) + "&client_secret=" + enc(clientSecret)
                            + "&refresh_token=" + enc(decrypt(connection.getEncryptedRefreshToken()))
                            + "&grant_type=refresh_token")
                    .retrieve().body(TokenResponse.class);
        } catch (RestClientResponseException ex) {
            if (ex.getResponseBodyAsString().contains("invalid_grant")) {
                connections.delete(connection);
                throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED,
                        "Votre connexion Google a expiré ou a été révoquée. Reconnectez votre compte Google pour continuer.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Google n'a pas accepté le renouvellement du jeton. Réessayez ou reconnectez votre compte.");
        }
        String token = result == null ? null : result.accessToken();
        if (token == null) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google token refresh failed");
        return token;
    }
    public static UUID userId(Jwt jwt) {
        try { return UUID.fromString(jwt.getSubject()); }
        catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user identity"); }
    }

    private String encrypt(String plain) {
        try {
            byte[] nonce = new byte[12]; new SecureRandom().nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(encryptionKey, "AES"), new GCMParameterSpec(128, nonce));
            byte[] encrypted = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[nonce.length + encrypted.length];
            System.arraycopy(nonce, 0, combined, 0, nonce.length); System.arraycopy(encrypted, 0, combined, nonce.length, encrypted.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) { throw new IllegalStateException("Could not encrypt Google credentials", ex); }
    }
    private void ensureConfigured() {
        if (clientId.isBlank() || clientSecret.isBlank() || redirectUri.isBlank() || encryptionKey.length != 32)
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Google integration is not configured; set the OAuth client credentials, callback URL, and 32-byte base64 token encryption key");
    }
    private String decrypt(String value) {
        try {
            byte[] combined = Base64.getDecoder().decode(value);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(encryptionKey, "AES"), new GCMParameterSpec(128, combined, 0, 12));
            return new String(cipher.doFinal(combined, 12, combined.length - 12), StandardCharsets.UTF_8);
        } catch (Exception ex) { throw new IllegalStateException("Could not decrypt Google credentials", ex); }
    }
    private static String enc(String value) { return java.net.URLEncoder.encode(value, StandardCharsets.UTF_8); }
//    private static String text(JsonNode node, String field) { JsonNode value = node.get(field); return value == null || value.isNull() ? null : value.asText(); }

    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    private record TokenResponse(
            @com.fasterxml.jackson.annotation.JsonProperty("access_token") String accessToken,
            @com.fasterxml.jackson.annotation.JsonProperty("refresh_token") String refreshToken) {}
}
