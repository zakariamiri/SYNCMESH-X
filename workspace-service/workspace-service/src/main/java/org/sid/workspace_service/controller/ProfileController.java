package org.sid.workspace_service.controller;

import org.sid.workspace_service.dto.ProfileResponse;
import org.sid.workspace_service.dto.ProfilePhotoRequest;
import org.sid.workspace_service.dto.AuthenticatedUser;
import org.sid.workspace_service.exception.WorkspaceException;
import jakarta.validation.Valid;
import org.sid.workspace_service.mapper.AuthenticatedUserMapper;
import org.sid.workspace_service.service.ProfileService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestBody;

@RestController
@RequestMapping("/api/workspace/me")
public class ProfileController {
    private final ProfileService profiles;
    public ProfileController(ProfileService profiles) {
        this.profiles = profiles;
    }

    @PostMapping
    public ProfileResponse sync(@AuthenticationPrincipal Jwt identity, @Valid @RequestBody(required=false) ProfilePhotoRequest request) {
        var actor=AuthenticatedUserMapper.from(identity);
        if(request!=null&&request.avatarUrl()!=null){
            var photo=AuthenticatedUserMapper.photo(request.avatarUrl());
            if(photo==null)throw new WorkspaceException(400,"La photo doit utiliser une adresse HTTPS valide.");
            actor=new AuthenticatedUser(actor.id(),actor.email(),actor.displayName(),photo);
        }
        return profiles.sync(actor);
    }

    @GetMapping
    public ProfileResponse me(@AuthenticationPrincipal Jwt identity) {
        return profiles.me(AuthenticatedUserMapper.from(identity).id());
    }
}
