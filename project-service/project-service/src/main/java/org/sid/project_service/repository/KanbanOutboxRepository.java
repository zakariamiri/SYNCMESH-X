package org.sid.project_service.repository;
import java.util.*;
import org.sid.project_service.entity.KanbanOutbox;
import org.springframework.data.jpa.repository.JpaRepository;
public interface KanbanOutboxRepository extends JpaRepository<KanbanOutbox,UUID> { List<KanbanOutbox> findTop50ByDeliveredAtIsNullOrderByCreatedAtAsc(); }
