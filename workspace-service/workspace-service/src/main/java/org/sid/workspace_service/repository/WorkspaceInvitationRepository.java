package org.sid.workspace_service.repository;

import java.time.Instant;
import java.util.*;
import org.sid.workspace_service.entity.WorkspaceInvitation;
import org.springframework.data.jpa.repository.*;

public interface WorkspaceInvitationRepository extends JpaRepository<WorkspaceInvitation, UUID> {
    Optional<WorkspaceInvitation> findByWorkspaceIdAndEmail(UUID workspaceId, String email);
    List<WorkspaceInvitation> findAllByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    List<WorkspaceInvitation> findAllByEmailAndStatusAndExpiresAtAfter(String email, WorkspaceInvitation.Status status, Instant now);
    @Query("select i.workspaceId from WorkspaceInvitation i where i.id = :id")
    Optional<UUID> findWorkspaceId(UUID id);
}
