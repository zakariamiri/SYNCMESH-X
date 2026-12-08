package org.sid.workspace_service.service;

import java.time.Instant;
import java.util.*;
import org.sid.workspace_service.dto.*;
import org.sid.workspace_service.entity.*;
import org.sid.workspace_service.exception.WorkspaceException;
import org.sid.workspace_service.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class WorkspaceService {
    private final WorkspaceRepository workspaces;
    private final WorkspaceMembershipRepository memberships;
    private final WorkspaceInvitationRepository invitations;
    private final ProfileRepository profiles;
    private final ProfileService profileService;
    public WorkspaceService(WorkspaceRepository workspaces, WorkspaceMembershipRepository memberships,
            WorkspaceInvitationRepository invitations, ProfileRepository profiles, ProfileService profileService) {
        this.workspaces = workspaces; this.memberships = memberships; this.invitations = invitations;
        this.profiles = profiles; this.profileService = profileService;
    }
    @Transactional(readOnly = true)
    public List<WorkspaceResponse> list(AuthenticatedUser actor) {
        var roles = new HashMap<UUID, WorkspaceRole>();
        memberships.findAllByUserId(actor.id()).forEach(m -> roles.put(m.getWorkspaceId(), m.getRole()));
        return workspaces.findAllById(roles.keySet()).stream()
                .sorted(Comparator.comparing(Workspace::getUpdatedAt).reversed())
                .map(w -> response(w, roles.get(w.getId()))).toList();
    }
    public WorkspaceResponse create(AuthenticatedUser actor, WorkspaceInput input) {
        profileService.sync(actor);
        var workspace = workspaces.saveAndFlush(new Workspace(actor.id(), input.name(), input.description(), input.color(), input.icon()));
        memberships.saveAndFlush(new WorkspaceMembership(workspace.getId(), actor.id(), WorkspaceRole.OWNER));
        return response(workspace, WorkspaceRole.OWNER);
    }
    @Transactional(readOnly = true)
    public WorkspaceResponse get(UUID id, AuthenticatedUser actor) {
        var workspace = find(id, false); return response(workspace, member(id, actor.id()).getRole());
    }
    @Transactional(readOnly = true)
    public WorkspaceProjectPermission projectPermissions(UUID id, AuthenticatedUser actor) {
        var workspace = find(id, false);
        var membership = memberships.findByWorkspaceIdAndUserId(id, actor.id())
                .orElseThrow(() -> fail(403, "Vous n’êtes pas membre de cet espace."));
        var role = membership.getRole();
        boolean manages = !workspace.isArchived() && (role == WorkspaceRole.OWNER || role == WorkspaceRole.ADMIN);
        return new WorkspaceProjectPermission(id, actor.id(), workspace.getName(), role, workspace.isArchived(), true, manages, membership.getJoinedAt());
    }
    public WorkspaceResponse update(UUID id, AuthenticatedUser actor, WorkspaceInput input) {
        var workspace = find(id, true); var role = manager(id, actor.id()); active(workspace);
        if (input.version() == null || !input.version().equals(workspace.getVersion()))
            throw fail(409, "Cet espace a été modifié. Actualisez la page avant de réessayer.");
        workspace.revise(input.name(), input.description(), input.color(), input.icon());
        workspaces.saveAndFlush(workspace); return response(workspace, role);
    }
    public WorkspaceResponse archive(UUID id, AuthenticatedUser actor, boolean archived) {
        var workspace = find(id, true); owner(id, actor.id()); workspace.archive(archived);
        workspaces.saveAndFlush(workspace); return response(workspace, WorkspaceRole.OWNER);
    }
    public void delete(UUID id, AuthenticatedUser actor, String confirmationName) {
        var workspace = find(id, true); owner(id, actor.id());
        if (!workspace.getName().equals(confirmationName)) throw fail(400, "Saisissez le nom exact de l’espace pour confirmer la suppression.");
        workspaces.delete(workspace); workspaces.flush();
    }
    public void leave(UUID id, AuthenticatedUser actor) {
        var workspace = find(id, true); var membership = member(id, actor.id());
        if (membership.getRole() == WorkspaceRole.OWNER) throw fail(403, "Le propriétaire ne peut pas quitter son espace.");
        memberships.delete(membership); workspace.touch();
    }
    @Transactional(readOnly = true)
    public List<WorkspaceMemberResponse> members(UUID id, AuthenticatedUser actor) {
        find(id, false); member(id, actor.id());
        return memberships.findAllByWorkspaceIdOrderByJoinedAtAsc(id).stream().map(m -> {
            var profile = profiles.findById(m.getUserId()).orElseThrow(() -> fail(404, "Profil introuvable."));
            return new WorkspaceMemberResponse(m.getUserId(), profile.getDisplayName(), profile.getEmail(), m.getRole(), "ACTIVE", m.getJoinedAt(), profile.getAvatarUrl());
        }).toList();
    }
    public void changeRole(UUID id, UUID userId, AuthenticatedUser actor, WorkspaceRole role) {
        var workspace = find(id, true); var actorRole = manager(id, actor.id()); active(workspace);
        var target = member(id, userId); manageable(actor, actorRole, target, role);
        target.changeRole(role); workspace.touch();
    }
    public void removeMember(UUID id, UUID userId, AuthenticatedUser actor) {
        var workspace = find(id, true); var actorRole = manager(id, actor.id()); active(workspace);
        var target = member(id, userId); manageable(actor, actorRole, target, target.getRole());
        memberships.delete(target); workspace.touch();
    }
    private void manageable(AuthenticatedUser actor, WorkspaceRole actorRole, WorkspaceMembership target, WorkspaceRole nextRole) {
        if (target.getUserId().equals(actor.id())) throw fail(403, "Utilisez l’action Quitter l’espace pour votre propre compte.");
        if (target.getRole() == WorkspaceRole.OWNER || nextRole == WorkspaceRole.OWNER)
            throw fail(403, "Le rôle du propriétaire ne peut pas être modifié.");
        if (actorRole == WorkspaceRole.ADMIN && (target.getRole() == WorkspaceRole.ADMIN || nextRole == WorkspaceRole.ADMIN))
            throw fail(403, "Seul le propriétaire peut gérer les administrateurs.");
    }
    @Transactional(readOnly = true)
    public List<WorkspaceInvitationResponse> invitations(UUID id, AuthenticatedUser actor) {
        var workspace = find(id, false); manager(id, actor.id());
        return invitations.findAllByWorkspaceIdOrderByCreatedAtDesc(id).stream()
                .filter(WorkspaceInvitation::pending).map(i -> invitationResponse(i, workspace)).toList();
    }
    public WorkspaceInvitationResponse invite(UUID id, AuthenticatedUser actor, InviteWorkspaceMemberRequest input) {
        var workspace = find(id, true); var role = manager(id, actor.id()); active(workspace);
        if (input.role() == WorkspaceRole.OWNER || (role == WorkspaceRole.ADMIN && input.role() == WorkspaceRole.ADMIN))
            throw fail(403, "Vous ne pouvez pas attribuer ce rôle.");
        String email = normalize(input.email());
        boolean alreadyMember = memberships.findAllByWorkspaceIdOrderByJoinedAtAsc(id).stream()
                .map(m -> profiles.findById(m.getUserId()).orElse(null))
                .anyMatch(p -> p != null && email.equals(normalize(p.getEmail())));
        if (alreadyMember) throw fail(409, "Cette personne fait déjà partie de l’espace.");
        var invitation = invitations.findByWorkspaceIdAndEmail(id, email).orElse(null);
        if (invitation != null && invitation.pending()) throw fail(409, "Une invitation est déjà en attente pour cette adresse.");
        if (invitation == null) invitation = new WorkspaceInvitation(id, email, input.role(), actor.id());
        else invitation.renew(input.role(), actor.id());
        invitations.saveAndFlush(invitation); workspace.touch(); return invitationResponse(invitation, workspace);
    }
    public void cancelInvitation(UUID id, UUID invitationId, AuthenticatedUser actor) {
        var workspace = find(id, true); var role = manager(id, actor.id()); active(workspace);
        var invitation = invitations.findById(invitationId).filter(i -> id.equals(i.getWorkspaceId()))
                .orElseThrow(() -> fail(404, "Invitation introuvable."));
        if (role == WorkspaceRole.ADMIN && invitation.getRole() == WorkspaceRole.ADMIN)
            throw fail(403, "Seul le propriétaire peut gérer cette invitation.");
        if (!invitation.pending()) throw fail(409, "Cette invitation n’est plus en attente.");
        invitation.finish(WorkspaceInvitation.Status.CANCELLED); workspace.touch();
    }
    @Transactional(readOnly = true)
    public List<WorkspaceInvitationResponse> myInvitations(AuthenticatedUser actor) {
        if (normalize(actor.email()).isEmpty()) return List.of();
        return invitations.findAllByEmailAndStatusAndExpiresAtAfter(normalize(actor.email()), WorkspaceInvitation.Status.PENDING, Instant.now())
                .stream().map(i -> workspaces.findById(i.getWorkspaceId()).filter(w -> !w.isArchived())
                        .map(w -> invitationResponse(i, w)).orElse(null)).filter(Objects::nonNull).toList();
    }
    public WorkspaceResponse accept(UUID invitationId, AuthenticatedUser actor) {
        var workspace = invitationWorkspace(invitationId);
        var invitation = recipientInvitation(invitationId, actor); active(workspace);
        profileService.sync(actor);
        var membership = memberships.findByWorkspaceIdAndUserId(workspace.getId(), actor.id())
                .orElseGet(() -> memberships.saveAndFlush(new WorkspaceMembership(workspace.getId(), actor.id(), invitation.getRole())));
        invitation.finish(WorkspaceInvitation.Status.ACCEPTED); workspace.touch(); workspaces.saveAndFlush(workspace);
        return response(workspace, membership.getRole());
    }
    public void decline(UUID invitationId, AuthenticatedUser actor) {
        invitationWorkspace(invitationId); recipientInvitation(invitationId, actor).finish(WorkspaceInvitation.Status.DECLINED);
    }
    private Workspace invitationWorkspace(UUID invitationId) {
        return find(invitations.findWorkspaceId(invitationId).orElseThrow(() -> fail(404, "Invitation introuvable.")), true);
    }
    private WorkspaceInvitation recipientInvitation(UUID invitationId, AuthenticatedUser actor) {
        var invitation = invitations.findById(invitationId).orElseThrow(() -> fail(404, "Invitation introuvable."));
        if (normalize(actor.email()).isEmpty() || !invitation.getEmail().equals(normalize(actor.email())))
            throw fail(403, "Connectez-vous avec l’adresse email destinataire de cette invitation.");
        if (!invitation.pending()) throw fail(409, "Cette invitation a expiré ou a déjà été traitée.");
        return invitation;
    }
    private Workspace find(UUID id, boolean locked) {
        return (locked ? workspaces.findLockedById(id) : workspaces.findById(id)).orElseThrow(() -> fail(404, "Cet espace est introuvable ou ne vous est pas accessible."));
    }
    private WorkspaceMembership member(UUID id, UUID userId) {
        return memberships.findByWorkspaceIdAndUserId(id, userId).orElseThrow(() -> fail(404, "Cet espace est introuvable ou ne vous est pas accessible."));
    }
    private WorkspaceRole manager(UUID id, UUID userId) {
        var role = member(id, userId).getRole();
        if (role != WorkspaceRole.OWNER && role != WorkspaceRole.ADMIN) throw fail(403, "Vous n’avez pas les droits pour gérer cet espace.");
        return role;
    }
    private void owner(UUID id, UUID userId) {
        if (member(id, userId).getRole() != WorkspaceRole.OWNER) throw fail(403, "Cette action est réservée au propriétaire.");
    }
    private void active(Workspace workspace) { if (workspace.isArchived()) throw fail(409, "Restaurez cet espace avant de le modifier."); }
    private WorkspaceResponse response(Workspace workspace, WorkspaceRole role) {
        String ownerName = profiles.findById(workspace.getOwnerId()).map(WorkspaceProfile::getDisplayName).orElse("Propriétaire");
        return new WorkspaceResponse(workspace.getId(), workspace.getName(), workspace.getDescription(), workspace.getColor(), workspace.getIcon(),
                workspace.isArchived(), workspace.getOwnerId(), ownerName, memberships.countByWorkspaceId(workspace.getId()), role,
                workspace.getCreatedAt(), workspace.getUpdatedAt(), workspace.getVersion());
    }
    private WorkspaceInvitationResponse invitationResponse(WorkspaceInvitation i, Workspace workspace) {
        return new WorkspaceInvitationResponse(i.getId(), workspace.getId(), workspace.getName(), i.getEmail(), i.getRole(),
                i.pending() ? "PENDING" : i.getStatus().name(), i.getCreatedAt(), i.getExpiresAt());
    }
    private static String normalize(String email) { return email == null ? "" : email.strip().toLowerCase(Locale.ROOT); }
    private static WorkspaceException fail(int status, String detail) { return new WorkspaceException(status, detail); }
}
