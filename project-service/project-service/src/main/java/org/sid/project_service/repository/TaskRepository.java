package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.Task;
import org.springframework.data.jpa.repository.*;
public interface TaskRepository extends JpaRepository<Task,UUID>,JpaSpecificationExecutor<Task> {
 List<Task> findAllByProjectIdOrderByPositionAscIdAsc(UUID projectId);
 Optional<Task> findByIdAndProjectId(UUID id,UUID projectId);
 List<Task> findAllByColumnIdOrderByPositionAscIdAsc(UUID columnId);
}
