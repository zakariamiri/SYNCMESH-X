package org.sid.project_service.dto;
import jakarta.validation.constraints.*;
public record UpdateProjectRequest(@Size(max=120) @Pattern(regexp="(?s).*\\S.*") String name,@Size(max=1000) String description,@NotNull @PositiveOrZero Long version,@Min(0) @Max(100) Integer progress,Boolean clearProgress) {}
