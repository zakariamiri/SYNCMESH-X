package org.sid.workspace_service.controller;
import java.util.UUID;
import org.sid.workspace_service.dto.WorkspaceProjectPermission;
import org.sid.workspace_service.mapper.AuthenticatedUserMapper;
import org.sid.workspace_service.service.WorkspaceService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/internal/workspaces")
public class WorkspacePermissionController {
    private final WorkspaceService service;
    public WorkspacePermissionController(WorkspaceService service) { this.service = service; }
    @GetMapping("/{id}/permissions")
    public WorkspaceProjectPermission permissions(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) {
        return service.projectPermissions(id, AuthenticatedUserMapper.from(jwt));
    }
}
