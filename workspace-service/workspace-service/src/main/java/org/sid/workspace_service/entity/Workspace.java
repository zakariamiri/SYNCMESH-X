package org.sid.workspace_service.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "workspaces", schema = "workspace")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Workspace {
    @Id private UUID id;
    @Column(name = "owner_id", nullable = false, updatable = false) private UUID ownerId;
    @Column(nullable = false, length = 120) private String name;
    @Column(nullable = false, length = 1000) private String description;
    @Column(nullable = false, length = 16) private String color;
    @Column(nullable = false, length = 16) private String icon;
    @Column(nullable = false) private boolean archived;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Version private Long version;

    public Workspace(UUID ownerId, String name, String description, String color, String icon) {
        this.id = UUID.randomUUID(); this.ownerId = ownerId;
        this.createdAt = Instant.now(); this.updatedAt = createdAt;
        revise(name, description, color, icon);
    }
    public void revise(String name, String description, String color, String icon) {
        this.name = name.strip(); this.description = description == null ? "" : description.strip();
        this.color = color; this.icon = icon; touch();
    }
    public void touch() { this.updatedAt = Instant.now(); }
    public void archive(boolean archived) { this.archived = archived; touch(); }
}
