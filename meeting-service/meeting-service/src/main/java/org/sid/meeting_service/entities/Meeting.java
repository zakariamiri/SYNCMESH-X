package org.sid.meeting_service.entities;

import jakarta.persistence.*;
import org.sid.meeting_service.enums.MeetingProvider;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "meeting")
public class Meeting {
    @Id
    private UUID id;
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
    @Column(name = "provider_meeting_id", nullable = false)
    private String providerMeetingId;
    @Column(name = "join_url")
    private String joinUrl;
    @Column(nullable = false)
    private String status;
    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @OneToMany(mappedBy = "meetingId", cascade = CascadeType.ALL, orphanRemoval = true,fetch = FetchType.EAGER)
    private List<MeetingParticipant> participants = new java.util.ArrayList<>();

    protected Meeting() {}

    public Meeting(UUID id, UUID projectId, UUID createdBy, String title,
                   OffsetDateTime startsAt, OffsetDateTime endsAt, MeetingProvider provider,
                   String providerMeetingId, String joinUrl, String status, OffsetDateTime createdAt) {
        this.id = id;
        this.projectId = projectId;
        this.createdBy = createdBy;
        this.title = title;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.provider = provider;
        this.providerMeetingId = providerMeetingId;
        this.joinUrl = joinUrl;
        this.status = status;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public UUID getProjectId() { return projectId; }
    public UUID getCreatedBy() { return createdBy; }
    public String getTitle() { return title; }
    public OffsetDateTime getStartsAt() { return startsAt; }
    public OffsetDateTime getEndsAt() { return endsAt; }
    public MeetingProvider getProvider() { return provider; }
    public String getProviderMeetingId() { return providerMeetingId; }
    public String getJoinUrl() { return joinUrl; }
    public String getStatus() { return status; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void addParticipant(String email, String displayName) {
        participants.add(new MeetingParticipant(email, displayName, this));
    }
    public void complete(String resolvedJoinUrl) { this.joinUrl = resolvedJoinUrl; this.status = "CREATED"; }
}
