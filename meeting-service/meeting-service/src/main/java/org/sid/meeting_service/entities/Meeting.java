package org.sid.meeting_service.entities;

import jakarta.persistence.*;
import org.sid.meeting_service.enums.MeetingProvider;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "meeting")
public class Meeting {
    @Id
    private UUID id;
    @Column(name = "creation_request_id")
    private UUID creationRequestId;
    @Column(name = "project_id", nullable = false)
    private UUID projectId;
    @Column(name = "created_by", nullable = false)
    private UUID createdBy;
    @Column(nullable = false)
    private String title;
    @Column(name = "starts_at")
    private OffsetDateTime startsAt;
    @Column(name = "ends_at")
    private OffsetDateTime endsAt;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MeetingProvider provider;
    @Column(name = "provider_meeting_id")
    private String providerMeetingId;
    @Column(name = "join_url")
    private String joinUrl;
    @Column(nullable = false)
    private String status;
    @Column(name = "link_status", nullable = false)
    private String linkStatus;
    @Column(name = "link_updated_at", nullable = false)
    private OffsetDateTime linkUpdatedAt;
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;
    @Column(name = "provider_transcript_id")
    private String providerTranscriptId;
    @Column(name = "transcript_status", nullable = false)
    private String transcriptStatus = "NOT_REQUESTED";
    @Column(name = "transcript_text", columnDefinition = "TEXT")
    private String transcriptText;
    @Column(name = "transcript_updated_at")
    private OffsetDateTime transcriptUpdatedAt;
    @Column(name = "summary_status", nullable = false)
    private String summaryStatus = "NOT_REQUESTED";
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "summary_text", columnDefinition = "jsonb")
    private Map<String, Object> summary;

    @OneToMany(mappedBy = "meetingId", fetch = FetchType.EAGER)
    private List<MeetingParticipant> participants = new java.util.ArrayList<>();

    protected Meeting() {}

    public Meeting(UUID id, UUID creationRequestId, UUID projectId, UUID createdBy, String title,
                   OffsetDateTime startsAt, OffsetDateTime endsAt, MeetingProvider provider,
                   String providerMeetingId, String joinUrl, String status, String linkStatus, OffsetDateTime createdAt) {
        this.id = id;
        this.creationRequestId = creationRequestId;
        this.projectId = projectId;
        this.createdBy = createdBy;
        this.title = title;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.provider = provider;
        this.providerMeetingId = providerMeetingId;
        this.joinUrl = joinUrl;
        this.status = status;
        this.linkStatus = linkStatus;
        this.linkUpdatedAt = createdAt;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public UUID getCreationRequestId() { return creationRequestId; }
    public UUID getProjectId() { return projectId; }
    public UUID getCreatedBy() { return createdBy; }
    public String getTitle() { return title; }
    public OffsetDateTime getStartsAt() { return startsAt; }
    public OffsetDateTime getEndsAt() { return endsAt; }
    public MeetingProvider getProvider() { return provider; }
    public String getProviderMeetingId() { return providerMeetingId; }
    public String getJoinUrl() { return joinUrl; }
    public String getStatus() { return status; }
    public String getLinkStatus() { return linkStatus; }
    public OffsetDateTime getLinkUpdatedAt() { return linkUpdatedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public String getProviderTranscriptId() { return providerTranscriptId; }
    public String getTranscriptStatus() { return transcriptStatus; }
    public String getTranscriptText() { return transcriptText; }
    public OffsetDateTime getTranscriptUpdatedAt() { return transcriptUpdatedAt; }
    public String getSummaryStatus() { return summaryStatus; }
    public Map<String, Object> getSummary() { return summary; }
    public void addParticipant(String email, String displayName) {
        if (email == null || email.isBlank()) return;
        String normalizedEmail = email.trim().toLowerCase(java.util.Locale.ROOT);
        boolean alreadyAdded = participants.stream()
                .anyMatch(participant -> participant.getEmail() != null
                        && participant.getEmail().equalsIgnoreCase(normalizedEmail));
        if (!alreadyAdded) {
            participants.add(new MeetingParticipant(normalizedEmail,
                    displayName == null || displayName.isBlank() ? "Membre MeshX" : displayName.trim(), this));
        }
    }
    public void complete(String resolvedJoinUrl) { this.joinUrl = resolvedJoinUrl; this.linkStatus = "READY"; this.linkUpdatedAt = OffsetDateTime.now(); }
    public void completeProvisioning(String providerMeetingId, String resolvedJoinUrl) {
        this.providerMeetingId = providerMeetingId;
        this.joinUrl = resolvedJoinUrl;
        this.linkStatus = resolvedJoinUrl == null ? "PENDING" : "READY";
        this.linkUpdatedAt = OffsetDateTime.now();
    }
    public void failProvisioning() { this.linkStatus = "FAILED"; this.linkUpdatedAt = OffsetDateTime.now(); }
    public boolean completeConference() {
        if ("CANCELLED".equals(status) || "COMPLETED".equals(status)) return false;
        status = "COMPLETED";
        if ("NOT_REQUESTED".equals(transcriptStatus)) transcriptStatus = "PENDING";
        return true;
    }
    public void setSummaryResult(String status, Map<String, Object> summary) {
        this.summaryStatus = status == null ? "PENDING" : status;
        this.summary = summary;
    }
    public void clearTranscriptContent() {
        this.providerTranscriptId = null;
        this.transcriptStatus = "NOT_REQUESTED";
        this.transcriptText = null;
        this.transcriptUpdatedAt = OffsetDateTime.now();
        this.summaryStatus = "NOT_REQUESTED";
        this.summary = null;
    }
    public void setTranscriptResult(String providerTranscriptId, String status, String text) {
        this.providerTranscriptId = providerTranscriptId;
        this.transcriptStatus = status == null ? "PENDING" : status;
        this.transcriptText = text;
        this.transcriptUpdatedAt = OffsetDateTime.now();
    }
    public void cancel() {
        if ("COMPLETED".equals(status)) throw new IllegalStateException("A completed meeting cannot be cancelled");
        this.status = "CANCELLED";
        this.joinUrl = null;
    }
    public void reschedule(OffsetDateTime newStartsAt) {
        if ("CANCELLED".equals(status)) {
            throw new IllegalStateException("A cancelled meeting cannot be rescheduled");
        }
        if ("COMPLETED".equals(status)) {
            throw new IllegalStateException("A completed meeting cannot be rescheduled");
        }
        java.time.Duration duration = endsAt != null && startsAt != null
                ? java.time.Duration.between(startsAt, endsAt)
                : java.time.Duration.ofHours(1);
        this.startsAt = newStartsAt;
        this.endsAt = newStartsAt.plus(duration);
    }
    public boolean refreshLifecycleStatus(OffsetDateTime now) {
        if ("CANCELLED".equals(status)) return false;
        String nextStatus = endsAt != null && !now.isBefore(endsAt) ? "COMPLETED"
                : startsAt != null && !now.isBefore(startsAt) ? "IN_PROGRESS" : "SCHEDULED";
        if (nextStatus.equals(status)) return false;
        this.status = nextStatus;
        return true;
    }
    public boolean failStaleProvisioning(OffsetDateTime now) {
        boolean expired = "PROVISIONING".equals(linkStatus) && linkUpdatedAt != null && !linkUpdatedAt.isAfter(now.minusMinutes(2))
                || "PENDING".equals(linkStatus) && linkUpdatedAt != null && !linkUpdatedAt.isAfter(now.minusMinutes(10));
        if (!expired) return false;
        failProvisioning();
        return true;
    }
}
