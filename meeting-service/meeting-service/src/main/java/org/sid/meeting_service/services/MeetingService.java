package org.sid.meeting_service.services;

import org.sid.meeting_service.entities.Meeting;
import org.sid.meeting_service.entities.MeetingParticipant;
import org.sid.meeting_service.enums.MeetingProvider;
import org.sid.meeting_service.provider.MeetingCreationResult;
import org.sid.meeting_service.provider.MeetingProviderClient;
import org.sid.meeting_service.provider.MeetingProviderFactory;
import org.sid.meeting_service.repository.MeetingRepository;
import org.sid.meeting_service.repository.MeetingParticipantRepository;
import org.springframework.stereotype.Service;

import java.util.UUID;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class MeetingService {
    private final MeetingProviderFactory providerFactory;
    private final GoogleOAuthService googleOAuthService;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository participantRepository;

    public MeetingService(MeetingProviderFactory providerFactory, GoogleOAuthService googleOAuthService,
                          MeetingRepository meetingRepository, MeetingParticipantRepository participantRepository) {
        this.providerFactory = providerFactory;
        this.googleOAuthService = googleOAuthService;
        this.meetingRepository = meetingRepository;
        this.participantRepository = participantRepository;
    }

    public Meeting createGoogleMeeting(UUID userId, UUID projectId, String title, OffsetDateTime startsAt,
                                       String creatorEmail, String creatorName) {
        String accessToken = googleOAuthService.accessToken(userId);
        MeetingProviderClient provider = providerFactory.getProvider(MeetingProvider.GOOGLE_MEET.name());
        MeetingCreationResult result = provider.createMeeting(accessToken);
        Meeting meeting = new Meeting(UUID.randomUUID(), projectId, userId, title,
                startsAt, null, MeetingProvider.GOOGLE_MEET, result.providerMeetingId(),
                result.joinUrl(), result.joinUrl() == null ? "PENDING_LINK" : "CREATED", OffsetDateTime.now());
        meeting.addParticipant(creatorEmail.trim().toLowerCase(Locale.ROOT), creatorName.trim());
        return meetingRepository.save(meeting);
    }

    public Meeting getMeeting(UUID userId, UUID meetingId) {
        Meeting meeting = meetingRepository.findByIdAndCreatedBy(meetingId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found"));
        if (meeting.getJoinUrl() == null && meeting.getProvider() == MeetingProvider.GOOGLE_MEET) {
            String token = googleOAuthService.accessToken(userId);
            String url = providerFactory.getProvider(MeetingProvider.GOOGLE_MEET.name())
                    .getJoinUrl(token, meeting.getProviderMeetingId());
            if (url != null) {
                meeting.complete(url);
                meetingRepository.save(meeting);
            }
        }
        return meeting;
    }

    public List<Meeting> getMeetingsForUser(UUID userId) {
        return meetingRepository.findAllByCreatedByOrderByCreatedAtDesc(userId);
    }

    public List<MeetingParticipant> getParticipants(UUID userId, UUID meetingId) {
        requireOwnedMeeting(userId, meetingId);
        return participantRepository.findAllByMeetingId_IdOrderByDisplayNameAsc(meetingId);
    }

    public MeetingParticipant addParticipant(UUID userId, UUID meetingId, String email, String displayName) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        return participantRepository.findByMeetingId_IdAndEmailIgnoreCase(meetingId, normalizedEmail)
                .orElseGet(() -> participantRepository.save(new MeetingParticipant(normalizedEmail, displayName.trim(), meeting)));
    }

    public void removeParticipant(UUID userId, UUID meetingId, UUID participantId) {
        requireOwnedMeeting(userId, meetingId);
        participantRepository.findByIdAndMeetingId_Id(participantId, meetingId)
                .ifPresent(participantRepository::delete);
    }

    private Meeting requireOwnedMeeting(UUID userId, UUID meetingId) {
        return meetingRepository.findByIdAndCreatedBy(meetingId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found"));
    }
}
