package org.sid.document_service;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.sid.document_service.access.WorkspaceAccessChecker;
import org.sid.document_service.access.WorkspaceAccessChecker.Action;
import org.sid.document_service.entity.Document;
import org.sid.document_service.repository.DocumentRepository;
import org.sid.document_service.service.DocumentService;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class DocumentCreationAccessTest {
    private final UUID userId = UUID.randomUUID();
    private final UUID workspaceId = UUID.randomUUID();
    private final DocumentRepository repository = mock(DocumentRepository.class);

    @Test
    void savesTitleAndContentWhenAuthorized() {
        var service = serviceWith((user, workspace, project, action) ->
                userId.equals(user) && workspaceId.equals(workspace) && project == null && action == Action.CREATE);
        when(repository.save(any(Document.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Document saved = service.create(userId, workspaceId, null, " Rapport PFA ", "Contenu à conserver.");

        assertEquals(workspaceId, saved.getWorkspaceId());
        assertEquals("Rapport PFA", saved.getTitle());
        assertEquals("Contenu à conserver.", saved.getContent());
        verify(repository).save(saved);
    }

    @Test
    void doesNotSaveWhenDenied() {
        var service = serviceWith((user, workspace, project, action) -> false);

        var error = assertThrows(ResponseStatusException.class,
                () -> service.create(userId, workspaceId, null, "Rapport PFA", "Contenu"));

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        verifyNoInteractions(repository);
    }

    @Test
    void doesNotSaveWithoutAnAccessChecker() {
        var service = serviceWith(null);

        var error = assertThrows(ResponseStatusException.class,
                () -> service.create(userId, workspaceId, null, "Rapport PFA", "Contenu"));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        verifyNoInteractions(repository);
    }

    @Test
    void reportsEditAccessOnlyWhenTheWorkspaceAllowsItAndTheDocumentDoesNotRestrictIt() {
        var service = serviceWith((user, workspace, project, action) ->
                userId.equals(user) && workspaceId.equals(workspace) && action == Action.EDIT);
        var document = mock(Document.class);
        var id = UUID.randomUUID();
        when(document.getId()).thenReturn(id);
        when(document.getWorkspaceId()).thenReturn(workspaceId);
        when(repository.restriction(id, userId)).thenReturn(Optional.empty(), Optional.of("READ_ONLY"));

        assertTrue(service.canEdit(userId, document));
        assertFalse(service.canEdit(userId, document));
    }

    private DocumentService serviceWith(WorkspaceAccessChecker checker) {
        var beans = new StaticListableBeanFactory();
        if (checker != null) beans.addBean("accessChecker", checker);
        return new DocumentService(repository, beans.getBeanProvider(WorkspaceAccessChecker.class),
                mock(org.sid.document_service.repository.DocumentRevisionRepository.class),
                mock(org.sid.document_service.repository.DocumentCommentRepository.class),
                mock(org.sid.document_service.repository.DocumentCollaborationChangeRepository.class));
    }
}
