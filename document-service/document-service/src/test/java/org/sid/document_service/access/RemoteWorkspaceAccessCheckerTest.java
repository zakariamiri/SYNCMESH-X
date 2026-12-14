package org.sid.document_service.access;

import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class RemoteWorkspaceAccessCheckerTest {
    private final UUID user = UUID.randomUUID();
    private final UUID workspace = UUID.randomUUID();
    private final UUID project = UUID.randomUUID();
    private final RestClient.Builder workspaceClient = RestClient.builder().baseUrl("https://workspace.example");
    private final RestClient.Builder projectClient = RestClient.builder().baseUrl("https://project.example");
    private final MockRestServiceServer workspaces = MockRestServiceServer.bindTo(workspaceClient).build();
    private final MockRestServiceServer projects = MockRestServiceServer.bindTo(projectClient).build();
    private final RemoteWorkspaceAccessChecker checker =
            new RemoteWorkspaceAccessChecker(workspaceClient.build(), projectClient.build());

    @BeforeEach
    void authenticate() {
        var jwt = Jwt.withTokenValue("test-jwt").header("alg", "RS256").subject(user.toString()).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void memberCanEditInAnActiveAssignedProject() {
        respondWorkspace("MEMBER", false);
        projects.expect(requestTo("https://project.example/api/workspaces/" + workspace + "/projects/" + project))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer test-jwt"))
                .andRespond(withSuccess("""
                        {"id":"%s","workspaceId":"%s","status":"ACTIVE"}
                        """.formatted(project, workspace), MediaType.APPLICATION_JSON));
        assertTrue(checker.allows(user, workspace, project, WorkspaceAccessChecker.Action.EDIT));
        workspaces.verify();
        projects.verify();
    }

    @Test
    void viewerCannotWrite() {
        respondWorkspace("VIEWER", false);
        assertFalse(checker.allows(user, workspace, project, WorkspaceAccessChecker.Action.CREATE));
        workspaces.verify();
        projects.verify();
    }

    @Test
    void projectFromAnotherWorkspaceIsRejectedEvenIfItsIdMatches() {
        respondWorkspace("MEMBER", false);
        projects.expect(requestTo("https://project.example/api/workspaces/" + workspace + "/projects/" + project))
                .andRespond(withSuccess("""
                        {"id":"%s","workspaceId":"%s","status":"ACTIVE"}
                        """.formatted(project, UUID.randomUUID()), MediaType.APPLICATION_JSON));
        assertFalse(checker.allows(user, workspace, project, WorkspaceAccessChecker.Action.EDIT));
        workspaces.verify();
        projects.verify();
    }

    @Test
    void upstreamFailureCannotGrantAccess() {
        workspaces.expect(requestTo(workspaceEndpoint())).andRespond(withServerError());
        var error = assertThrows(ResponseStatusException.class,
                () -> checker.allows(user, workspace, null, WorkspaceAccessChecker.Action.READ));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
    }

    private void respondWorkspace(String role, boolean archived) {
        workspaces.expect(requestTo(workspaceEndpoint())).andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer test-jwt"))
                .andRespond(withSuccess("""
                        {"workspaceId":"%s","userId":"%s","role":"%s","archived":%b,"canRead":true}
                        """.formatted(workspace, user, role, archived), MediaType.APPLICATION_JSON));
    }

    private String workspaceEndpoint() {
        return "https://workspace.example/internal/workspaces/" + workspace + "/permissions";
    }
}
