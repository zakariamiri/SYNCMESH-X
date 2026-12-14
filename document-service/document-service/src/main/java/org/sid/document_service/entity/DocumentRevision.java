package org.sid.document_service.entity;

import java.time.Instant;
import java.util.UUID;
import jakarta.persistence.*;

@Entity
@Table(name = "document_revisions", schema = "document_schema")
public class DocumentRevision {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(name = "document_id", nullable = false) private UUID documentId;
    @Column(name = "author_id", nullable = false) private UUID authorId;
    @Column(nullable = false) private String title;
    @Column(nullable = false, columnDefinition = "text") private String content;
    @Column(name = "created_at", nullable = false) private Instant createdAt;

    protected DocumentRevision() {}

    public DocumentRevision(Document document, UUID authorId) {
        this.documentId = document.getId();
        this.authorId = authorId;
        this.title = document.getTitle();
        this.content = document.getContent();
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getAuthorId() { return authorId; }
    public String getTitle() { return title; }
    public String getContent() { return content; }
    public Instant getCreatedAt() { return createdAt; }
}
