package org.sid.project_service.dto;
import jakarta.validation.constraints.*;
public record CreateProjectRequest(@NotBlank @Size(max=120) String name,@Size(max=1000) String description,@Min(0) @Max(100) Integer progress) {}
