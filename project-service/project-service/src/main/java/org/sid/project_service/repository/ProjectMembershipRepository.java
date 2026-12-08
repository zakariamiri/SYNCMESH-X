package org.sid.project_service.repository;
import java.time.Instant;
import java.util.*;
import org.sid.project_service.entity.ProjectMembership;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProjectMembershipRepository extends JpaRepository<ProjectMembership,UUID> {
 boolean existsByProjectIdAndUserIdAndWorkspaceJoinedAt(UUID projectId,UUID userId,Instant workspaceJoinedAt);
 Optional<ProjectMembership> findByProjectIdAndUserId(UUID projectId,UUID userId);
 List<ProjectMembership> findAllByProjectId(UUID projectId);
 List<ProjectMembership> findAllByProjectIdIn(Collection<UUID> projectIds);
}
