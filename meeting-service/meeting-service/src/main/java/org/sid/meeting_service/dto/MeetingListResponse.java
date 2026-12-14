package org.sid.meeting_service.dto;

import org.sid.meeting_service.entities.Meeting;
import org.sid.meeting_service.enums.MeetingProvider;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Lightweight meeting data for the meetings list; transcript and summary content belongs to details. */
public record MeetingListResponse(UUID id, UUID projectId, UUID createdBy, String title, MeetingProvider provider,
                                  String providerMeetingId, String joinUrl, String status, String linkStatus,
                                  OffsetDateTime startsAt, OffsetDateTime endsAt, OffsetDateTime createdAt) {
    public static MeetingListResponse from(Meeting meeting) {
        return new MeetingListResponse(meeting.getId(), meeting.getProjectId(), meeting.getCreatedBy(),
                meeting.getTitle(), meeting.getProvider(), meeting.getProviderMeetingId(), meeting.getJoinUrl(),
                meeting.getStatus(), meeting.getLinkStatus(), meeting.getStartsAt(), meeting.getEndsAt(), meeting.getCreatedAt());
    }
}
