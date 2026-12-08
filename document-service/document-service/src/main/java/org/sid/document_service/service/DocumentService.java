package org.sid.document_service.service;

import java.time.Instant;
import java.util.UUID;

import org.sid.document_service.access.WorkspaceAccessChecker;
import org.sid.document_service.access.WorkspaceAccessChecker.Action;
import org.sid.document_service.entity.Document;
import org.sid.document_service.repository.DocumentRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class DocumentService {

    private final DocumentRepository repository;
    private final ObjectProvider<WorkspaceAccessChecker> accessCheckers;

    public DocumentService(DocumentRepository repository, ObjectProvider<WorkspaceAccessChecker> accessCheckers) {
        this.repository = repository;
        this.accessCheckers = accessCheckers;
    }

    public Document create(UUID userId, UUID workspaceId, UUID projectId, String title, String content) {
        if (workspaceId == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Espace obligatoire");
        requireAccess(userId, workspaceId, projectId, Action.CREATE);
        return repository.save(new Document(workspaceId, validTitle(title), content == null ? "" : content, projectId));
    }

    @Transactional(readOnly = true)
    public Document read(UUID userId, UUID id) {
        return findAuthorized(userId, id, Action.READ);
    }

    public Document edit(UUID userId, UUID id, String content) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        if (content == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contenu obligatoire");
        document.edit(content);
        return document;
    }

    public Document rename(UUID userId, UUID id, String title) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        document.rename(validTitle(title));
        return document;
    }

    public Document move(UUID userId, UUID id, UUID projectId) {
        Document document = findAuthorized(userId, id, Action.MOVE);
        requireActive(document);
        requireAccess(userId, document.getWorkspaceId(), projectId, Action.MOVE);
        document.move(projectId);
        return document;
    }

    public Document archive(UUID userId, UUID id) {
        Document document = findAuthorized(userId, id, Action.ARCHIVE);
        document.archive(Instant.now());
        return document;
    }

    private Document findAuthorized(UUID userId, UUID id, Action action) {
        Document document = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        requireAccess(userId, document.getWorkspaceId(), document.getProjectId(), action);
        return document;
    }

    private void requireAccess(UUID userId, UUID workspaceId, UUID projectId, Action action) {
        var checker = accessCheckers.getIfAvailable();
        if (checker == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        if (!checker.allows(userId, workspaceId, projectId, action)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private static void requireActive(Document document) {
        if (document.getArchivedAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Document archivé");
        }
    }

    private static String validTitle(String title) {
        if (title == null || title.isBlank() || title.strip().length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Titre invalide");
        }
        return title.strip();
    }
}
