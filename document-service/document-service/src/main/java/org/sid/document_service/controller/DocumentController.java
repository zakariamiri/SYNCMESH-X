package org.sid.document_service.controller;

import java.util.UUID;

import org.sid.document_service.service.DocumentService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentService service;
    private final UUID testUserId;
    private final UUID testWorkspaceId;

    public DocumentController(
            DocumentService service,
            @Value("${DOCUMENT_TEST_USER_ID:}") UUID testUserId,
            @Value("${DOCUMENT_TEST_WORKSPACE_ID:}") UUID testWorkspaceId) {
        this.service = service;
        this.testUserId = testUserId;
        this.testWorkspaceId = testWorkspaceId;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedDocument create(
            @AuthenticationPrincipal Jwt user,
            @RequestBody CreateDocumentRequest request) {

        if (testUserId == null || testWorkspaceId == null || user == null
                || !testUserId.toString().equalsIgnoreCase(user.getSubject())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }

        String title = request.title();
        if (title == null || title.isBlank() || title.strip().length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Titre invalide");
        }

        var document = service.create(testWorkspaceId, title);
        return new CreatedDocument(document.getId(), document.getWorkspaceId(), document.getTitle());
    }

    public record CreateDocumentRequest(String title) {}

    public record CreatedDocument(UUID id, UUID workspaceId, String title) {}
}