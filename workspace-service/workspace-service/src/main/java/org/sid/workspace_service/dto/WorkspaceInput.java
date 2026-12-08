package org.sid.workspace_service.dto;

import jakarta.validation.constraints.*;

public record WorkspaceInput(
        @NotBlank(message = "Donnez un nom à votre espace.") @Size(max = 120) String name,
        @Size(max = 1000) String description,
        @NotBlank @Pattern(regexp = "forest|sage|mint|olive|emerald|sand|cream|orange|terracotta|stone|slate|blue|amber|clay") String color,
        @NotBlank @Pattern(regexp = "initials|users|layers|briefcase|globe|folder|document|calendar|board|shield") String icon,
        @PositiveOrZero Long version) {}
