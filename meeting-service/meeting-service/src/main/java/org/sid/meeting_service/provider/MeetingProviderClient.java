package org.sid.meeting_service.provider;

public interface MeetingProviderClient {
    String getProviderName();
    MeetingCreationResult createMeeting(String accessToken);
    String getJoinUrl(String accessToken, String providerMeetingId);
    MeetingRecordingResult getRecording(String accessToken, String providerMeetingId);
}
