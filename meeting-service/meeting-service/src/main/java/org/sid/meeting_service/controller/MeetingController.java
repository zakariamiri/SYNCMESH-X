package org.sid.meeting_service.controller;

import jakarta.validation.Valid;
import org.sid.meeting_service.dto.CreateMeetingRequest;
import org.sid.meeting_service.dto.MeetingResponse;
import org.sid.meeting_service.dto.AddMeetingParticipantRequest;
import org.sid.meeting_service.dto.MeetingParticipantResponse;
import org.sid.meeting_service.services.GoogleOAuthService;
import org.sid.meeting_service.services.MeetingService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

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

        var meeting = meetings.createGoogleMeeting(GoogleOAuthService.userId(jwt), request.projectId(),
                request.title(), request.startsAt(), email, displayName);
        return MeetingResponse.from(meeting);
    }

    @GetMapping({"", "/"})
    public List<MeetingResponse> list(@AuthenticationPrincipal Jwt jwt) {
        return meetings.getMeetingsForUser(GoogleOAuthService.userId(jwt)).stream()
                .map(MeetingResponse::from)
                .toList();
    }

    @GetMapping("/{meetingId}")
    public MeetingResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable java.util.UUID meetingId) {
        return MeetingResponse.from(meetings.getMeeting(GoogleOAuthService.userId(jwt), meetingId));
    }

    @GetMapping("/{meetingId}/participants")
    public List<MeetingParticipantResponse> participants(@AuthenticationPrincipal Jwt jwt,
                                                         @PathVariable java.util.UUID meetingId) {
        return meetings.getParticipants(GoogleOAuthService.userId(jwt), meetingId).stream()
                .map(MeetingParticipantResponse::from)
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
