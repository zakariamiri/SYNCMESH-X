package org.sid.meeting_service.dto;

import org.sid.meeting_service.provider.MeetingParticipantResult;

public record GoogleMeetingParticipantResponse(
        String providerParticipantId,
        String participantType,
        String providerUserId,
        String email,
        String displayName,
        String earliestStartTime,
        String latestEndTime) {

    public static GoogleMeetingParticipantResponse from(MeetingParticipantResult participant) {
        return new GoogleMeetingParticipantResponse(
                participant.providerParticipantId(),
                participant.participantType(),
                participant.providerUserId(),
                participant.email(),
                participant.displayName(),
                participant.earliestStartTime(),
                participant.latestEndTime());
    }
}
