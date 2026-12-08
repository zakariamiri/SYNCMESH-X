package org.sid.workspace_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DeleteWorkspaceRequest(@NotBlank @Size(max = 120) String confirmationName) {}
