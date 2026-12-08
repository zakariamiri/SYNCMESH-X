package org.sid.workspace_service.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "profiles", schema = "workspace")
public class WorkspaceProfile {
    @Id private UUID id;
    @Column(length = 254) private String email;
    @Column(name = "display_name", nullable = false, length = 100) private String displayName;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(name="avatar_url",length=2048) private String avatarUrl;
    @Version private Long version;

    protected WorkspaceProfile() {}
    public WorkspaceProfile(UUID id, String email, String displayName) {
        this.id = id; this.email = email; this.displayName = displayName;
        this.createdAt = Instant.now(); this.updatedAt = this.createdAt;
    }
    public void syncEmail(String email) { if (!java.util.Objects.equals(this.email, email)) { this.email = email; this.updatedAt = Instant.now(); } }
    public void syncAvatarUrl(String avatarUrl) { if(!java.util.Objects.equals(this.avatarUrl,avatarUrl)){this.avatarUrl=avatarUrl;this.updatedAt=Instant.now();} }
    public String getAvatarUrl(){return avatarUrl;}
    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getDisplayName() { return displayName; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
