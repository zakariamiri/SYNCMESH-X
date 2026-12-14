package org.sid.document_service.service;

import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.sid.document_service.access.WorkspaceAccessChecker;
import org.sid.document_service.access.WorkspaceAccessChecker.Action;
import org.sid.document_service.entity.Document;
import org.sid.document_service.entity.DocumentCollaborationChange;
import org.sid.document_service.entity.DocumentComment;
import org.sid.document_service.entity.DocumentRevision;
import org.sid.document_service.repository.DocumentCommentRepository;
import org.sid.document_service.repository.DocumentCollaborationChangeRepository;
import org.sid.document_service.repository.DocumentRepository;
import org.sid.document_service.repository.DocumentRevisionRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class DocumentService {

    private static final String COLLABORATION_PREFIX = "meshx-yjs:v1\n";
    private static final int MAX_YJS_BYTES = 1024 * 1024;
    private static final int MAX_CHECKPOINT_CHARS = 8 * 1024 * 1024;

    private final DocumentRepository repository;
    private final ObjectProvider<WorkspaceAccessChecker> accessCheckers;
    private final DocumentRevisionRepository revisions;
    private final DocumentCommentRepository comments;
    private final DocumentCollaborationChangeRepository collaborationChanges;

    public DocumentService(DocumentRepository repository, ObjectProvider<WorkspaceAccessChecker> accessCheckers,
                           DocumentRevisionRepository revisions, DocumentCommentRepository comments,
                           DocumentCollaborationChangeRepository collaborationChanges) {
        this.repository = repository;
        this.accessCheckers = accessCheckers;
        this.revisions = revisions;
        this.comments = comments;
        this.collaborationChanges = collaborationChanges;
    }

    public Document create(UUID userId, UUID workspaceId, UUID projectId, String title, String content) {
        if (workspaceId == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Espace obligatoire");
        requireAccess(userId, workspaceId, projectId, Action.CREATE);
        return repository.save(new Document(workspaceId, validTitle(title), content == null ? "" : content, projectId, userId));
    }

    @Transactional(readOnly = true)
    public Document read(UUID userId, UUID id) {
        return findAuthorized(userId, id, Action.READ);
    }

    @Transactional(readOnly = true)
    public boolean canEdit(UUID userId, Document document) {
        if (document.getArchivedAt() != null || repository.restriction(document.getId(), userId).isPresent()) {
            return false;
        }
        var checker = accessCheckers.getIfAvailable();
        return checker != null && checker.allows(userId, document.getWorkspaceId(), document.getProjectId(), Action.EDIT);
    }

    public Document edit(UUID userId, UUID id, String content) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        if (content == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contenu obligatoire");
        if (!Objects.equals(document.getContent(), content)) {
            revisions.save(new DocumentRevision(document, userId));
            document.edit(content);
        }
        return document;
    }

    public List<CollaborationChange> saveCollaboration(UUID userId, UUID id, long version, String content,
                                                      List<CollaborationEdit> edits) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        validateCollaborationContent(content);
        // A retry following a lost response must not create a second revision.
        if (document.getContent().equals(content)) return recentCollaborationChanges(id);
        if (document.getVersion() != version) throw new ResponseStatusException(HttpStatus.CONFLICT);
        var batch = edits == null ? List.<CollaborationEdit>of() : edits;
        if (batch.size() > 100 || batch.stream().anyMatch(edit -> edit == null || !edit.valid())
                || batch.stream().mapToLong(edit -> edit.added().length() + edit.removed().length()).sum() > 2L * MAX_YJS_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Historique de collaboration invalide");
        }
        revisions.save(new DocumentRevision(document, userId));
        document.edit(content);
        repository.flush();
        var now = Instant.now();
        collaborationChanges.saveAll(batch.stream().map(edit -> new DocumentCollaborationChange(id, userId, now,
                edit.added(), edit.removed(), edit.anchor().start(), edit.anchor().end())).toList());
        return recentCollaborationChanges(id);
    }

    @Transactional(readOnly = true)
    public List<CollaborationChange> collaborationHistory(UUID userId, UUID id) {
        findAuthorized(userId, id, Action.READ);
        return recentCollaborationChanges(id);
    }

    private List<CollaborationChange> recentCollaborationChanges(UUID id) {
        return collaborationChanges.findFirst100ByDocumentIdOrderByIdDesc(id).stream()
                .sorted(Comparator.comparingLong(DocumentCollaborationChange::getId))
                .map(change -> new CollaborationChange(change.getId().toString(), change.getAuthorId(), change.getCreatedAt(),
                        change.getAdded(), change.getRemoved(), new CollaborationAnchor(change.getAnchorStart(), change.getAnchorEnd())))
                .toList();
    }

    public record CollaborationAnchor(String start, String end) {}

    public record CollaborationEdit(String added, String removed, CollaborationAnchor anchor) {
        boolean valid() {
            return added != null && removed != null && (!added.isEmpty() || !removed.isEmpty())
                    && added.length() <= MAX_YJS_BYTES && removed.length() <= MAX_YJS_BYTES
                    && anchor != null && anchor.start() != null && !anchor.start().isBlank() && anchor.start().length() <= 256
                    && (anchor.end() == null || (!anchor.end().isBlank() && anchor.end().length() <= 256));
        }
    }

    public record CollaborationChange(String id, UUID authorId, Instant createdAt, String added, String removed,
                                      CollaborationAnchor anchor) {}

    private static void validateCollaborationContent(String content) {
        if (content != null && content.length() <= MAX_CHECKPOINT_CHARS && content.startsWith(COLLABORATION_PREFIX)) {
            int start = COLLABORATION_PREFIX.length();
            int end = content.indexOf('\n', start);
            int maxEncodedLength = 4 * ((MAX_YJS_BYTES + 2) / 3);
            if (end > start && end - start <= maxEncodedLength && end < content.length() - 1) {
                try {
                    if (Base64.getDecoder().decode(content.substring(start, end)).length <= MAX_YJS_BYTES) return;
                } catch (IllegalArgumentException ignored) {
                    // Invalid Base64 uses the same response as an invalid checkpoint envelope.
                }
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "État de collaboration invalide");
    }

    public Document rename(UUID userId, UUID id, String title) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        String normalized = validTitle(title);
        if (!normalized.equals(document.getTitle())) {
            revisions.save(new DocumentRevision(document, userId));
            document.rename(normalized);
        }
        return document;
    }

    public Document update(UUID userId, UUID id, long version, String title, String content) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        if (document.getVersion() != version) throw new ResponseStatusException(HttpStatus.CONFLICT);
        if (content == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contenu obligatoire");
        String normalized = validTitle(title);
        if (!normalized.equals(document.getTitle()) || !content.equals(document.getContent())) {
            revisions.save(new DocumentRevision(document, userId));
            document.rename(normalized);
            document.edit(content);
            repository.flush();
        }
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

    @Transactional(readOnly = true)
    public List<Summary> list(UUID userId, UUID workspaceId) {
        requireAccess(userId, workspaceId, null, Action.READ);
        var favorites = new HashSet<>(repository.favorites(userId));
        var blocked = new HashSet<>(repository.blockedDocuments(userId));
        var projectAccess = new HashMap<UUID, Boolean>();
        WorkspaceAccessChecker checker = accessCheckers.getObject();
        return repository.findByWorkspaceIdOrderByTitleAscIdAsc(workspaceId).stream()
                .filter(document -> !blocked.contains(document.getId()))
                .filter(document -> document.getProjectId() == null || projectAccess.computeIfAbsent(
                        document.getProjectId(), project -> checker.allows(userId, workspaceId, project, Action.READ)))
                .map(document -> new Summary(document.getId(), workspaceId, document.getProjectId(),
                        document.getTitle(), document.getArchivedAt(), favorites.contains(document.getId()),
                        document.getOwnerId(), document.getCreatedAt(), document.getUpdatedAt()))
                .toList();
    }

    public void favorite(UUID userId, UUID id, boolean favorite) {
        findAuthorized(userId, id, Action.READ);
        if (favorite) repository.addFavorite(id, userId);
        else repository.removeFavorite(id, userId);
    }

    @Transactional(readOnly = true)
    public List<MemberPermission> permissions(UUID userId, UUID id) {
        Document document = findAuthorized(userId, id, Action.SHARE);
        return accessCheckers.getObject().activeMembers(document.getWorkspaceId()).stream()
                .filter(member -> "MEMBER".equals(member.role()) || "VIEWER".equals(member.role()))
                .map(member -> new MemberPermission(member.userId(), member.displayName(), member.role(),
                        repository.restriction(id, member.userId()).map(Restriction::valueOf).orElse(Restriction.INHERIT)))
                .toList();
    }

    public void permission(UUID userId, UUID id, UUID memberId, Restriction restriction) {
        Document document = findAuthorized(userId, id, Action.SHARE);
        requireActive(document);
        if (restriction == null || accessCheckers.getObject().activeMembers(document.getWorkspaceId()).stream()
                .noneMatch(member -> member.userId().equals(memberId)
                        && ("MEMBER".equals(member.role()) || "VIEWER".equals(member.role())))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Membre ou permission invalide");
        }
        if (restriction == Restriction.INHERIT) repository.clearRestriction(id, memberId);
        else repository.setRestriction(id, memberId, restriction.name());
    }

    public enum Restriction { INHERIT, READ_ONLY, BLOCKED }
    public record MemberPermission(UUID userId, String displayName, String workspaceRole, Restriction restriction) {}

    @Transactional(readOnly = true)
    public List<DocumentRevision> history(UUID userId, UUID id) {
        findAuthorized(userId, id, Action.READ);
        return revisions.findFirst50ByDocumentIdOrderByCreatedAtDescIdDesc(id);
    }

    public Document restore(UUID userId, UUID id, UUID revisionId, long version) {
        Document document = findAuthorized(userId, id, Action.EDIT);
        requireActive(document);
        if (document.getVersion() != version) throw new ResponseStatusException(HttpStatus.CONFLICT);
        var revision = revisions.findByIdAndDocumentId(revisionId, id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (document.getTitle().equals(revision.getTitle()) && document.getContent().equals(revision.getContent())) {
            return document;
        }
        revisions.save(new DocumentRevision(document, userId));
        document.rename(revision.getTitle());
        document.edit(revision.getContent());
        repository.flush();
        return document;
    }

    @Transactional(readOnly = true)
    public List<DocumentComment> comments(UUID userId, UUID id) {
        findAuthorized(userId, id, Action.READ);
        return comments.findByDocumentIdOrderByCreatedAtAscIdAsc(id);
    }

    public DocumentComment comment(UUID userId, UUID id, UUID parentId, String body) {
        requireActive(findAuthorized(userId, id, Action.EDIT));
        if (body == null || body.isBlank() || body.strip().length() > 4000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Commentaire invalide");
        }
        if (parentId != null) {
            var parent = findComment(id, parentId);
            if (parent.getParentId() != null || parent.getResolvedAt() != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Fil indisponible");
            }
        }
        return comments.save(new DocumentComment(id, parentId, userId, body.strip()));
    }

    public DocumentComment resolve(UUID userId, UUID id, UUID commentId) {
        requireActive(findAuthorized(userId, id, Action.EDIT));
        var comment = findComment(id, commentId);
        if (comment.getParentId() != null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fil obligatoire");
        comment.resolve();
        return comment;
    }

    private DocumentComment findComment(UUID id, UUID commentId) {
        return comments.findByIdAndDocumentId(commentId, id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public record Summary(UUID id, UUID workspaceId, UUID projectId, String title, Instant archivedAt,
                          boolean favorite, UUID ownerId, Instant createdAt, Instant updatedAt) {}

    private Document findAuthorized(UUID userId, UUID id, Action action) {
        Document document = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        requireAccess(userId, document.getWorkspaceId(), document.getProjectId(), action);
        if (action != Action.SHARE) {
            String restriction = repository.restriction(id, userId).orElse("");
            if ("BLOCKED".equals(restriction) || ("READ_ONLY".equals(restriction) && action != Action.READ)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            }
        }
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
