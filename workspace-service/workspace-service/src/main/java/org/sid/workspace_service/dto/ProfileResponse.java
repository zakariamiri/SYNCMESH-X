package org.sid.workspace_service.dto;

import java.time.Instant;
import java.util.UUID;

public record ProfileResponse(UUID id, String email, String displayName, Instant createdAt, Instant updatedAt,String avatarUrl) {}
