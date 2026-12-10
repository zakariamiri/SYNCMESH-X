package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.BoardColumn;
import org.springframework.data.jpa.repository.JpaRepository;
public interface BoardColumnRepository extends JpaRepository<BoardColumn,UUID> {
 List<BoardColumn> findAllByBoardIdOrderByPositionAscIdAsc(UUID boardId);
 Optional<BoardColumn> findByIdAndBoardId(UUID id,UUID boardId);
}
