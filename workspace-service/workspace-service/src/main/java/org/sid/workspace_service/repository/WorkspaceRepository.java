package org.sid.workspace_service.repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.sid.workspace_service.entity.Workspace;
import org.springframework.data.jpa.repository.*;

public interface WorkspaceRepository extends JpaRepository<Workspace, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Workspace w where w.id = :id")
    Optional<Workspace> findLockedById(UUID id);
}
