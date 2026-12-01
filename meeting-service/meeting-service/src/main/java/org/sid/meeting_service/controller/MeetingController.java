package org.sid.meeting_service.controller;

import jakarta.validation.Valid;
import org.sid.meeting_service.dto.CreateMeetingRequest;
import org.sid.meeting_service.dto.MeetingResponse;
import org.sid.meeting_service.services.GoogleOAuthService;
import org.sid.meeting_service.services.MeetingService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.List;

@RestController
@RequestMapping("/api/meetings")
public class MeetingController {
    private final MeetingService meetings;
    public MeetingController(MeetingService meetings) { this.meetings = meetings; }

    @PostMapping
    public MeetingResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateMeetingRequest request) {
        var meeting = meetings.createGoogleMeeting(GoogleOAuthService.userId(jwt), request.projectId(),
                request.title(), request.startsAt());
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
}
