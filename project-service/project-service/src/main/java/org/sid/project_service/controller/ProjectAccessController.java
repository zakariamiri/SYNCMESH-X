package org.sid.project_service.controller;

import org.sid.project_service.dto.ProjectResponse;
import org.sid.project_service.service.ProjectService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/projects")
public class ProjectAccessController {
    private final ProjectService projects;

    public ProjectAccessController(ProjectService projects) {
        this.projects = projects;
    }

    @GetMapping("/{projectId}/access")
    public ProjectResponse checkAccess(@PathVariable UUID projectId, @AuthenticationPrincipal Jwt jwt) {
        return projects.getForAccessCheck(projectId, jwt);
    }
}
