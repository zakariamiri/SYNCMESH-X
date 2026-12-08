package org.sid.workspace_service.dto;
import java.util.UUID;
import java.time.Instant;
import org.sid.workspace_service.entity.WorkspaceRole;
public record WorkspaceProjectPermission(UUID workspaceId, UUID userId, String workspaceName, WorkspaceRole role,
        boolean archived, boolean canRead, boolean canManageProjects, Instant joinedAt) {}
