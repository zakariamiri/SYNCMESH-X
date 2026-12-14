package org.sid.document_service.access;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Set;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class RemoteWorkspaceAccessChecker implements WorkspaceAccessChecker {
    private static final Set<String> EDITORS = Set.of("OWNER", "ADMIN", "MEMBER");
    private final RestClient workspaces;
    private final RestClient projects;

    @Autowired
    public RemoteWorkspaceAccessChecker(
            @Value("${document.workspace-service-url}") String workspaceUrl,
            @Value("${document.project-service-url}") String projectUrl) {
        var factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(5));
        workspaces = RestClient.builder().baseUrl(workspaceUrl).requestFactory(factory).build();
        projects = RestClient.builder().baseUrl(projectUrl).requestFactory(factory).build();
    }

    RemoteWorkspaceAccessChecker(RestClient workspaces, RestClient projects) {
        this.workspaces = workspaces;
        this.projects = projects;
    }

    @Override
    public boolean allows(UUID userId, UUID workspaceId, UUID projectId, Action action) {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken auth)
                || !userId.toString().equalsIgnoreCase(auth.getToken().getSubject())) return false;
        String token = auth.getToken().getTokenValue();
        try {
            var workspace = workspaces.get().uri("/internal/workspaces/{id}/permissions", workspaceId)
                    .headers(headers -> headers.setBearerAuth(token)).retrieve().body(WorkspacePermission.class);
            if (workspace == null || !workspaceId.equals(workspace.workspaceId())
                    || !userId.equals(workspace.userId()) || !workspace.canRead()) return false;
            if (action != Action.READ && (workspace.archived() || workspace.role() == null
                    || !EDITORS.contains(workspace.role()))) return false;
            if (action == Action.SHARE && !Set.of("OWNER", "ADMIN").contains(workspace.role())) return false;
            if (projectId == null) return true;
            var project = projects.get().uri("/api/workspaces/{space}/projects/{project}", workspaceId, projectId)
                    .headers(headers -> headers.setBearerAuth(token)).retrieve().body(ProjectLocation.class);
            return project != null && workspaceId.equals(project.workspaceId()) && projectId.equals(project.id())
                    && (action == Action.READ || (project.status() != null && !"ARCHIVED".equals(project.status())));
        } catch (RestClientResponseException error) {
            if (Set.of(401, 403, 404).contains(error.getStatusCode().value())) return false;
            throw unavailable();
        } catch (RestClientException error) {
            throw unavailable();
        }
    }

    @Override
    public List<Member> activeMembers(UUID workspaceId) {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken auth)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        try {
            var members = workspaces.get().uri("/api/workspaces/{id}/members", workspaceId)
                    .headers(headers -> headers.setBearerAuth(auth.getToken().getTokenValue())).retrieve().body(Member[].class);
            if (members == null) throw unavailable();
            return Arrays.stream(members).filter(Objects::nonNull)
                    .filter(member -> member.userId() != null && "ACTIVE".equals(member.status())).toList();
        } catch (RestClientResponseException error) {
            if (Set.of(401, 403, 404).contains(error.getStatusCode().value())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            }
            throw unavailable();
        } catch (RestClientException error) {
            throw unavailable();
        }
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Vérification des droits indisponible");
    }

    private record WorkspacePermission(UUID workspaceId, UUID userId, String role, boolean archived, boolean canRead) {}
    private record ProjectLocation(UUID id, UUID workspaceId, String status) {}
}
