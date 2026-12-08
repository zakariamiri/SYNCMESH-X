package org.sid.workspace_service.dto;

import java.time.Instant;
import java.util.UUID;
import org.sid.workspace_service.entity.WorkspaceRole;

public record WorkspaceInvitationResponse(UUID id, UUID workspaceId, String workspaceName, String email,
        WorkspaceRole role, String status, Instant createdAt, Instant expiresAt) {}
