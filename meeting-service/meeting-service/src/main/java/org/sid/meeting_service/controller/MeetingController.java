package org.sid.meeting_service.controller;

import jakarta.validation.Valid;
import org.sid.meeting_service.dto.CreateMeetingRequest;
import org.sid.meeting_service.dto.MeetingResponse;
import org.sid.meeting_service.dto.AddMeetingParticipantRequest;
import org.sid.meeting_service.dto.MeetingParticipantResponse;
import org.sid.meeting_service.dto.RescheduleMeetingRequest;
import org.sid.meeting_service.dto.GoogleMeetingParticipantResponse;
import org.sid.meeting_service.services.GoogleOAuthService;
import org.sid.meeting_service.services.MeetingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/meetings")
public class MeetingController {
    private final MeetingService meetings;
    public MeetingController(MeetingService meetings) { this.meetings = meetings; }

    @PostMapping
    public MeetingResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateMeetingRequest request) {
        String email = jwt.getClaimAsString("email");
        if (email == null || email.isBlank() || email.length() > 254) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "Authenticated user email is required to create a meeting");
        }
        var metadata = jwt.getClaimAsMap("user_metadata");
        Object nameClaim = metadata == null ? null : metadata.getOrDefault("full_name", metadata.get("name"));
        int emailSeparator = email.indexOf('@');
        String emailName = emailSeparator > 0 ? email.substring(0, emailSeparator) : "Membre MeshX";
        String displayName = nameClaim instanceof String name && !name.isBlank()
                ? name.strip() : emailName;
        if (displayName.length() > 100) displayName = displayName.substring(0, 100);

        var meeting = meetings.createGoogleMeeting(GoogleOAuthService.userId(jwt), request.requestId(), request.workspaceId(), request.projectId(),
                request.title(), request.startsAt(), request.endsAt(), email, displayName, jwt.getTokenValue());
        return MeetingResponse.from(meeting);
    }

    @GetMapping({"", "/"})
    public List<org.sid.meeting_service.dto.MeetingListResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return meetings.getMeetingsForUser(jwt.getTokenValue());
    }

    @GetMapping("/{meetingId}")
    public MeetingResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.getMeeting(GoogleOAuthService.userId(jwt), meetingId, jwt.getTokenValue()));
    }

    @PostMapping("/{meetingId}/cancel")
    public MeetingResponse cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.cancelMeeting(GoogleOAuthService.userId(jwt), meetingId));
    }

    @PostMapping("/{meetingId}/retry-link")
    public MeetingResponse retryLink(@AuthenticationPrincipal Jwt jwt, @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.retryLink(GoogleOAuthService.userId(jwt), meetingId));
    }

    @PatchMapping("/{meetingId}/reschedule")
    public MeetingResponse reschedule(@AuthenticationPrincipal Jwt jwt, @PathVariable java.util.UUID meetingId,
                                      @Valid @RequestBody RescheduleMeetingRequest request) {
        return MeetingResponse.from(meetings.rescheduleMeeting(GoogleOAuthService.userId(jwt), meetingId, request.startsAt()));
    }

    @GetMapping("/{meetingId}/participants")
    public List<MeetingParticipantResponse> participants(@AuthenticationPrincipal Jwt jwt,
                                                         @PathVariable java.util.UUID meetingId) {
        return meetings.getParticipants(meetingId, jwt.getTokenValue()).stream()
                .map(MeetingParticipantResponse::from)
                .toList();
    }

    @PostMapping("/{meetingId}/transcript/refresh")
    public MeetingResponse refreshTranscript(@AuthenticationPrincipal Jwt jwt,
                                             @PathVariable java.util.UUID meetingId) {
        Logger logger = LoggerFactory.getLogger(MeetingController.class);

        MeetingResponse meetingResponse = MeetingResponse.from(meetings.refreshGoogleTranscript(GoogleOAuthService.userId(jwt), meetingId,
                jwt.getTokenValue()));
        logger.info("Meeting response in controller: {}", meetingResponse.toString());

        return meetingResponse;
    }

    @PostMapping("/{meetingId}/summary")
    public MeetingResponse summarizeMeeting(@AuthenticationPrincipal Jwt jwt,
                                            @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.summarizeMeetingTranscript(
                GoogleOAuthService.userId(jwt), meetingId, jwt.getTokenValue()));
    }

    @PostMapping("/{meetingId}/summary/cancel")
    public MeetingResponse cancelSummary(@AuthenticationPrincipal Jwt jwt,
                                         @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.cancelSummary(GoogleOAuthService.userId(jwt), meetingId));
    }

    @PostMapping("/{meetingId}/transcript/cancel")
    public MeetingResponse cancelTranscription(@AuthenticationPrincipal Jwt jwt,
                                               @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.cancelTranscription(GoogleOAuthService.userId(jwt), meetingId));
    }

    @DeleteMapping("/{meetingId}/transcript")
    public MeetingResponse clearTranscriptContent(@AuthenticationPrincipal Jwt jwt,
                                                  @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.clearTranscriptContent(
                GoogleOAuthService.userId(jwt), meetingId, jwt.getTokenValue()));
    }

    @PostMapping(value = "/{meetingId}/transcript/audio", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public MeetingResponse uploadTranscriptAudio(@AuthenticationPrincipal Jwt jwt,
                                                  @PathVariable java.util.UUID meetingId,
                                                  @RequestParam("audio") MultipartFile audio,
                                                  @RequestParam(value = "language", required = false) String language) throws java.io.IOException {
        return MeetingResponse.from(meetings.transcribeMeetingAudio(
                GoogleOAuthService.userId(jwt), meetingId, jwt.getTokenValue(),
                audio.getBytes(), audio.getOriginalFilename(), language));
    }

    @GetMapping("/{meetingId}/participants/live")
    public List<GoogleMeetingParticipantResponse> liveParticipants(@AuthenticationPrincipal Jwt jwt,
                                                                    @PathVariable java.util.UUID meetingId) {
        return meetings.getGoogleParticipants(meetingId, jwt.getTokenValue()).stream()
                .map(GoogleMeetingParticipantResponse::from)
                .toList();
    }

    @PostMapping("/{meetingId}/participants")
    public MeetingParticipantResponse addParticipant(@AuthenticationPrincipal Jwt jwt,
                                                      @PathVariable java.util.UUID meetingId,
                                                      @Valid @RequestBody AddMeetingParticipantRequest request) {
        return MeetingParticipantResponse.from(meetings.addParticipant(GoogleOAuthService.userId(jwt), meetingId,
                request.email(), request.displayName()));
    }

    @DeleteMapping("/{meetingId}/participants/{participantId}")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void removeParticipant(@AuthenticationPrincipal Jwt jwt,
                                   @PathVariable java.util.UUID meetingId,
                                   @PathVariable java.util.UUID participantId) {
        meetings.removeParticipant(GoogleOAuthService.userId(jwt), meetingId, participantId);
    }
}
