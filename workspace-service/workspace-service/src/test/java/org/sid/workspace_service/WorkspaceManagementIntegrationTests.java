package org.sid.workspace_service;

import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.config.import=", "spring.cloud.config.enabled=false"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class WorkspaceManagementIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager entities;
    final UUID owner = UUID.randomUUID();
    final UUID colleague = UUID.randomUUID();
    final UUID outsider = UUID.randomUUID();
    RequestPostProcessor identity(UUID id, String email) {
        return jwt().jwt(token -> token.subject(id.toString()).claim("email", email)
                .claim("user_metadata", Map.of("full_name", "Test " + id.toString().substring(0, 5))));
    }
    RequestPostProcessor owner() { return identity(owner, "owner@example.test"); }
    RequestPostProcessor colleague() { return identity(colleague, "colleague@example.test"); }
    String input(String name, long version) {
        return "{\"name\":\"" + name + "\",\"description\":\"Notre équipe\",\"color\":\"blue\",\"icon\":\"initials\",\"version\":" + version + "}";
    }
    String create() throws Exception {
        return mvc.perform(post("/api/workspaces").with(owner()).contentType("application/json").content(input("Studio", 0)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("OWNER"))
                .andExpect(jsonPath("$.ownerId").value(owner.toString())).andExpect(jsonPath("$.memberCount").value(1))
                .andReturn().getResponse().getContentAsString();
    }
    String id(String json) { return JsonPath.read(json, "$.id"); }
    String invite(String workspaceId, String email, String role) throws Exception {
        return mvc.perform(post("/api/workspaces/{id}/invitations", workspaceId).with(owner())
                .contentType("application/json").content("{\"email\":\"" + email + "\",\"role\":\"" + role + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    }
    void join(String workspaceId, String role) throws Exception {
        String invitationId = id(invite(workspaceId, "colleague@example.test", role));
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(colleague()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value(role));
    }
    @Test void requiresAuthenticationAndValidatesWorkspaceInput() throws Exception {
        mvc.perform(get("/api/workspaces")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/workspaces").with(owner()).contentType("application/json").content(input("  ", 0))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/workspaces").with(owner()).contentType("application/json").content(input("Studio", 0).replace("blue", "invalid-color"))).andExpect(status().isBadRequest());
    }
    @Test void persistsMultipleWorkspacesAndIsolatesMemberships() throws Exception {
        String workspaceId = id(create()); create();
        mvc.perform(get("/api/workspaces").with(owner())).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/workspaces").with(identity(outsider, "other@example.test"))).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(identity(outsider, "other@example.test"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/workspaces/{id}/members", workspaceId).with(identity(outsider, "other@example.test"))).andExpect(status().isNotFound());
    }
    @Test void verifiesProjectPermissionsFromWorkspaceMembershipAndArchiveState() throws Exception {
        String workspaceId = id(create());
        String path = "/internal/workspaces/" + workspaceId + "/permissions";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(owner())).andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(owner.toString()))
                .andExpect(jsonPath("$.canManageProjects").value(true)).andExpect(jsonPath("$.joinedAt").isNotEmpty());
        mvc.perform(get(path).with(identity(outsider, "other@example.test"))).andExpect(status().isForbidden());
        mvc.perform(get("/internal/workspaces/{id}/permissions", UUID.randomUUID()).with(owner())).andExpect(status().isNotFound());
        join(workspaceId, "VIEWER");
        mvc.perform(get(path).with(colleague())).andExpect(status().isOk())
                .andExpect(jsonPath("$.canRead").value(true)).andExpect(jsonPath("$.canManageProjects").value(false));
        mvc.perform(post("/api/workspaces/{id}/archive", workspaceId).with(owner())).andExpect(status().isOk());
        mvc.perform(get(path).with(owner())).andExpect(status().isOk())
                .andExpect(jsonPath("$.archived").value(true)).andExpect(jsonPath("$.canManageProjects").value(false));
    }
    @Test void savesNewWorkspaceColorsAndSymbols() throws Exception {
        String[] colors = {"mint", "olive", "emerald", "cream", "terracotta"};
        String[] icons = {"folder", "document", "calendar", "board", "shield"};
        for (int i = 0; i < colors.length; i++) {
            String payload = input("Identité " + i, 0).replace("blue", colors[i]).replace("initials", icons[i]);
            String created = mvc.perform(post("/api/workspaces").with(owner()).contentType("application/json").content(payload))
                    .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
            mvc.perform(get("/api/workspaces/{id}", id(created)).with(owner()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.color").value(colors[i]))
                    .andExpect(jsonPath("$.icon").value(icons[i]));
        }
    }
    @Test void bindsInvitationsToSignedEmailAndAcceptsOnlyOnce() throws Exception {
        String workspaceId = id(create()); String invitationId = id(invite(workspaceId, "COLLEAGUE@example.test", "MEMBER"));
        mvc.perform(get("/api/workspaces/invitations").with(colleague())).andExpect(jsonPath("$[0].id").value(invitationId));
        mvc.perform(get("/api/workspaces/invitations").with(identity(outsider, "other@example.test"))).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(identity(outsider, "other@example.test"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(colleague())).andExpect(status().isOk()).andExpect(jsonPath("$.memberCount").value(2));
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(colleague())).andExpect(status().isConflict());
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("MEMBER"));
        mvc.perform(get("/api/workspaces/{id}/members", workspaceId).with(colleague())).andExpect(jsonPath("$.length()").value(2));
    }
    @Test void viewerCanReadButCannotManageOrInvite() throws Exception {
        String workspaceId = id(create()); join(workspaceId, "VIEWER");
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(status().isOk());
        mvc.perform(put("/api/workspaces/{id}", workspaceId).with(colleague()).contentType("application/json").content(input("Changed", 1))).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspaces/{id}/archive", workspaceId).with(colleague())).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspaces/{id}/invitations", workspaceId).with(colleague()).contentType("application/json").content("{\"email\":\"third@example.test\",\"role\":\"MEMBER\"}")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/workspaces/{id}", workspaceId).with(colleague()).contentType("application/json").content("{\"confirmationName\":\"Studio\"}")).andExpect(status().isForbidden());
    }
    @Test void preventsAdminEscalationAndProtectsTheOwner() throws Exception {
        String workspaceId = id(create()); join(workspaceId, "ADMIN");
        mvc.perform(patch("/api/workspaces/{id}/members/{user}/role", workspaceId, owner).with(colleague()).contentType("application/json").content("{\"role\":\"VIEWER\"}")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/workspaces/{id}/members/{user}", workspaceId, owner).with(colleague())).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspaces/{id}/invitations", workspaceId).with(colleague()).contentType("application/json").content("{\"email\":\"third@example.test\",\"role\":\"ADMIN\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspaces/{id}/leave", workspaceId).with(owner())).andExpect(status().isForbidden());
        mvc.perform(patch("/api/workspaces/{id}/members/{user}/role", workspaceId, colleague).with(owner()).contentType("application/json").content("{\"role\":\"VIEWER\"}")).andExpect(status().isNoContent());
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(jsonPath("$.role").value("VIEWER"));
    }
    @Test void adminCanManageLowerRolesButCannotArchiveTheWorkspace() throws Exception {
        String workspaceId = id(create()); join(workspaceId, "ADMIN");
        String current = mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andReturn().getResponse().getContentAsString();
        long version = ((Number) JsonPath.read(current, "$.version")).longValue();
        mvc.perform(put("/api/workspaces/{id}", workspaceId).with(colleague()).contentType("application/json").content(input("Admin update", version))).andExpect(status().isOk());
        String invitation = mvc.perform(post("/api/workspaces/{id}/invitations", workspaceId).with(colleague()).contentType("application/json")
                .content("{\"email\":\"other@example.test\",\"role\":\"VIEWER\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", id(invitation)).with(identity(outsider, "other@example.test"))).andExpect(status().isOk());
        mvc.perform(delete("/api/workspaces/{id}/members/{user}", workspaceId, outsider).with(colleague())).andExpect(status().isNoContent());
        mvc.perform(post("/api/workspaces/{id}/archive", workspaceId).with(colleague())).andExpect(status().isForbidden());
    }
    @Test void declinesInvitationsAndPreventsDuplicatePendingInvites() throws Exception {
        String workspaceId = id(create()); String invitationId = id(invite(workspaceId, "colleague@example.test", "MEMBER"));
        mvc.perform(post("/api/workspaces/{id}/invitations", workspaceId).with(owner()).contentType("application/json")
                .content("{\"email\":\"COLLEAGUE@example.test\",\"role\":\"MEMBER\"}")).andExpect(status().isConflict());
        mvc.perform(post("/api/workspaces/invitations/{id}/decline", invitationId).with(colleague())).andExpect(status().isNoContent());
        mvc.perform(get("/api/workspaces/invitations").with(colleague())).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(status().isNotFound());
    }
    @Test void archivesRestoresAndRequiresExactDeleteConfirmation() throws Exception {
        String workspaceId = id(create()); join(workspaceId, "MEMBER");
        mvc.perform(post("/api/workspaces/{id}/archive", workspaceId).with(owner())).andExpect(status().isOk()).andExpect(jsonPath("$.archived").value(true));
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(status().isOk());
        mvc.perform(put("/api/workspaces/{id}", workspaceId).with(owner()).contentType("application/json").content(input("Changed", 0))).andExpect(status().isConflict());
        mvc.perform(post("/api/workspaces/{id}/restore", workspaceId).with(owner())).andExpect(status().isOk()).andExpect(jsonPath("$.archived").value(false));
        mvc.perform(delete("/api/workspaces/{id}", workspaceId).with(owner()).contentType("application/json").content("{\"confirmationName\":\"Wrong\"}")).andExpect(status().isBadRequest());
        mvc.perform(delete("/api/workspaces/{id}", workspaceId).with(owner()).contentType("application/json").content("{\"confirmationName\":\"Studio\"}")).andExpect(status().isNoContent());
        entities.clear();
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(owner())).andExpect(status().isNotFound());
        mvc.perform(get("/api/workspaces").with(colleague())).andExpect(jsonPath("$.length()").value(0));
    }
    @Test void invalidatesCancelledAndExpiredInvitations() throws Exception {
        String workspaceId = id(create()); String invitationId = id(invite(workspaceId, "colleague@example.test", "MEMBER"));
        mvc.perform(delete("/api/workspaces/{id}/invitations/{invitation}", workspaceId, invitationId).with(owner())).andExpect(status().isNoContent());
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(colleague())).andExpect(status().isConflict());
        invitationId = id(invite(workspaceId, "colleague@example.test", "MEMBER"));
        jdbc.update("update workspace.invitations set expires_at = ? where id = ?", Instant.now().minusSeconds(60).atOffset(java.time.ZoneOffset.UTC), UUID.fromString(invitationId));
        entities.clear();
        mvc.perform(get("/api/workspaces/invitations").with(colleague())).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(post("/api/workspaces/invitations/{id}/accept", invitationId).with(colleague())).andExpect(status().isConflict());
    }
    @Test void detectsStaleEditsAndAllowsMembersToLeave() throws Exception {
        String created = create(); String workspaceId = id(created); long version = ((Number) JsonPath.read(created, "$.version")).longValue();
        mvc.perform(put("/api/workspaces/{id}", workspaceId).with(owner()).contentType("application/json").content(input("New name", version))).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("New name"));
        mvc.perform(put("/api/workspaces/{id}", workspaceId).with(owner()).contentType("application/json").content(input("Old tab", version))).andExpect(status().isConflict());
        join(workspaceId, "MEMBER");
        mvc.perform(post("/api/workspaces/{id}/leave", workspaceId).with(colleague())).andExpect(status().isNoContent());
        mvc.perform(get("/api/workspaces/{id}", workspaceId).with(colleague())).andExpect(status().isNotFound());
    }
}
