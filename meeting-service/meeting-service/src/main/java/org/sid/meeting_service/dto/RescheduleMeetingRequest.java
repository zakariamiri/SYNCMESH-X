package org.sid.meeting_service.dto;

import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record RescheduleMeetingRequest(@NotNull OffsetDateTime startsAt) {}
