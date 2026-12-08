package org.sid.workspace_service.controller;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.sid.workspace_service.dto.*;
import org.sid.workspace_service.mapper.AuthenticatedUserMapper;
import org.sid.workspace_service.service.WorkspaceService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/workspaces")
public class WorkspaceController {
    private final WorkspaceService service;
    public WorkspaceController(WorkspaceService service) { this.service = service; }
    private AuthenticatedUser actor(Jwt jwt) { return AuthenticatedUserMapper.from(jwt); }
    @GetMapping public List<WorkspaceResponse> list(@AuthenticationPrincipal Jwt jwt) { return service.list(actor(jwt)); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public WorkspaceResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody WorkspaceInput input) { return service.create(actor(jwt), input); }
    @GetMapping("/{id}") public WorkspaceResponse get(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.get(id, actor(jwt)); }
    @PutMapping("/{id}") public WorkspaceResponse update(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody WorkspaceInput input) { return service.update(id, actor(jwt), input); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody DeleteWorkspaceRequest input) { service.delete(id, actor(jwt), input.confirmationName()); }
    @PostMapping("/{id}/archive") public WorkspaceResponse archive(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.archive(id, actor(jwt), true); }
    @PostMapping("/{id}/restore") public WorkspaceResponse restore(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.archive(id, actor(jwt), false); }
    @PostMapping("/{id}/leave") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { service.leave(id, actor(jwt)); }
    @GetMapping("/{id}/members") public List<WorkspaceMemberResponse> members(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.members(id, actor(jwt)); }
    @PatchMapping("/{id}/members/{userId}/role") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void role(@PathVariable UUID id, @PathVariable UUID userId, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ChangeWorkspaceRoleRequest input) { service.changeRole(id, userId, actor(jwt), input.role()); }
    @DeleteMapping("/{id}/members/{userId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable UUID id, @PathVariable UUID userId, @AuthenticationPrincipal Jwt jwt) { service.removeMember(id, userId, actor(jwt)); }
    @GetMapping("/{id}/invitations") public List<WorkspaceInvitationResponse> invitations(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.invitations(id, actor(jwt)); }
    @PostMapping("/{id}/invitations") @ResponseStatus(HttpStatus.CREATED)
    public WorkspaceInvitationResponse invite(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody InviteWorkspaceMemberRequest input) { return service.invite(id, actor(jwt), input); }
    @DeleteMapping("/{id}/invitations/{invitationId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable UUID id, @PathVariable UUID invitationId, @AuthenticationPrincipal Jwt jwt) { service.cancelInvitation(id, invitationId, actor(jwt)); }
    @GetMapping("/invitations") public List<WorkspaceInvitationResponse> mine(@AuthenticationPrincipal Jwt jwt) { return service.myInvitations(actor(jwt)); }
    @PostMapping("/invitations/{id}/accept") public WorkspaceResponse accept(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { return service.accept(id, actor(jwt)); }
    @PostMapping("/invitations/{id}/decline") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decline(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) { service.decline(id, actor(jwt)); }
}
