package org.sid.workspace_service.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "invitations", schema = "workspace", uniqueConstraints = @UniqueConstraint(columnNames = {"workspace_id", "email"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WorkspaceInvitation {
    public enum Status { PENDING, ACCEPTED, DECLINED, CANCELLED }
    @Id private UUID id;
    @Column(name = "workspace_id", nullable = false, updatable = false) private UUID workspaceId;
    @Column(nullable = false, length = 254) private String email;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private WorkspaceRole role;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private Status status;
    @Column(name = "invited_by", nullable = false) private UUID invitedBy;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "expires_at", nullable = false) private Instant expiresAt;
    public WorkspaceInvitation(UUID workspaceId, String email, WorkspaceRole role, UUID invitedBy) {
        this.id = UUID.randomUUID(); this.workspaceId = workspaceId; this.email = email; renew(role, invitedBy);
    }
    public void renew(WorkspaceRole role, UUID invitedBy) {
        this.role = role; this.invitedBy = invitedBy; this.status = Status.PENDING;
        this.createdAt = Instant.now(); this.expiresAt = createdAt.plus(7, ChronoUnit.DAYS);
    }
    public boolean pending() { return status == Status.PENDING && expiresAt.isAfter(Instant.now()); }
    public void finish(Status status) { this.status = status; }
}
