package org.sid.workspace_service.repository;

import java.util.UUID;
import org.sid.workspace_service.entity.WorkspaceProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface ProfileRepository extends JpaRepository<WorkspaceProfile, UUID> {
    Page<WorkspaceProfile> findByDisplayNameContainingIgnoreCaseOrEmailContainingIgnoreCase(
            String displayName, String email, Pageable pageable);
}
