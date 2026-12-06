package org.sid.meeting_service.dto;

import org.sid.meeting_service.entities.MeetingParticipant;

import java.util.UUID;

public record MeetingParticipantResponse(UUID id, String email, String displayName) {
    public static MeetingParticipantResponse from(MeetingParticipant participant) {
        return new MeetingParticipantResponse(participant.getId(), participant.getEmail(), participant.getDisplayName());
    }
}
