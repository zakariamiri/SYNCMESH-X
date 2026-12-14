package org.sid.meeting_service.provider;

public record MeetingParticipantResult(
        String providerParticipantId,
        String participantType,
        String providerUserId,
        String email,
        String displayName,
        String earliestStartTime,
        String latestEndTime) {
}
