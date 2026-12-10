package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.TaskAssignee;
import org.springframework.data.jpa.repository.JpaRepository;
public interface TaskAssigneeRepository extends JpaRepository<TaskAssignee,UUID> {
 List<TaskAssignee> findAllByTaskId(UUID taskId);
 List<TaskAssignee> findAllByTaskIdIn(Collection<UUID> taskIds);
}
