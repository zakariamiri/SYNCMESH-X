package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.Project;
import org.springframework.data.jpa.repository.*;
public interface ProjectRepository extends JpaRepository<Project,UUID>,JpaSpecificationExecutor<Project> {
 Optional<Project> findByIdAndWorkspaceId(UUID id,UUID workspaceId);
}
