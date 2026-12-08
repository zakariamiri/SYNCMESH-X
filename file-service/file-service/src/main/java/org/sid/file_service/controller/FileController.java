package org.sid.file_service.controller;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.sid.file_service.repository.FileMetadataRepository.FileShare;
import org.sid.file_service.service.FileStorageService;
import org.sid.file_service.service.FileStorageService.UploadResult;
import org.sid.file_service.service.FileStorageService.TrashEntry;
import org.springframework.core.io.InputStreamResource;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class FileController {
    private final FileStorageService storage;

    public FileController(FileStorageService storage) {
        this.storage = storage;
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
        var file = storage.download(owner(user), id);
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
