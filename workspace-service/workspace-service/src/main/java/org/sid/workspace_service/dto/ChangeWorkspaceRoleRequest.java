package org.sid.workspace_service.dto;

import jakarta.validation.constraints.NotNull;
import org.sid.workspace_service.entity.WorkspaceRole;

public record ChangeWorkspaceRoleRequest(@NotNull WorkspaceRole role) {}
