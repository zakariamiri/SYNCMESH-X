package org.sid.document_service.repository;

import java.util.List;
import java.util.UUID;
import org.sid.document_service.entity.DocumentCollaborationChange;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentCollaborationChangeRepository extends JpaRepository<DocumentCollaborationChange, Long> {
    List<DocumentCollaborationChange> findFirst100ByDocumentIdOrderByIdDesc(UUID documentId);
}
