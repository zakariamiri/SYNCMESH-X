package org.sid.meeting_service.dto;

import org.sid.meeting_service.entities.Meeting;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.Map;

public record MeetingResponse(UUID id, UUID projectId, UUID createdBy, String title, String provider,
                              String providerMeetingId, String joinUrl, String status, String linkStatus,
                              OffsetDateTime startsAt, OffsetDateTime endsAt, OffsetDateTime createdAt,
                              String transcriptStatus, String transcriptText, OffsetDateTime transcriptUpdatedAt,
                              String summaryStatus, Map<String, Object> summary) {
    public static MeetingResponse from(Meeting meeting) {
        return new MeetingResponse(meeting.getId(), meeting.getProjectId(), meeting.getCreatedBy(), meeting.getTitle(),
                meeting.getProvider().name(), meeting.getProviderMeetingId(), meeting.getJoinUrl(), meeting.getStatus(), meeting.getLinkStatus(),
                meeting.getStartsAt(), meeting.getEndsAt(), meeting.getCreatedAt(),
                meeting.getTranscriptStatus(), meeting.getTranscriptText(), meeting.getTranscriptUpdatedAt(),
                meeting.getSummaryStatus(), meeting.getSummary());
    }

    @Override
    public String toString() {
        return "MeetingResponse{" +
                "transcriptStatus='" + transcriptStatus + '\'' +
                ", transcriptText='" + transcriptText + '\'' +
                ", transcriptUpdatedAt=" + transcriptUpdatedAt +
                '}';
    }
}
