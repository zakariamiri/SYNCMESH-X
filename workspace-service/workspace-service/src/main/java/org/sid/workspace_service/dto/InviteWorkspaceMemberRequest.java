package org.sid.workspace_service.dto;

import jakarta.validation.constraints.*;
import org.sid.workspace_service.entity.WorkspaceRole;

public record InviteWorkspaceMemberRequest(@NotBlank @Email @Size(max = 254) String email, @NotNull WorkspaceRole role) {}
