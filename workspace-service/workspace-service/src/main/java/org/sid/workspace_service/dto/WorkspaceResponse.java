package org.sid.workspace_service.dto;

import java.time.Instant;
import java.util.UUID;
import org.sid.workspace_service.entity.WorkspaceRole;

public record WorkspaceResponse(UUID id, String name, String description, String color, String icon,
        boolean archived, UUID ownerId, String ownerName, long memberCount, WorkspaceRole role,
        Instant createdAt, Instant updatedAt, Long version) {}
