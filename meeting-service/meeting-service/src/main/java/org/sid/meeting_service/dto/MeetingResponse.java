package org.sid.meeting_service.dto;

import org.sid.meeting_service.entities.Meeting;
import java.time.OffsetDateTime;
import java.util.UUID;

public record MeetingResponse(UUID id, UUID projectId, String title, String provider,
                              String providerMeetingId, String joinUrl, String status,
                              OffsetDateTime startsAt, OffsetDateTime endsAt, OffsetDateTime createdAt) {
    public static MeetingResponse from(Meeting meeting) {
        return new MeetingResponse(meeting.getId(), meeting.getProjectId(), meeting.getTitle(),
                meeting.getProvider().name(), meeting.getProviderMeetingId(), meeting.getJoinUrl(), meeting.getStatus(),
                meeting.getStartsAt(), meeting.getEndsAt(), meeting.getCreatedAt());
    }
}
