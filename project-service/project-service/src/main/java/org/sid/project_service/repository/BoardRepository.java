package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.Board;
import org.springframework.data.jpa.repository.JpaRepository;
public interface BoardRepository extends JpaRepository<Board,UUID> { Optional<Board> findByProjectId(UUID projectId); }
