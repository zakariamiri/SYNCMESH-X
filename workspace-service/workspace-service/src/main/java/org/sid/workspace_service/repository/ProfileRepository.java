package org.sid.workspace_service.repository;

import java.util.UUID;
import org.sid.workspace_service.entity.WorkspaceProfile;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileRepository extends JpaRepository<WorkspaceProfile, UUID> {}
