package org.sid.document_service.controller;

import java.time.Instant;
import java.util.UUID;

import org.sid.document_service.entity.Document;
import org.sid.document_service.service.DocumentService;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {
    private final DocumentService service;

    public DocumentController(DocumentService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentResponse create(@AuthenticationPrincipal Jwt user, @RequestBody CreateDocumentRequest request) {
        return DocumentResponse.from(service.create(userId(user), request.workspaceId(), request.projectId(),
                request.title(), request.content()));
    }

    @GetMapping("/{id}")
    public DocumentResponse read(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return DocumentResponse.from(service.read(userId(user), id));
    }

    @PatchMapping("/{id}/content")
    public DocumentResponse edit(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody ContentRequest request) {
        return DocumentResponse.from(service.edit(userId(user), id, request.content()));
    }

    @PatchMapping("/{id}/title")
    public DocumentResponse rename(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody TitleRequest request) {
        return DocumentResponse.from(service.rename(userId(user), id, request.title()));
    }

    @PatchMapping("/{id}/project")
    public DocumentResponse move(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody MoveRequest request) {
        return DocumentResponse.from(service.move(userId(user), id, request.projectId()));
    }

    @PostMapping("/{id}/archive")
    public DocumentResponse archive(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return DocumentResponse.from(service.archive(userId(user), id));
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    void concurrentEdit() {}

    private static UUID userId(Jwt user) {
        return UUID.fromString(user.getSubject());
    }

    public record CreateDocumentRequest(UUID workspaceId, UUID projectId, String title, String content) {}
    public record ContentRequest(String content) {}
    public record TitleRequest(String title) {}
    public record MoveRequest(UUID projectId) {}

    public record DocumentResponse(UUID id, UUID workspaceId, UUID projectId, String title, String content, Instant archivedAt) {
        static DocumentResponse from(Document document) {
            return new DocumentResponse(document.getId(), document.getWorkspaceId(), document.getProjectId(),
                    document.getTitle(), document.getContent(), document.getArchivedAt());
        }
    }
}
