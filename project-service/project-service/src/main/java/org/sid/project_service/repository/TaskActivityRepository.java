package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.TaskActivity;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;
public interface TaskActivityRepository extends JpaRepository<TaskActivity,UUID> { Page<TaskActivity> findAllByTaskId(UUID taskId,Pageable pageable); }
