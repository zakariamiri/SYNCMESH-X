package org.sid.workspace_service.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "memberships", schema = "workspace", uniqueConstraints = @UniqueConstraint(columnNames = {"workspace_id", "user_id"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WorkspaceMembership {
    @Id private UUID id;
    @Column(name = "workspace_id", nullable = false, updatable = false) private UUID workspaceId;
    @Column(name = "user_id", nullable = false, updatable = false) private UUID userId;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private WorkspaceRole role;
    @Column(name = "joined_at", nullable = false, updatable = false) private Instant joinedAt;
    public WorkspaceMembership(UUID workspaceId, UUID userId, WorkspaceRole role) {
        this.id = UUID.randomUUID(); this.workspaceId = workspaceId; this.userId = userId; this.role = role; this.joinedAt = Instant.now();
    }
    public void changeRole(WorkspaceRole role) { this.role = role; }
}
