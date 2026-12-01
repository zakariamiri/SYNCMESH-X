package org.sid.document_service.service;

import org.sid.document_service.entity.Document;
import org.sid.document_service.repository.DocumentRepository;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class DocumentService {

    private final DocumentRepository repository;

    public DocumentService(DocumentRepository repository) {
        this.repository = repository;
    }

    public Document create(UUID workspaceId, String title) {
        if (workspaceId == null) {
            throw new IllegalArgumentException("L’identifiant de l’espace est obligatoire.");
        }

        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("Le titre est obligatoire.");
        }

        String normalizedTitle = title.strip();
        if (normalizedTitle.length() > 255) {
            throw new IllegalArgumentException("Le titre doit contenir au maximum 255 caractères.");
        }

        return repository.save(new Document(workspaceId, normalizedTitle));
    }
}