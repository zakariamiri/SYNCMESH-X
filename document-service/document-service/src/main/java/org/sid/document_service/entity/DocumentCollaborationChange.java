package org.sid.document_service.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "document_collaboration_changes", schema = "document_schema")
public class DocumentCollaborationChange {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "document_id", nullable = false) private UUID documentId;
    @Column(name = "author_id", nullable = false) private UUID authorId;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(nullable = false, columnDefinition = "text") private String added;
    @Column(nullable = false, columnDefinition = "text") private String removed;
    @Column(name = "anchor_start", nullable = false, length = 256) private String anchorStart;
    @Column(name = "anchor_end", length = 256) private String anchorEnd;

    protected DocumentCollaborationChange() {}

    public DocumentCollaborationChange(UUID documentId, UUID authorId, Instant createdAt,
                                       String added, String removed, String anchorStart, String anchorEnd) {
        this.documentId = documentId;
        this.authorId = authorId;
        this.createdAt = createdAt;
        this.added = added;
        this.removed = removed;
        this.anchorStart = anchorStart;
        this.anchorEnd = anchorEnd;
    }

    public Long getId() { return id; }
    public UUID getAuthorId() { return authorId; }
    public Instant getCreatedAt() { return createdAt; }
    public String getAdded() { return added; }
    public String getRemoved() { return removed; }
    public String getAnchorStart() { return anchorStart; }
    public String getAnchorEnd() { return anchorEnd; }
}
