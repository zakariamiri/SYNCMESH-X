package org.sid.project_service.dto;
import jakarta.validation.constraints.*;
import java.util.UUID;
public record AssignProjectMemberRequest(@NotNull UUID userId,@NotNull @PositiveOrZero Long version) {}
