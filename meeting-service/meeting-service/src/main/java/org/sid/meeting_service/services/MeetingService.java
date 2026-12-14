package org.sid.meeting_service.services;

import org.sid.meeting_service.entities.Meeting;
import org.sid.meeting_service.entities.MeetingParticipant;
import org.sid.meeting_service.enums.MeetingProvider;
import org.sid.meeting_service.provider.MeetingCreationResult;
import org.sid.meeting_service.provider.MeetingProviderClient;
import org.sid.meeting_service.provider.MeetingProviderFactory;
import org.sid.meeting_service.repository.MeetingRepository;
import org.sid.meeting_service.repository.MeetingParticipantRepository;
import org.sid.meeting_service.repository.MeetingTranscriptRepository;
import org.sid.meeting_service.entities.MeetingTranscript;
import org.sid.meeting_service.dto.MeetingListResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.dao.DataIntegrityViolationException;
import feign.FeignException;

@Service
public class MeetingService {
    private final MeetingProviderFactory providerFactory;
    private final GoogleOAuthService googleOAuthService;
    private final MeetingRepository meetingRepository;
    private final MeetingParticipantRepository participantRepository;
    private final MeetingTranscriptRepository transcriptRepository;
    private final WhisperTranscriptService whisperTranscriptService;
    private final ProjectFeignClient projectFeignClient;
    private final ConcurrentMap<UUID, UUID> activeTranscriptionJobs = new ConcurrentHashMap<>();
    private final ConcurrentMap<UUID, UUID> activeSummaryJobs = new ConcurrentHashMap<>();
    private final Set<UUID> cancelledJobs = ConcurrentHashMap.newKeySet();

    public MeetingService(MeetingProviderFactory providerFactory, GoogleOAuthService googleOAuthService,
                          MeetingRepository meetingRepository, MeetingParticipantRepository participantRepository,
                          MeetingTranscriptRepository transcriptRepository, WhisperTranscriptService whisperTranscriptService,
                          ProjectFeignClient projectFeignClient) {
        this.providerFactory = providerFactory;
        this.googleOAuthService = googleOAuthService;
        this.meetingRepository = meetingRepository;
        this.participantRepository = participantRepository;
        this.transcriptRepository = transcriptRepository;
        this.whisperTranscriptService = whisperTranscriptService;
        this.projectFeignClient = projectFeignClient;
    }

    public Meeting createGoogleMeeting(UUID userId, UUID requestId, UUID workspaceId, UUID projectId, String title,
                                       OffsetDateTime startsAt, OffsetDateTime endsAt,
                                       String creatorEmail, String creatorName, String jwtToken) {
        var existing = meetingRepository.findByCreatedByAndCreationRequestId(userId, requestId);
        if (existing.isPresent()) {
            if (!hasProjectAccess(existing.get().getProjectId(), jwtToken))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found");
            return existing.get();
        }
        if (startsAt == null || !startsAt.isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Meeting start must be in the future");
        }
        if (endsAt == null || !endsAt.isAfter(startsAt)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Meeting end must be after its start");
        }
        var team = projectFeignClient.getMembers(workspaceId, projectId, "Bearer " + jwtToken);
        var members = team.people().stream()
                .filter(person -> person.assigned() || person.automaticAccess())
                .filter(person -> person.email() != null && !person.email().isBlank())
                .filter(person -> !person.email().trim().equalsIgnoreCase(creatorEmail.trim()))
                .collect(java.util.stream.Collectors.toMap(
                        person -> person.email().trim().toLowerCase(Locale.ROOT),
                        person -> person.displayName() == null || person.displayName().isBlank()
                                ? "Membre MeshX" : person.displayName().trim(),
                        (first, second) -> first,
                        java.util.LinkedHashMap::new))
                .entrySet();
        String googleAccessToken = googleOAuthService.accessToken(userId);
        MeetingProviderClient provider = providerFactory.getProvider(MeetingProvider.GOOGLE_MEET.name());
        Meeting meeting = new Meeting(UUID.randomUUID(), requestId, projectId, userId, title,
                startsAt, endsAt, MeetingProvider.GOOGLE_MEET, null, null, "SCHEDULED", "PROVISIONING", OffsetDateTime.now());
        var logger = LoggerFactory.getLogger(MeetingService.class);
        logger.info("Adding {} members to meeting {} for project {}", members.size(), meeting.getId(), projectId);

        java.util.LinkedHashMap<String, String> uniqueParticipants = new java.util.LinkedHashMap<>();
        members.forEach(member -> uniqueParticipants.putIfAbsent(member.getKey(), member.getValue()));
        uniqueParticipants.putIfAbsent(creatorEmail.trim().toLowerCase(Locale.ROOT),
                creatorName == null || creatorName.isBlank() ? "Membre MeshX" : creatorName.trim());
        try {
            meetingRepository.saveAndFlush(meeting);
        } catch (DataIntegrityViolationException duplicateRequest) {
            return meetingRepository.findByCreatedByAndCreationRequestId(userId, requestId).orElseThrow(() -> duplicateRequest);
        }

        for (var participant : uniqueParticipants.entrySet()) {
            try {
                participantRepository.findByMeetingId_IdAndEmailIgnoreCase(meeting.getId(), participant.getKey())
                        .orElseGet(() -> participantRepository.saveAndFlush(
                                new MeetingParticipant(participant.getKey(), participant.getValue(), meeting)));
            } catch (DataIntegrityViolationException duplicateParticipant) {
                participantRepository.findByMeetingId_IdAndEmailIgnoreCase(meeting.getId(), participant.getKey())
                        .orElseThrow(() -> duplicateParticipant);
            }
        }

        try {
            MeetingCreationResult result = provider.createMeeting(googleAccessToken);
            meeting.completeProvisioning(result.providerMeetingId(), result.joinUrl());
            return meetingRepository.save(meeting);
        } catch (RuntimeException providerOrPersistenceFailure) {
            meeting.failProvisioning();
            meetingRepository.save(meeting);
            throw providerOrPersistenceFailure;
        }
    }

    public Meeting getMeeting(UUID userId, UUID meetingId, String jwtToken) {
        Meeting meeting = requireProjectMember(meetingId, jwtToken);
        refreshStatus(meeting);
        return meeting;
    }

    public Meeting cancelMeeting(UUID userId, UUID meetingId) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        refreshStatus(meeting);
        try { meeting.cancel(); }
        catch (IllegalStateException exception) { throw new ResponseStatusException(HttpStatus.CONFLICT, exception.getMessage()); }
        return meetingRepository.save(meeting);
    }

    public Meeting rescheduleMeeting(UUID userId, UUID meetingId, OffsetDateTime startsAt) {
        if (startsAt == null || !startsAt.isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New meeting time must be in the future");
        }
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        refreshStatus(meeting);
        try {
            meeting.reschedule(startsAt);
        } catch (IllegalStateException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, exception.getMessage());
        }
        return meetingRepository.save(meeting);
    }

    public Meeting retryLink(UUID userId, UUID meetingId) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        refreshStatus(meeting);
        if ("CANCELLED".equals(meeting.getStatus()) || "COMPLETED".equals(meeting.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This meeting can no longer be provisioned");
        if (!"FAILED".equals(meeting.getLinkStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only meetings with a failed Meet link can be retried");
        }
        if (meetingRepository.claimLinkRetry(meetingId, OffsetDateTime.now()) != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The Meet link is already being retried");
        }
        meeting = meetingRepository.findById(meetingId).orElseThrow();
        try {
            String token = googleOAuthService.accessToken(userId);
            if (meeting.getProviderMeetingId() != null) {
                String joinUrl = providerFactory.getProvider(meeting.getProvider().name())
                        .getJoinUrl(token, meeting.getProviderMeetingId());
                if (joinUrl == null) throw new IllegalStateException("Google Meet link is still unavailable");
                meeting.complete(joinUrl);
            } else {
                var result = providerFactory.getProvider(meeting.getProvider().name()).createMeeting(token);
                meeting.completeProvisioning(result.providerMeetingId(), result.joinUrl());
            }
            return meetingRepository.save(meeting);
        } catch (RuntimeException exception) {
            meeting.failProvisioning();
            meetingRepository.save(meeting);
            throw exception;
        }
    }

    public List<MeetingListResponse> getMeetingsForUser(String jwtToken) {
        meetingRepository.refreshLifecycleStatuses();
        meetingRepository.failStaleMeetingLinks();
        var accessByProject = new java.util.HashMap<UUID, Boolean>();
        return meetingRepository.findAllListItemsByCreatedAtDesc().stream()
                .filter(meeting -> accessByProject.computeIfAbsent(meeting.projectId(),
                        projectId -> hasProjectAccess(projectId, jwtToken)))
                .toList();
    }

    public List<MeetingParticipant> getParticipants(UUID meetingId, String jwtToken) {
        requireProjectMember(meetingId, jwtToken);
        return participantRepository.findAllByMeetingId_IdOrderByDisplayNameAsc(meetingId);
    }

    public Meeting summarizeMeetingTranscript(UUID userId, UUID meetingId, String jwtToken) {
        Meeting meeting = requireProjectMember(meetingId, jwtToken);
        refreshStatus(meeting);
        if (!"COMPLETED".equals(meeting.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A meeting must be completed before summarizing it");
        if (meeting.getTranscriptStatus() == null || !"READY".equals(meeting.getTranscriptStatus())
                || meeting.getTranscriptText() == null || meeting.getTranscriptText().isBlank())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Transcribe the meeting first");
        if ("READY".equals(meeting.getSummaryStatus()) && hasStructuredSummary(meeting.getSummary())) return meeting;
        UUID jobId = UUID.randomUUID();
        registerProcessingJob(activeSummaryJobs, meetingId, jobId, "A summary is already being generated");

        MeetingTranscript storedTranscript = transcriptRepository.findByMeeting_Id(meetingId)
                .orElseGet(() -> transcriptRepository.save(new MeetingTranscript(meeting)));
        meeting.setSummaryResult("PROCESSING", null);
        storedTranscript.updateSummary("PROCESSING", null);
        meetingRepository.save(meeting);
        transcriptRepository.save(storedTranscript);

        try {
            var result = whisperTranscriptService.summarize(meeting.getTranscriptText(), "auto", jobId);
            if (cancelledJobs.contains(jobId)) return meetingRepository.findById(meetingId).orElseThrow();
            Map<String, Object> summary = result.summary();
            if ("CANCELLED".equals(result.status())) {
                meeting.setSummaryResult("CANCELLED", null);
                storedTranscript.updateSummary("CANCELLED", null);
                meetingRepository.save(meeting);
                transcriptRepository.save(storedTranscript);
                return meeting;
            }
            if ("READY".equals(result.status()) && !hasStructuredSummary(summary))
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Whisper returned a summary without the expected JSON fields");
            meeting.setSummaryResult(result.status(), summary);
            storedTranscript.updateSummary(result.status(), summary);
            meetingRepository.save(meeting);
            transcriptRepository.save(storedTranscript);
            return meeting;
        } catch (RuntimeException exception) {
            if (cancelledJobs.contains(jobId)) return meetingRepository.findById(meetingId).orElseThrow();
            meeting.setSummaryResult("ERROR", null);
            storedTranscript.updateSummary("ERROR", null);
            meetingRepository.save(meeting);
            transcriptRepository.save(storedTranscript);
            throw exception;
        } finally {
            activeSummaryJobs.remove(meetingId, jobId);
            cancelledJobs.remove(jobId);
        }
    }

    public Meeting cancelSummary(UUID userId, UUID meetingId) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        UUID jobId = activeSummaryJobs.get(meetingId);
        if (jobId != null) cancelledJobs.add(jobId);
        meeting.setSummaryResult("CANCELLED", null);
        meetingRepository.save(meeting);
        transcriptRepository.findByMeeting_Id(meetingId).ifPresent(transcript -> {
            transcript.updateSummary("CANCELLED", null);
            transcriptRepository.save(transcript);
        });
        if (jobId != null) whisperTranscriptService.cancel(jobId);
        return meeting;
    }

    private boolean hasStructuredSummary(Map<String, Object> summary) {
        return summary != null && summary.get("title") instanceof String
                && summary.get("overview") instanceof String;
    }

    public Meeting refreshGoogleTranscript(UUID userId, UUID meetingId, String jwtToken) {
        Meeting meeting = requireProjectMember(meetingId, jwtToken);
        refreshStatus(meeting);
        if (meeting.getProvider() != MeetingProvider.GOOGLE_MEET)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Transcripts are only supported for Google Meet meetings");
        if (meeting.getProviderMeetingId() == null || meeting.getProviderMeetingId().isBlank())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The Google Meet space is not available yet");
        refreshGoogleTranscript(meeting);
        return meetingRepository.save(meeting);
    }

    public Meeting transcribeMeetingAudio(UUID userId, UUID meetingId, String jwtToken,
                                          byte[] audio, String filename, String language) {
        Meeting meeting = requireProjectMember(meetingId, jwtToken);
        refreshStatus(meeting);
        if (!"COMPLETED".equals(meeting.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Audio can only be transcribed after the meeting ends");
        UUID jobId = UUID.randomUUID();
        registerProcessingJob(activeTranscriptionJobs, meetingId, jobId, "A transcription is already running");

        try {
        MeetingTranscript storedTranscript = transcriptRepository.findByMeeting_Id(meetingId)
                .orElseGet(() -> transcriptRepository.save(new MeetingTranscript(meeting)));
        String providerId = "whisper:" + (filename == null || filename.isBlank() ? "meeting-audio" : filename.trim());
        meeting.setTranscriptResult(providerId, "PROCESSING", null);
        meeting.setSummaryResult("NOT_REQUESTED", null);
        storedTranscript.update(providerId, "PROCESSING", null);
        storedTranscript.updateSummary("NOT_REQUESTED", null);
        meetingRepository.save(meeting);
        transcriptRepository.save(storedTranscript);

        WhisperTranscriptService.WhisperTranscriptResult result;
        try {
            result = whisperTranscriptService.transcribe(audio, filename, language, jobId);
            if (cancelledJobs.contains(jobId)) return meetingRepository.findById(meetingId).orElseThrow();
            if ("CANCELLED".equals(result.status())) {
                meeting.setTranscriptResult(providerId, "CANCELLED", null);
                storedTranscript.update(providerId, "CANCELLED", null);
                meetingRepository.save(meeting);
                transcriptRepository.save(storedTranscript);
                return meeting;
            }
        } catch (RuntimeException exception) {
            if (cancelledJobs.contains(jobId)) return meetingRepository.findById(meetingId).orElseThrow();
            meeting.setTranscriptResult(providerId, "ERROR", null);
            storedTranscript.update(providerId, "ERROR", null);
            meetingRepository.save(meeting);
            transcriptRepository.save(storedTranscript);
            throw exception;
        }
        storedTranscript = transcriptRepository.findByMeeting_Id(meetingId)
                .orElseGet(() -> transcriptRepository.save(new MeetingTranscript(meeting)));
        meeting.setTranscriptResult(providerId, result.status(), result.text());
        storedTranscript.update(providerId, result.status(), result.text());
        meetingRepository.save(meeting);
        transcriptRepository.save(storedTranscript);
        return meeting;
        } finally {
            activeTranscriptionJobs.remove(meetingId, jobId);
            cancelledJobs.remove(jobId);
        }
    }

    public Meeting cancelTranscription(UUID userId, UUID meetingId) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        UUID jobId = activeTranscriptionJobs.get(meetingId);
        if (jobId != null) cancelledJobs.add(jobId);
        meeting.setTranscriptResult(meeting.getProviderTranscriptId(), "CANCELLED", null);
        meetingRepository.save(meeting);
        transcriptRepository.findByMeeting_Id(meetingId).ifPresent(transcript -> {
            transcript.update(transcript.getProviderTranscriptId(), "CANCELLED", null);
            transcriptRepository.save(transcript);
        });
        if (jobId != null) whisperTranscriptService.cancel(jobId);
        return meeting;
    }

    public Meeting clearTranscriptContent(UUID userId, UUID meetingId, String jwtToken) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        if (!hasProjectAccess(meeting.getProjectId(), jwtToken))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found");
        UUID transcriptionJobId = activeTranscriptionJobs.get(meetingId);
        UUID summaryJobId = activeSummaryJobs.get(meetingId);
        if (transcriptionJobId != null) cancelledJobs.add(transcriptionJobId);
        if (summaryJobId != null) cancelledJobs.add(summaryJobId);
        meeting.clearTranscriptContent();
        meetingRepository.save(meeting);
        transcriptRepository.findByMeeting_Id(meetingId).ifPresent(transcript -> {
            transcript.clearContent();
            transcriptRepository.save(transcript);
        });
        if (transcriptionJobId != null) whisperTranscriptService.cancel(transcriptionJobId);
        if (summaryJobId != null) whisperTranscriptService.cancel(summaryJobId);
        return meeting;
    }

    private void refreshGoogleTranscript(Meeting meeting) {
        if (!"COMPLETED".equals(meeting.getStatus())
                || meeting.getProvider() != MeetingProvider.GOOGLE_MEET
                || meeting.getProviderMeetingId() == null
                || "READY".equals(meeting.getTranscriptStatus())
                || "PROCESSING".equals(meeting.getTranscriptStatus())) return;
        try {
            LoggerFactory.getLogger(MeetingService.class).info(
                    "Requesting Google transcript artifacts for completed meeting {} / space {}",
                    meeting.getId(), meeting.getProviderMeetingId());
            MeetingTranscript storedTranscript = transcriptRepository.findByMeeting_Id(meeting.getId())
                    .orElseGet(() -> transcriptRepository.save(new MeetingTranscript(meeting)));

            String token = googleOAuthService.accessToken(meeting.getCreatedBy());
            var transcript = providerFactory.getProvider(MeetingProvider.GOOGLE_MEET.name())
                    .getTranscript(token, meeting.getProviderMeetingId());
            meeting.setTranscriptResult(transcript.providerTranscriptId(), transcript.status(), transcript.text());
            storedTranscript.update(transcript.providerTranscriptId(), transcript.status(), transcript.text());
            meetingRepository.save(meeting);
            transcriptRepository.save(storedTranscript);

        } catch (ResponseStatusException googleStatusError) {
            LoggerFactory.getLogger(MeetingService.class)
                    .warn("Could not refresh transcript for meeting {}: {}", meeting.getId(), googleStatusError.getReason());
        }
    }

    public java.util.List<org.sid.meeting_service.provider.MeetingParticipantResult> getGoogleParticipants(UUID meetingId, String jwtToken) {
        Meeting meeting = requireProjectMember(meetingId, jwtToken);
        refreshStatus(meeting);
        if (meeting.getProvider() != MeetingProvider.GOOGLE_MEET) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Live participant retrieval is only supported for Google Meet meetings");
        }
        if (meeting.getProviderMeetingId() == null || meeting.getProviderMeetingId().isBlank()) {
            return List.of();
        }
        String token = googleOAuthService.accessToken(meeting.getCreatedBy());
        return providerFactory.getProvider(MeetingProvider.GOOGLE_MEET.name())
                .getParticipants(token, meeting.getProviderMeetingId());
    }

    public MeetingParticipant addParticipant(UUID userId, UUID meetingId, String email, String displayName) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        refreshStatus(meeting);
        ensureMeetingEditable(meeting);
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        var existing = participantRepository.findByMeetingId_IdAndEmailIgnoreCase(meetingId, normalizedEmail);
        if (existing.isPresent()) return existing.get();
        try {
            return participantRepository.saveAndFlush(new MeetingParticipant(normalizedEmail,
                    displayName == null || displayName.isBlank() ? "Membre MeshX" : displayName.trim(), meeting));
        } catch (DataIntegrityViolationException duplicateParticipant) {
            return participantRepository.findByMeetingId_IdAndEmailIgnoreCase(meetingId, normalizedEmail)
                    .orElseThrow(() -> duplicateParticipant);
        }
    }

    public void removeParticipant(UUID userId, UUID meetingId, UUID participantId) {
        Meeting meeting = requireOwnedMeeting(userId, meetingId);
        refreshStatus(meeting);
        ensureMeetingEditable(meeting);
        participantRepository.findByIdAndMeetingId_Id(participantId, meetingId)
                .ifPresent(participantRepository::delete);
    }

    private Meeting requireOwnedMeeting(UUID userId, UUID meetingId) {
        return meetingRepository.findByIdAndCreatedBy(meetingId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found"));
    }

    private Meeting requireProjectMember(UUID meetingId, String jwtToken) {
        Meeting meeting = meetingRepository.findById(meetingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found"));
        if (!hasProjectAccess(meeting.getProjectId(), jwtToken))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Meeting not found");
        return meeting;
    }

    private boolean hasProjectAccess(UUID projectId, String jwtToken) {
        try {
            projectFeignClient.checkProjectAccess(projectId, "Bearer " + jwtToken);
            return true;
        } catch (FeignException exception) {
            if (exception.status() == 403 || exception.status() == 404) return false;
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Project access could not be verified");
        }
    }

    private void registerProcessingJob(ConcurrentMap<UUID, UUID> jobs, UUID meetingId,
                                       UUID jobId, String conflictMessage) {
        while (true) {
            UUID currentJob = jobs.putIfAbsent(meetingId, jobId);
            if (currentJob == null) return;
            if (cancelledJobs.contains(currentJob)) {
                if (jobs.replace(meetingId, currentJob, jobId)) return;
                continue;
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT, conflictMessage);
        }
    }

    private void refreshStatus(Meeting meeting) {
        OffsetDateTime now = OffsetDateTime.now();
        boolean changed = meeting.refreshLifecycleStatus(now);
        changed |= meeting.failStaleProvisioning(now);
        if (changed) meetingRepository.save(meeting);
    }

    private void ensureMeetingEditable(Meeting meeting) {
        if ("CANCELLED".equals(meeting.getStatus()) || "COMPLETED".equals(meeting.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Participants cannot be changed for a cancelled or completed meeting");
    }
}
