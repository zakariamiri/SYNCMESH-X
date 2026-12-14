package org.sid.meeting_service.entities;

import jakarta.persistence.*;

import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.Map;

@Entity
@Table(name = "meeting_transcripts")
public class MeetingTranscript {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "meeting_id", nullable = false, unique = true)
    private Meeting meeting;

    @Column(name = "provider_transcript_id", length = 512)
    private String providerTranscriptId;

    @Column(name = "transcript_status", nullable = false, length = 24)
    private String transcriptStatus;

    @Column(name = "transcript_text", columnDefinition = "TEXT")
    private String transcriptText;

    @Column(name = "transcript_updated_at")
    private OffsetDateTime transcriptUpdatedAt;
    @Column(name = "summary_status", nullable = false, length = 24)
    private String summaryStatus = "NOT_REQUESTED";
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "summary_text", columnDefinition = "jsonb")
    private Map<String, Object> summary;

    protected MeetingTranscript() {}

    public MeetingTranscript(Meeting meeting) {
        this.meeting = meeting;
        this.transcriptStatus = "PENDING";
        this.transcriptUpdatedAt = OffsetDateTime.now();
    }

    public UUID getId() { return id; }
    public Meeting getMeeting() { return meeting; }
    public String getProviderTranscriptId() { return providerTranscriptId; }
    public String getTranscriptStatus() { return transcriptStatus; }
    public String getTranscriptText() { return transcriptText; }
    public OffsetDateTime getTranscriptUpdatedAt() { return transcriptUpdatedAt; }
    public String getSummaryStatus() { return summaryStatus; }
    public Map<String, Object> getSummary() { return summary; }

    public void updateSummary(String status, Map<String, Object> summary) {
        this.summaryStatus = status == null ? "PENDING" : status;
        this.summary = summary;
        this.transcriptUpdatedAt = OffsetDateTime.now();
    }
    public void update(String providerTranscriptId, String status, String text) {
        this.providerTranscriptId = providerTranscriptId;
        this.transcriptStatus = status == null ? "PENDING" : status;
        this.transcriptText = text;
        this.transcriptUpdatedAt = OffsetDateTime.now();
    }

    public void clearContent() {
        this.providerTranscriptId = null;
        this.transcriptStatus = "NOT_REQUESTED";
        this.transcriptText = null;
        this.transcriptUpdatedAt = OffsetDateTime.now();
        this.summaryStatus = "NOT_REQUESTED";
        this.summary = null;
    }
}
