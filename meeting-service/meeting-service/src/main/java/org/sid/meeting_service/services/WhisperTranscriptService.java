package org.sid.meeting_service.services;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.sid.meeting_service.provider.google.GoogleMeetClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;
import org.springframework.http.HttpStatus;

@Service
public class WhisperTranscriptService {
    private final RestClient http;
    private final String baseUrl;

    public WhisperTranscriptService(RestClient.Builder builder,
                                    @Value("${meeting.whisper.url:http://localhost:8091}") String baseUrl) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(java.time.Duration.ofSeconds(5));
        requestFactory.setReadTimeout(java.time.Duration.ofMinutes(15));
        this.http = builder.requestFactory(requestFactory).build();
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    public WhisperTranscriptResult transcribe(byte[] audio, String filename, String language, java.util.UUID jobId) {
        if (audio == null || audio.length == 0)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Audio file is empty");

        ByteArrayResource audioResource = new ByteArrayResource(audio) {
            @Override public String getFilename() { return filename == null || filename.isBlank() ? "meeting-audio.wav" : filename; }
        };
        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("file", audioResource);
        if (language != null && !language.isBlank()) parts.add("language", language.trim());
        parts.add("job_id", jobId.toString());
        parts.add("output_language", "auto");

        try {
            WhisperResponse response = http.post()
                    .uri(baseUrl + "/v1/transcribe")
                    .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(parts)
                    .retrieve()
                    .body(WhisperResponse.class);
            if (response == null)
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Whisper returned no transcript response");
            if ("ERROR".equalsIgnoreCase(response.status()))
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        response.detail() == null ? "Whisper transcription failed" : response.detail());
            String status = "READY".equalsIgnoreCase(response.status()) ? "READY"
                    : "CANCELLED".equalsIgnoreCase(response.status()) ? "CANCELLED" : "PENDING";
            return new WhisperTranscriptResult(status, response.transcript());
        } catch (RestClientResponseException exception) {
            String responseBody = exception.getResponseBodyAsString();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Whisper transcript service could not process the audio (HTTP "
                            + exception.getStatusCode().value() + "): "
                            + (responseBody == null || responseBody.isBlank()
                            ? "No response body" : responseBody));
        } catch (org.springframework.web.client.ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Whisper transcript service is unreachable at " + baseUrl);
        }
    }

    public WhisperSummaryResult summarize(String transcript, String outputLanguage, java.util.UUID jobId) {
        Map<String, Object> body = Map.of(
                "transcript", transcript,
                "output_language", outputLanguage == null || outputLanguage.isBlank() ? "auto" : outputLanguage);
        try {
            WhisperSummaryResponse response = http.post()
                    .uri(baseUrl + "/v1/summarize?job_id=" + jobId)
                    .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(WhisperSummaryResponse.class);

            if (response == null)
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Whisper returned no summary response");
            return new WhisperSummaryResult("READY".equalsIgnoreCase(response.status()) ? "READY"
                    : "CANCELLED".equalsIgnoreCase(response.status()) ? "CANCELLED" : "PENDING",
                    response.summary());
        } catch (RestClientResponseException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Whisper summary service could not process the transcript (HTTP "
                            + exception.getStatusCode().value() + "): "
                            + exception.getResponseBodyAsString());
        } catch (org.springframework.web.client.ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Whisper summary service is unreachable at " + baseUrl);
        }
    }

    public void cancel(java.util.UUID jobId) {
        try {
            http.post().uri(baseUrl + "/v1/cancel/" + jobId).retrieve().toBodilessEntity();
        } catch (RuntimeException exception) {
            LoggerFactory.getLogger(WhisperTranscriptService.class)
                    .warn("Could not signal cancellation for Whisper job {}", jobId);
        }
    }

    public record WhisperTranscriptResult(String status, String text) {}
    public record WhisperSummaryResult(String status, java.util.Map<String, Object> summary) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record WhisperSummaryResponse(
            String status,
            @JsonProperty("summary") java.util.Map<String, Object> summary) {}

    private record WhisperResponse(
            String status,
            @JsonProperty("transcript") String transcript,
            @JsonProperty("detail") String detail,
            @JsonProperty("language") String language) {}
}
