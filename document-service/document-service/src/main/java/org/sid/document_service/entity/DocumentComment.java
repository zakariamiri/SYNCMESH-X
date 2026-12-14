package org.sid.document_service.entity;

import java.time.Instant;
import java.util.UUID;
import jakarta.persistence.*;

@Entity
@Table(name = "document_comments", schema = "document_schema")
public class DocumentComment {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(name = "document_id", nullable = false) private UUID documentId;
    @Column(name = "parent_id") private UUID parentId;
    @Column(name = "author_id", nullable = false) private UUID authorId;
    @Column(nullable = false, length = 4000) private String body;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "resolved_at") private Instant resolvedAt;
    @Version private long version;

    protected DocumentComment() {}

    public DocumentComment(UUID documentId, UUID parentId, UUID authorId, String body) {
        this.documentId = documentId;
        this.parentId = parentId;
        this.authorId = authorId;
        this.body = body;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getParentId() { return parentId; }
    public UUID getAuthorId() { return authorId; }
    public String getBody() { return body; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void resolve() { if (resolvedAt == null) resolvedAt = Instant.now(); }
}
