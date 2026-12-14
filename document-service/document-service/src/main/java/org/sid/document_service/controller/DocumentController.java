package org.sid.document_service.controller;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.sid.document_service.entity.Document;
import org.sid.document_service.entity.DocumentComment;
import org.sid.document_service.entity.DocumentRevision;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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
        UUID actor = userId(user);
        Document document = service.read(actor, id);
        return DocumentResponse.from(document, service.canEdit(actor, document));
    }

    @GetMapping
    public List<DocumentService.Summary> list(@AuthenticationPrincipal Jwt user, @RequestParam UUID workspaceId) {
        return service.list(userId(user), workspaceId);
    }

    @PutMapping("/{id}/favorite")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void favorite(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody FavoriteRequest request) {
        service.favorite(userId(user), id, request.favorite());
    }

    @GetMapping("/{id}/versions")
    public List<DocumentRevision> history(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return service.history(userId(user), id);
    }

    @GetMapping("/{id}/permissions")
    public List<DocumentService.MemberPermission> permissions(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return service.permissions(userId(user), id);
    }

    @PutMapping("/{id}/permissions/{memberId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void permission(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @PathVariable UUID memberId,
                           @RequestBody PermissionRequest request) {
        service.permission(userId(user), id, memberId, request.restriction());
    }

    @PostMapping("/{id}/versions/{revisionId}/restore")
    public DocumentResponse restore(@AuthenticationPrincipal Jwt user, @PathVariable UUID id,
                                    @PathVariable UUID revisionId, @RequestBody RestoreRequest request) {
        if (request.version() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Version obligatoire");
        }
        return DocumentResponse.from(service.restore(userId(user), id, revisionId, request.version()));
    }

    @GetMapping("/{id}/comments")
    public List<DocumentComment> comments(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return service.comments(userId(user), id);
    }

    @PostMapping("/{id}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentComment comment(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody CommentRequest request) {
        return service.comment(userId(user), id, request.parentId(), request.body());
    }

    @PostMapping("/{id}/comments/{commentId}/resolve")
    public DocumentComment resolve(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @PathVariable UUID commentId) {
        return service.resolve(userId(user), id, commentId);
    }

    @PatchMapping("/{id}/content")
    public DocumentResponse edit(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody ContentRequest request) {
        return DocumentResponse.from(service.edit(userId(user), id, request.content()));
    }

    @PatchMapping("/{id}/collaboration")
    public List<DocumentService.CollaborationChange> saveCollaboration(@AuthenticationPrincipal Jwt user, @PathVariable UUID id,
                                                                       @RequestBody CollaborationRequest request) {
        if (request.version() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Version obligatoire");
        }
        return service.saveCollaboration(userId(user), id, request.version(), request.content(), request.changes());
    }

    @GetMapping("/{id}/collaboration/changes")
    public List<DocumentService.CollaborationChange> collaborationHistory(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return service.collaborationHistory(userId(user), id);
    }

    @PatchMapping("/{id}")
    public DocumentResponse update(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestBody UpdateRequest request) {
        if (request.version() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Version obligatoire");
        }
        return DocumentResponse.from(service.update(userId(user), id, request.version(), request.title(), request.content()));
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
    public record CollaborationRequest(Long version, String content, List<DocumentService.CollaborationEdit> changes) {}
    public record UpdateRequest(Long version, String title, String content) {}
    public record RestoreRequest(Long version) {}
    public record TitleRequest(String title) {}
    public record MoveRequest(UUID projectId) {}
    public record FavoriteRequest(boolean favorite) {}
    public record PermissionRequest(DocumentService.Restriction restriction) {}
    public record CommentRequest(UUID parentId, String body) {}

    public record DocumentResponse(UUID id, UUID workspaceId, UUID projectId, String title, String content,
                                   Instant archivedAt, long version, UUID ownerId, Instant createdAt, Instant updatedAt,
                                   Boolean canEdit) {
        static DocumentResponse from(Document document) {
            return from(document, null);
        }

        static DocumentResponse from(Document document, Boolean canEdit) {
            return new DocumentResponse(document.getId(), document.getWorkspaceId(), document.getProjectId(),
                    document.getTitle(), document.getContent(), document.getArchivedAt(), document.getVersion(),
                    document.getOwnerId(), document.getCreatedAt(), document.getUpdatedAt(), canEdit);
        }
    }
}
