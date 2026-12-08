package org.sid.file_service.controller;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.sid.file_service.repository.FileMetadataRepository.FileShare;
import org.sid.file_service.service.FileStorageService;
import org.sid.file_service.service.FileStorageService.UploadResult;
import org.sid.file_service.service.FileStorageService.TrashEntry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class FileController {
    private final FileStorageService storage;

    private final RestClient projects;

    public FileController(FileStorageService storage,
            @Value("${PROJECT_SERVICE_URL:http://localhost:8085}") String projectServiceUrl) {
        this.storage = storage;
        var requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(3000);
        requestFactory.setReadTimeout(5000);
        this.projects = RestClient.builder().baseUrl(projectServiceUrl).requestFactory(requestFactory).build();
    }

    @GetMapping("/files/projects/{workspaceId}/{projectId}")
    public List<UploadResult> projectFiles(@AuthenticationPrincipal Jwt user,
            @PathVariable UUID workspaceId, @PathVariable UUID projectId) {
        requireProject(user, workspaceId, projectId);
        return storage.listProject(owner(user), projectId);
    }

    @PostMapping(path = "/files/projects/{workspaceId}/{projectId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public UploadResult uploadProjectFile(@AuthenticationPrincipal Jwt user, @PathVariable UUID workspaceId,
            @PathVariable UUID projectId, @RequestParam("file") MultipartFile file) {
        requireActiveProject(user, workspaceId, projectId);
        return storage.upload(owner(user), projectId, file);
    }

    @GetMapping("/files/projects/{workspaceId}/{projectId}/{id}")
    public ResponseEntity<InputStreamResource> downloadProjectFile(@AuthenticationPrincipal Jwt user,
            @PathVariable UUID workspaceId, @PathVariable UUID projectId, @PathVariable UUID id) {
        requireProject(user, workspaceId, projectId);
        return attachment(storage.downloadProject(projectId, id));
    }

    @GetMapping("/files/projects/{workspaceId}/{projectId}/trash")
    public List<TrashEntry> projectTrash(@AuthenticationPrincipal Jwt user,
            @PathVariable UUID workspaceId, @PathVariable UUID projectId) {
        requireProject(user, workspaceId, projectId);
        return storage.listProjectTrash(owner(user), projectId);
    }

    @PatchMapping("/files/projects/{workspaceId}/{projectId}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void renameProjectFile(@AuthenticationPrincipal Jwt user, @PathVariable UUID workspaceId,
            @PathVariable UUID projectId, @PathVariable UUID id, @RequestParam String filename) {
        requireActiveProject(user, workspaceId, projectId);
        storage.renameProjectFile(owner(user), projectId, id, filename);
    }

    @DeleteMapping("/files/projects/{workspaceId}/{projectId}/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void trashProjectFile(@AuthenticationPrincipal Jwt user, @PathVariable UUID workspaceId,
            @PathVariable UUID projectId, @PathVariable UUID id) {
        requireActiveProject(user, workspaceId, projectId);
        storage.trashProjectFile(owner(user), projectId, id);
    }

    @PostMapping("/files/projects/{workspaceId}/{projectId}/trash/{id}/restore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void restoreProjectFile(@AuthenticationPrincipal Jwt user, @PathVariable UUID workspaceId,
            @PathVariable UUID projectId, @PathVariable UUID id) {
        requireActiveProject(user, workspaceId, projectId);
        storage.restoreProjectFile(owner(user), projectId, id);
    }

    private void requireActiveProject(Jwt user, UUID workspaceId, UUID projectId) {
        if (!"ACTIVE".equals(requireProject(user, workspaceId, projectId).status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Project is not active");
        }
    }

    private ProjectAccess requireProject(Jwt user, UUID workspaceId, UUID projectId) {
        try {
            var project = projects.get().uri("/api/workspaces/{workspaceId}/projects/{projectId}", workspaceId, projectId)
                    .headers(headers -> headers.setBearerAuth(user.getTokenValue()))
                    .retrieve().body(ProjectAccess.class);
            if (project == null || project.status() == null) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Project access could not be verified");
            }
            return project;
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 401 || status == 403 || status == 404) {
                throw new ResponseStatusException(exception.getStatusCode(), "Project access denied");
            }
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Project access could not be verified", exception);
        } catch (RestClientException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Project access could not be verified", exception);
        }
    }

    private record ProjectAccess(String status) {
    }

    @PostMapping(path = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public UploadResult upload(@AuthenticationPrincipal Jwt user, @RequestParam("file") MultipartFile file) {
        return storage.upload(owner(user), file);
    }

    @GetMapping("/files")
    public List<UploadResult> list(@AuthenticationPrincipal Jwt user) {
        return storage.list(owner(user));
    }

    @DeleteMapping("/files/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        storage.moveToTrash(owner(user), id);
    }

    @GetMapping("/files/trash")
    public List<TrashEntry> listTrash(@AuthenticationPrincipal Jwt user) {
        return storage.listTrash(owner(user));
    }

    @PostMapping("/files/trash/{id}/restore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void restore(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        storage.restore(owner(user), id);
    }

    @DeleteMapping("/files/trash/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purge(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        storage.purge(owner(user), id);
    }

    @GetMapping("/files/{id}/shares")
    public List<FileShare> shares(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return storage.shares(owner(user), id);
    }

    @PostMapping("/files/{id}/shares")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void share(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @RequestParam UUID recipientId) {
        storage.share(owner(user), id, recipientId);
    }

    @DeleteMapping("/files/{id}/shares/{recipientId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeShare(
            @AuthenticationPrincipal Jwt user, @PathVariable UUID id, @PathVariable UUID recipientId) {
        storage.revokeShare(owner(user), id, recipientId);
    }

    @GetMapping("/files/{id}")
    public ResponseEntity<InputStreamResource> download(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
        return attachment(storage.download(owner(user), id));
    }

    private ResponseEntity<InputStreamResource> attachment(FileStorageService.Download file) {
        String attachment = ContentDisposition.attachment()
                .filename(file.filename(), StandardCharsets.UTF_8)
                .build().toString();

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment)
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(new InputStreamResource(file.stream()));
    }

    private static UUID owner(Jwt user) {
        return UUID.fromString(user.getSubject());
    }
}
