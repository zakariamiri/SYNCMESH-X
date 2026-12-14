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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.sid.meeting_service.provider.MeetingParticipantResult;
import org.sid.meeting_service.provider.MeetingTranscriptResult;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
public class GoogleMeetClient implements MeetingProviderClient {
    private static final Logger LOGGER = LoggerFactory.getLogger(GoogleMeetClient.class);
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
    public Boolean isConferenceEnded(String accessToken, String providerMeetingId) {
        if (providerMeetingId == null || !providerMeetingId.matches("spaces/[A-Za-z0-9_-]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Google Meet space ID");
        }

        UriComponentsBuilder uri = UriComponentsBuilder
                .fromUriString("https://meet.googleapis.com/v2/conferenceRecords")
                .queryParam("pageSize", 100)
                .queryParam("filter", "space.name = \"" + providerMeetingId + "\"");

        JsonNode response;
        try {
            response = http.get().uri(uri.build().encode().toUri())
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .retrieve().body(JsonNode.class);
        } catch (RestClientResponseException exception) {
            throw googleApiError(exception, "conference records");
        }

        JsonNode records = response == null ? null : response.get("conferenceRecords");
        if (records == null || !records.isArray() || records.isEmpty()) return null;

        JsonNode latestRecord = records.get(0);
        String endTime = text(latestRecord, "endTime");
        return endTime != null && !endTime.isBlank();
    }

    @Override
    public MeetingTranscriptResult getTranscript(String accessToken, String providerMeetingId) {
        if (providerMeetingId == null || !providerMeetingId.matches("spaces/[A-Za-z0-9_-]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Google Meet space ID");
        }

        List<String> conferenceRecordNames = listConferenceRecords(accessToken, providerMeetingId);
        if (conferenceRecordNames.isEmpty()) return new MeetingTranscriptResult(null, "PENDING", null);

        Map<String, String> participantNames = new LinkedHashMap<>();
        try {
            for (MeetingParticipantResult participant : getParticipants(accessToken, providerMeetingId)) {
                if (participant.providerParticipantId() != null)
                    participantNames.put(participant.providerParticipantId(), participant.displayName());
            }
        } catch (RuntimeException ignored) {
            // Transcript text remains usable even if speaker-name lookup is unavailable.
        }

        List<String> transcriptLines = new ArrayList<>();
        List<String> transcriptNames = new ArrayList<>();
        for (String conferenceRecordName : conferenceRecordNames) {
            String transcriptPageToken = null;
            Set<String> transcriptSeenTokens = java.util.Collections.newSetFromMap(new java.util.LinkedHashMap<>());
            do {
                UriComponentsBuilder uri = UriComponentsBuilder
                        .fromUriString("https://meet.googleapis.com/v2/" + conferenceRecordName + "/transcripts")
                        .queryParam("pageSize", 100);
                if (transcriptPageToken != null && !transcriptPageToken.isBlank())
                    uri.queryParam("pageToken", transcriptPageToken);

                JsonNode transcriptsResponse;
                try {
                    transcriptsResponse = http.get().uri(uri.build().encode().toUri())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                            .retrieve().body(JsonNode.class);
                } catch (RestClientResponseException exception) {
                    LOGGER.warn("Google transcript-list API error for {}: HTTP {} body={}",
                            conferenceRecordName, exception.getStatusCode().value(), exception.getResponseBodyAsString());
                    throw googleApiError(exception, "transcripts");
                }

                LOGGER.info("Google transcript-list API response for {}: {}",
                        conferenceRecordName, transcriptsResponse == null ? "null" : transcriptsResponse.toString());
                JsonNode transcripts = transcriptsResponse == null ? null : transcriptsResponse.get("transcripts");
                if (transcripts != null && transcripts.isArray()) {
                    for (JsonNode transcript : transcripts) {
                        String transcriptName = text(transcript, "name");
                        if (transcriptName != null && !transcriptNames.contains(transcriptName))
                            transcriptNames.add(transcriptName);
                    }
                }
                transcriptPageToken = text(transcriptsResponse, "nextPageToken");
                if (transcriptPageToken != null && !transcriptSeenTokens.add(transcriptPageToken))
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet returned an invalid transcript pagination token");
            } while (transcriptPageToken != null && !transcriptPageToken.isBlank());
        }

        if (transcriptNames.isEmpty()) {
            LOGGER.info("Google transcript result for {}: PENDING (no transcript artifacts)", providerMeetingId);
            return new MeetingTranscriptResult(null, "PENDING", null);
        }

        for (String transcriptName : transcriptNames) {
            String entryPageToken = null;
            Set<String> entrySeenTokens = java.util.Collections.newSetFromMap(new java.util.LinkedHashMap<>());
            do {
                UriComponentsBuilder uri = UriComponentsBuilder
                        .fromUriString("https://meet.googleapis.com/v2/" + transcriptName + "/entries")
                        .queryParam("pageSize", 100);
                if (entryPageToken != null && !entryPageToken.isBlank())
                    uri.queryParam("pageToken", entryPageToken);

                JsonNode entriesResponse;
                try {
                    entriesResponse = http.get().uri(uri.build().encode().toUri())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                            .retrieve().body(JsonNode.class);
                } catch (RestClientResponseException exception) {
                    LOGGER.warn("Google transcript-entry API error for {}: HTTP {} body={}",
                            transcriptName, exception.getStatusCode().value(), exception.getResponseBodyAsString());
                    throw googleApiError(exception, "transcript entries");
                }

                LOGGER.info("Google transcript-entry API response for {}: {}",
                        transcriptName, entriesResponse == null ? "null" : entriesResponse.toString());
                JsonNode entries = entriesResponse == null ? null : entriesResponse.get("transcriptEntries");
                if (entries != null && entries.isArray()) {
                    for (JsonNode entry : entries) {
                        String spokenText = text(entry, "text");
                        if (spokenText == null || spokenText.isBlank()) continue;
                        String participantName = text(entry, "participant");
                        String speaker = participantName == null ? null : participantNames.get(participantName);
                        if (speaker == null || speaker.isBlank()) speaker = "Participant";
                        String startTime = text(entry, "startTime");
                        String prefix = startTime == null || startTime.isBlank()
                                ? speaker
                                : "[" + startTime + "] " + speaker;
                        transcriptLines.add(prefix + ": " + spokenText.trim());
                    }
                }
                entryPageToken = text(entriesResponse, "nextPageToken");
                if (entryPageToken != null && !entrySeenTokens.add(entryPageToken))
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet returned an invalid transcript entry pagination token");
            } while (entryPageToken != null && !entryPageToken.isBlank());
        }

        if (transcriptLines.isEmpty()) {
            LOGGER.info("Google transcript result for {}: PENDING (no transcript entries)", providerMeetingId);
            return new MeetingTranscriptResult(transcriptNames.get(0), "PENDING", null);
        }
        String fullTranscript = String.join("\n", transcriptLines);
        LOGGER.info("Google full transcript result for {}:\n{}", providerMeetingId, fullTranscript);
        return new MeetingTranscriptResult(transcriptNames.get(0), "READY", fullTranscript);
    }

    private List<String> listConferenceRecords(String accessToken, String providerMeetingId) {
        List<String> conferenceRecordNames = new ArrayList<>();
        String pageToken = null;
        Set<String> seenTokens = java.util.Collections.newSetFromMap(new java.util.LinkedHashMap<>());
        do {
            UriComponentsBuilder uri = UriComponentsBuilder
                    .fromUriString("https://meet.googleapis.com/v2/conferenceRecords")
                    .queryParam("pageSize", 100)
                    .queryParam("filter", "space.name = \"" + providerMeetingId + "\"");
            if (pageToken != null && !pageToken.isBlank()) uri.queryParam("pageToken", pageToken);

            JsonNode response;
            try {
                response = http.get().uri(uri.build().encode().toUri())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .retrieve().body(JsonNode.class);
            } catch (RestClientResponseException exception) {
                LOGGER.warn("Google conference-record API error for {}: HTTP {} body={}",
                        providerMeetingId, exception.getStatusCode().value(), exception.getResponseBodyAsString());
                throw googleApiError(exception, "conference records");
            }
            LOGGER.info("Google conference-record API response for {}: {}",
                    providerMeetingId, response == null ? "null" : response.toString());
            JsonNode records = response == null ? null : response.get("conferenceRecords");
            if (records != null && records.isArray()) {
                for (JsonNode record : records) {
                    String name = text(record, "name");
                    if (name != null && !conferenceRecordNames.contains(name)) conferenceRecordNames.add(name);
                }
            }
            pageToken = text(response, "nextPageToken");
            if (pageToken != null && !seenTokens.add(pageToken))
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet returned an invalid conference record pagination token");
        } while (pageToken != null && !pageToken.isBlank());
        return conferenceRecordNames;
    }

    @Override
    public List<MeetingParticipantResult> getParticipants(String accessToken, String providerMeetingId) {
        if (providerMeetingId == null || !providerMeetingId.matches("spaces/[A-Za-z0-9_-]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Google Meet space ID");
        }

        List<String> conferenceRecordNames = new ArrayList<>();
        String pageToken = null;
        Set<String> seenTokens = java.util.Collections.newSetFromMap(new java.util.LinkedHashMap<>());
        do {
            UriComponentsBuilder uri = UriComponentsBuilder.fromUriString("https://meet.googleapis.com/v2/conferenceRecords")
                    .queryParam("pageSize", 100)
                    .queryParam("filter", "space.name = \"" + providerMeetingId + "\"");
            if (pageToken != null && !pageToken.isBlank()) uri.queryParam("pageToken", pageToken);

            JsonNode response;
            try {
                response = http.get().uri(uri.build().encode().toUri())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .retrieve().body(JsonNode.class);
            } catch (RestClientResponseException exception) {
                throw googleApiError(exception, "conference records");
            }

            if (response != null) {
                JsonNode records = response.get("conferenceRecords");
                if (records != null && records.isArray()) {
                    for (JsonNode record : records) {
                        String name = text(record, "name");
                        if (name != null && !conferenceRecordNames.contains(name)) conferenceRecordNames.add(name);
                    }
                }
                pageToken = text(response, "nextPageToken");
            } else {
                pageToken = null;
            }
            if (pageToken != null && !seenTokens.add(pageToken)) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet returned an invalid conference record pagination token");
            }
        } while (pageToken != null && !pageToken.isBlank());

        Map<String, MeetingParticipantResult> participantsByIdentity = new LinkedHashMap<>();
        for (String recordName : conferenceRecordNames) {
            pageToken = null;
            seenTokens.clear();
            do {
                UriComponentsBuilder uri = UriComponentsBuilder
                                        .fromUriString("https://meet.googleapis.com/v2/" + recordName + "/participants")
                        .queryParam("pageSize", 250);
                if (pageToken != null && !pageToken.isBlank()) uri.queryParam("pageToken", pageToken);

                JsonNode response;
                try {
                    response = http.get().uri(uri.build().encode().toUri())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                            .retrieve().body(JsonNode.class);
                } catch (RestClientResponseException exception) {
                    throw googleApiError(exception, "participants");
                }

                if (response != null) {
                    JsonNode participants = response.get("participants");
                    if (participants != null && participants.isArray()) {
                        for (JsonNode participant : participants) {
                            MeetingParticipantResult result = participantResult(participant);
                            if (result == null) continue;
                            String identity = result.providerUserId();
                            if (identity == null || identity.isBlank()) {
                                identity = result.providerParticipantId();
                            }
                            if (identity == null || identity.isBlank()) {
                                identity = (result.participantType() + ":" + result.displayName()).toLowerCase();
                            }
                            participantsByIdentity.putIfAbsent(identity, result);
                        }
                    }
                    pageToken = text(response, "nextPageToken");
                } else {
                    pageToken = null;
                }
                if (pageToken != null && !seenTokens.add(pageToken)) {
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Meet returned an invalid participant pagination token");
                }
            } while (pageToken != null && !pageToken.isBlank());
        }

        return new ArrayList<>(participantsByIdentity.values());
    }

    private static MeetingParticipantResult participantResult(JsonNode participant) {
        String participantName = text(participant, "name");
        String earliestStartTime = text(participant, "earliestStartTime");
        String latestEndTime = text(participant, "latestEndTime");

        JsonNode signedIn = participant.get("signedinUser");
        if (signedIn != null && !signedIn.isNull()) {
            return new MeetingParticipantResult(participantName, "SIGNED_IN", text(signedIn, "user"), null,
                    text(signedIn, "displayName"), earliestStartTime, latestEndTime);
        }
        JsonNode anonymous = participant.get("anonymousUser");
        if (anonymous != null && !anonymous.isNull()) {
            return new MeetingParticipantResult(participantName, "ANONYMOUS", null, null,
                    text(anonymous, "displayName"), earliestStartTime, latestEndTime);
        }
        JsonNode phone = participant.get("phoneUser");
        if (phone != null && !phone.isNull()) {
            return new MeetingParticipantResult(participantName, "PHONE", null, null,
                    text(phone, "displayName"), earliestStartTime, latestEndTime);
        }
        return null;
    }

    private static ResponseStatusException googleApiError(RestClientResponseException exception, String resource) {
        int status = exception.getStatusCode().value();
        if (status == 401) {
            return new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Google authorization expired while retrieving " + resource);
        }
        if (status == 403) {
            return new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Google did not grant access to the meeting " + resource);
        }
        if (status == 404) {
            return new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Google meeting " + resource + " were not found");
        }
        if (status == 429) {
            return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Google Meet rate limit reached while retrieving " + resource);
        }
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "Google Meet could not retrieve " + resource);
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
