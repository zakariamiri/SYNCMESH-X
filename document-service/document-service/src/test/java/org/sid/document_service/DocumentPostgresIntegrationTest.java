package org.sid.document_service;

import java.util.List;
import java.util.UUID;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.sid.document_service.access.RemoteWorkspaceAccessChecker;
import org.sid.document_service.access.WorkspaceAccessChecker.Action;
import org.sid.document_service.entity.Document;
import org.sid.document_service.entity.DocumentComment;
import org.sid.document_service.entity.DocumentRevision;
import org.sid.document_service.repository.DocumentCommentRepository;
import org.sid.document_service.repository.DocumentRepository;
import org.sid.document_service.repository.DocumentRevisionRepository;
import org.sid.document_service.service.DocumentService;
import org.sid.document_service.service.DocumentService.CollaborationAnchor;
import org.sid.document_service.service.DocumentService.CollaborationEdit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@EnabledIfEnvironmentVariable(named = "DOCUMENT_IT_JDBC_URL", matches = ".+")
@SpringBootTest(properties = {
        "spring.datasource.url=${DOCUMENT_IT_JDBC_URL}",
        "spring.datasource.username=${DOCUMENT_IT_DB_USER}",
        "spring.datasource.password=${DOCUMENT_IT_DB_PASSWORD}",
        "spring.cloud.config.enabled=false", "eureka.client.enabled=false"
})
@Transactional
class DocumentPostgresIntegrationTest {
    @Autowired DocumentRepository documents;
    @Autowired DocumentCommentRepository comments;
    @Autowired DocumentRevisionRepository revisions;
    @Autowired DocumentService service;
    @MockitoBean RemoteWorkspaceAccessChecker workspaceAccess;
    @PersistenceContext EntityManager entityManager;

    @Test
    void persistsReviewAndPermissionsForTheDocument() {
        var user = UUID.randomUUID();
        var document = documents.saveAndFlush(new Document(UUID.randomUUID(), "BF04", "Première version", null));
        var id = document.getId();
        comments.save(new DocumentComment(id, null, user, "À relire"));
        revisions.save(new DocumentRevision(document, user));
        documents.addFavorite(id, user);
        documents.setRestriction(id, user, "READ_ONLY");
        entityManager.flush();
        entityManager.clear();

        assertEquals("Première version", documents.findById(id).orElseThrow().getContent());
        assertEquals("À relire", comments.findByDocumentIdOrderByCreatedAtAscIdAsc(id).get(0).getBody());
        assertEquals("BF04", revisions.findFirst50ByDocumentIdOrderByCreatedAtDescIdDesc(id).get(0).getTitle());
        assertEquals(java.util.List.of(id), documents.favorites(user));
        assertEquals("READ_ONLY", documents.restriction(id, user).orElseThrow());
    }

    @Test
    void maintainsCreationAndModificationTimestamps() {
        var id = documents.saveAndFlush(new Document(UUID.randomUUID(), "Document daté")).getId();
        entityManager.clear();
        var document = documents.findById(id).orElseThrow();
        var createdAt = document.getCreatedAt();
        assertNotNull(createdAt);
        assertEquals(createdAt, document.getUpdatedAt());

        document.rename("Document renommé");
        entityManager.flush();
        entityManager.clear();

        var updated = documents.findById(id).orElseThrow();
        assertEquals(createdAt, updated.getCreatedAt());
        assertNotNull(updated.getUpdatedAt());
        assertFalse(updated.getUpdatedAt().isBefore(createdAt));
    }

    @Test
    void savesACollaborationSnapshotOnceWithoutChangingTheTitle() {
        var user = UUID.randomUUID();
        var workspace = UUID.randomUUID();
        var document = documents.saveAndFlush(new Document(workspace, "Rapport PFA", "Première version", null));
        var id = document.getId();
        var version = document.getVersion();
        var content = "meshx-yjs:v1\nAAA=\n<p>Première version et ajout hors ligne</p>";
        when(workspaceAccess.allows(user, workspace, null, Action.EDIT)).thenReturn(true);
        when(workspaceAccess.allows(user, workspace, null, Action.READ)).thenReturn(true);
        var changes = List.of(new CollaborationEdit(" et ajout hors ligne", "", new CollaborationAnchor("AAA=", "AAE=")));

        service.saveCollaboration(user, id, version, content, changes);
        entityManager.clear();
        service.saveCollaboration(user, id, version, content, changes);

        var saved = documents.findById(id).orElseThrow();
        assertEquals(content, saved.getContent());
        assertEquals("Rapport PFA", saved.getTitle());
        assertEquals(version + 1, saved.getVersion());
        var history = revisions.findFirst50ByDocumentIdOrderByCreatedAtDescIdDesc(id);
        assertEquals(1, history.size());
        assertEquals("Première version", history.get(0).getContent());
        var collaborationHistory = service.collaborationHistory(user, id);
        assertEquals(1, collaborationHistory.size());
        assertEquals(user, collaborationHistory.get(0).authorId());
        assertEquals(changes.get(0).anchor(), collaborationHistory.get(0).anchor());
        assertEquals(changes.get(0).added(), collaborationHistory.get(0).added());
        var conflict = assertThrows(ResponseStatusException.class, () -> service.saveCollaboration(user, id, version,
                "meshx-yjs:v1\nAAA=\n<p>Autre modification</p>", changes));
        assertEquals(HttpStatus.CONFLICT, conflict.getStatusCode());
    }

    @Test
    void refusesToPersistForAReadOnlyCollaborator() {
        var user = UUID.randomUUID();
        var workspace = UUID.randomUUID();
        var document = documents.saveAndFlush(new Document(workspace, "Rapport PFA", "Première version", null));
        when(workspaceAccess.allows(user, workspace, null, Action.EDIT)).thenReturn(true);
        documents.setRestriction(document.getId(), user, "READ_ONLY");

        var denied = assertThrows(ResponseStatusException.class, () -> service.saveCollaboration(user,
                document.getId(), document.getVersion(), "meshx-yjs:v1\nAAA=\n<p>Modification refusée</p>", List.of()));

        assertEquals(HttpStatus.FORBIDDEN, denied.getStatusCode());
        assertEquals("Première version", document.getContent());
    }
}
