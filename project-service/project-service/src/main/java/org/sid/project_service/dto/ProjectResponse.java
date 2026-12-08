package org.sid.project_service.dto;
import java.time.Instant;
import java.util.UUID;
import org.sid.project_service.entity.ProjectStatus;
public record ProjectResponse(UUID id,UUID workspaceId,String name,String description,ProjectStatus status,UUID createdBy,String creatorName,Instant createdAt,Instant updatedAt,Long version,boolean canManage,boolean canDelete,Integer progress) {}
