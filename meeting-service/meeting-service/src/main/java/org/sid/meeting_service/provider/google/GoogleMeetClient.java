package org.sid.meeting_service.provider.google;

import tools.jackson.databind.JsonNode;
import org.sid.meeting_service.provider.MeetingCreationResult;
import org.sid.meeting_service.provider.MeetingProviderClient;
import org.sid.meeting_service.provider.MeetingRecordingResult;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.util.Map;

@Component
public class GoogleMeetClient implements MeetingProviderClient {
    private final RestClient http;

    public GoogleMeetClient(RestClient.Builder builder) { this.http = builder.build(); }

    @Override public String getProviderName() { return "GOOGLE_MEET"; }

    @Override
    public MeetingCreationResult createMeeting(String accessToken) {
        JsonNode created = http.post()
                .uri("https://meet.googleapis.com/v2/spaces")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .body(Map.of()).retrieve().body(JsonNode.class);
        String spaceName = text(created, "name");
        String meetingUri = text(created, "meetingUri");
        if (spaceName == null || meetingUri == null)
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet did not return a meeting space and join URL");
        return new MeetingCreationResult(spaceName, meetingUri);
    }

    @Override
    public String getJoinUrl(String accessToken, String providerMeetingId) {
        if (providerMeetingId == null || !providerMeetingId.matches("spaces/[A-Za-z0-9_-]+"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Google Meet space ID");
        JsonNode space = http.get()
                .uri("https://meet.googleapis.com/v2/" + providerMeetingId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .retrieve().body(JsonNode.class);
        return text(space, "meetingUri");
    }

    @Override
    public MeetingRecordingResult getRecording(String accessToken, String providerMeetingId) {
        throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "Google recording retrieval is not implemented yet");
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node == null ? null : node.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }
}
