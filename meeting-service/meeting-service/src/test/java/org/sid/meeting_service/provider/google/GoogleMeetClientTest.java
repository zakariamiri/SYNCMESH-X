package org.sid.meeting_service.provider.google;

import org.junit.jupiter.api.Test;
import org.sid.meeting_service.provider.MeetingParticipantResult;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GoogleMeetClientTest {

    @Test
    void rejectsInvalidSpaceId() {
        GoogleMeetClient client = new GoogleMeetClient(RestClient.builder());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> client.getParticipants("token", "invalid"));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatusCode());
    }

    @Test
    void returnsEmptyListWhenNoConferenceRecordExists() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        GoogleMeetClient client = new GoogleMeetClient(builder);

        server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://meet.googleapis.com/v2/conferenceRecords")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"conferenceRecords\":[]}", org.springframework.http.MediaType.APPLICATION_JSON));

        List<MeetingParticipantResult> participants = client.getParticipants("token", "spaces/abc_123");

        assertEquals(List.of(), participants);
        server.verify();
    }
}
