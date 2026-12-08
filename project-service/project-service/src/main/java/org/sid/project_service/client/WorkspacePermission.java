package org.sid.project_service.client;
import java.util.UUID;
import java.time.Instant;
public record WorkspacePermission(UUID workspaceId,UUID userId,String workspaceName,String role,boolean archived,boolean canRead,boolean canManageProjects,Instant joinedAt) {}
