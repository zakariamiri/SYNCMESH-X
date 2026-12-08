package org.sid.project_service.dto;
import jakarta.validation.constraints.*;
public record ProjectVersionRequest(@NotNull @PositiveOrZero Long version) {}
