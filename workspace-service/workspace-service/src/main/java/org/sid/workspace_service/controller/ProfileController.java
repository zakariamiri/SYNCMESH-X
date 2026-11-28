package org.sid.workspace_service.controller;

import org.sid.workspace_service.dto.ProfileResponse;
import org.sid.workspace_service.mapper.AuthenticatedUserMapper;
import org.sid.workspace_service.service.ProfileService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/me")
public class ProfileController {
    private final ProfileService profiles;
    public ProfileController(ProfileService profiles) {
        this.profiles = profiles;
    }

    @PostMapping
    public ProfileResponse sync(@AuthenticationPrincipal Jwt identity) {
        return profiles.sync(AuthenticatedUserMapper.from(identity));
    }

    @GetMapping
    public ProfileResponse me(@AuthenticationPrincipal Jwt identity) {
        return profiles.me(AuthenticatedUserMapper.from(identity).id());
    }
}
