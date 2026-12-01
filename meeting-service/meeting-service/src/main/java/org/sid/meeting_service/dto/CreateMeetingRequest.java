package org.sid.meeting_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import java.time.OffsetDateTime;

public record CreateMeetingRequest(
        @NotNull UUID projectId,
        @NotBlank @Size(max = 255) String title,
        @NotNull OffsetDateTime startsAt) {}
