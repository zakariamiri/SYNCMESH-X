package org.sid.document_service.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "documents", schema = "document_schema")
public class Document {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(nullable = false)
    private String title;

    @Column(name = "project_id")
    private UUID projectId;

    @Column(nullable = false, columnDefinition = "text")
    private String content;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @Column(name = "owner_id", updatable = false)
    private UUID ownerId;

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private long version;

    protected Document() {
    }

    public Document(UUID workspaceId, String title) {
        this(workspaceId, title, "", null);
    }

    public Document(UUID workspaceId, String title, String content, UUID projectId) {
        this(workspaceId, title, content, projectId, null);
    }

    public Document(UUID workspaceId, String title, String content, UUID projectId, UUID ownerId) {
        this.ownerId = ownerId;
        this.workspaceId = workspaceId;
        this.title = title;
        this.content = content;
        this.projectId = projectId;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public String getTitle() {
        return title;
    }

    public UUID getOwnerId() { return ownerId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public UUID getProjectId() { return projectId; }
    public String getContent() { return content; }
    public Instant getArchivedAt() { return archivedAt; }
    public long getVersion() { return version; }

    @PrePersist
    private void recordCreation() {
        createdAt = Instant.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    private void recordUpdate() {
        updatedAt = Instant.now();
    }

    public void rename(String title) { this.title = title; }
    public void edit(String content) { this.content = content; }
    public void move(UUID projectId) { this.projectId = projectId; }
    public void archive(Instant now) { if (archivedAt == null) archivedAt = now; }
}
