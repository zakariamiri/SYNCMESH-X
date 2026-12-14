package org.sid.document_service.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.sid.document_service.entity.DocumentComment;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentCommentRepository extends JpaRepository<DocumentComment, UUID> {
    List<DocumentComment> findByDocumentIdOrderByCreatedAtAscIdAsc(UUID documentId);
    Optional<DocumentComment> findByIdAndDocumentId(UUID id, UUID documentId);
}
