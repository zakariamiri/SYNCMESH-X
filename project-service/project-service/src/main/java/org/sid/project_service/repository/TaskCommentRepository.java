package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.TaskComment;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface TaskCommentRepository extends JpaRepository<TaskComment,UUID> {
 Page<TaskComment> findAllByTaskId(UUID taskId,Pageable pageable);
 Optional<TaskComment> findByIdAndTaskId(UUID id,UUID taskId);
 long countByTaskId(UUID taskId);
 @Query("select c.taskId, count(c) from TaskComment c where c.taskId in (select t.id from Task t where t.projectId=:projectId) group by c.taskId")
 List<Object[]> countByProject(@Param("projectId") UUID projectId);
}
