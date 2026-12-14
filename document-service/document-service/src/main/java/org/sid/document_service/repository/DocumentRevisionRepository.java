package org.sid.document_service.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.sid.document_service.entity.DocumentRevision;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentRevisionRepository extends JpaRepository<DocumentRevision, UUID> {
    List<DocumentRevision> findFirst50ByDocumentIdOrderByCreatedAtDescIdDesc(UUID documentId);
    Optional<DocumentRevision> findByIdAndDocumentId(UUID id, UUID documentId);
}
