package org.sid.meeting_service.controller;

import org.sid.meeting_service.services.GoogleOAuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/meetings/oauth/google")
public class GoogleOAuthController {
    private final GoogleOAuthService oauth;
    private final String completionRedirect;

    public GoogleOAuthController(GoogleOAuthService oauth,
            @Value("${meeting.google.completion-redirect:http://localhost:4200/meetings?google=connected}") String completionRedirect) {
        this.oauth = oauth;
        this.completionRedirect = completionRedirect;
    }

    @PostMapping("/connect")
    public Map<String, String> connect(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("authorizationUrl", oauth.authorizationUrl(jwt));
    }

    @GetMapping("/status")
    public Map<String, Boolean> status(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("connected", oauth.isConnected(GoogleOAuthService.userId(jwt)));
    }

    @GetMapping("/callback")
    public ResponseEntity<?> callback(@RequestParam(required = false) String code,
                                      @RequestParam(required = false) String state,
                                      @RequestParam(required = false) String error) {
        if (error != null || code == null || state == null)
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Google authorization was not completed. Return to the app and try again.");
        oauth.completeAuthorization(code, state);
        return ResponseEntity.status(HttpStatus.FOUND).location(java.net.URI.create(completionRedirect)).build();
    }
}
