package org.sid.workspace_service.repository;

import java.util.*;
import org.sid.workspace_service.entity.WorkspaceMembership;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkspaceMembershipRepository extends JpaRepository<WorkspaceMembership, UUID> {
    Optional<WorkspaceMembership> findByWorkspaceIdAndUserId(UUID workspaceId, UUID userId);
    List<WorkspaceMembership> findAllByUserId(UUID userId);
    List<WorkspaceMembership> findAllByWorkspaceIdOrderByJoinedAtAsc(UUID workspaceId);
    long countByWorkspaceId(UUID workspaceId);
}
