package org.sid.meeting_service.provider;

public interface MeetingProviderClient {
    String getProviderName();
    MeetingCreationResult createMeeting(String accessToken);
    String getJoinUrl(String accessToken, String providerMeetingId);
    MeetingRecordingResult getRecording(String accessToken, String providerMeetingId);
    default Boolean isConferenceEnded(String accessToken, String providerMeetingId) {
        return null;
    }
    default MeetingTranscriptResult getTranscript(String accessToken, String providerMeetingId) {
        throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_IMPLEMENTED,
                "Transcript retrieval is not implemented for this meeting provider");
    }
    default java.util.List<MeetingParticipantResult> getParticipants(String accessToken, String providerMeetingId) {
        throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_IMPLEMENTED,
                "Participant retrieval is not implemented for this meeting provider");
    }
    default void cancelMeeting(String accessToken, String providerMeetingId) {}
    default void rescheduleMeeting(String accessToken, String providerMeetingId, java.time.OffsetDateTime startsAt, int durationMinutes) {}
}
