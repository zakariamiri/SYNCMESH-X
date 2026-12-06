package org.sid.workspace_service.controller;

import org.sid.workspace_service.dto.ProfileResponse;
import org.sid.workspace_service.service.ProfileService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/workspace/profiles")
public class ProfileDirectoryController {
    private final ProfileService profiles;

    public ProfileDirectoryController(ProfileService profiles) { this.profiles = profiles; }

    @GetMapping("/search")
    public List<ProfileResponse> search(@RequestParam(defaultValue = "") String q) {
        return profiles.search(q);
    }
}
