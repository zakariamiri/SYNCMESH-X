package org.sid.workspace_service.dto;

import java.time.Instant;
import java.util.UUID;
import org.sid.workspace_service.entity.WorkspaceRole;

public record WorkspaceMemberResponse(UUID userId, String displayName, String email,
        WorkspaceRole role, String status, Instant joinedAt,String avatarUrl) {}
