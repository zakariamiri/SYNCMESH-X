package org.sid.project_service.dto;
import java.time.Instant;
import java.util.UUID;
public record ProjectMemberResponse(UUID userId,String displayName,String email,String workspaceRole,boolean assigned,Instant assignedAt,boolean automaticAccess,String avatarUrl) {}
