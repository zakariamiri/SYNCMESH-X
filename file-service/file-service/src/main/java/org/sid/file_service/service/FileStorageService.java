package org.sid.file_service.service;

import io.minio.GetObjectArgs;
import io.minio.GetObjectResponse;
import io.minio.GetBucketVersioningArgs;
import io.minio.ListObjectsArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.StatObjectArgs;
import io.minio.errors.ErrorResponseException;
import io.minio.errors.MinioException;
import io.minio.messages.VersioningConfiguration.Status;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.sid.file_service.repository.FileMetadataRepository;
import org.sid.file_service.repository.FileMetadataRepository.FileShare;

@Service
public class FileStorageService {
    private static final String FILENAME_METADATA = "original-filename";
    private static final String FILENAME_HEADER = "x-amz-meta-" + FILENAME_METADATA;
    private static final String TRASH_PREFIX = ".trash/";
    private static final Pattern FILE_KEY = Pattern.compile(
            "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

    private final ObjectProvider<MinioClient> clients;
    private final ObjectProvider<FileMetadataRepository> metadataRepository;
    private final String bucket;

    public FileStorageService(ObjectProvider<MinioClient> clients,
            ObjectProvider<FileMetadataRepository> metadataRepository, @Value("${minio.bucket}") String bucket) {
        this.clients = clients;
        this.metadataRepository = metadataRepository;
        this.bucket = bucket;
    }

    public UploadResult upload(UUID owner, MultipartFile file) {
        return upload(owner, null, file);
    }

    public UploadResult upload(UUID owner, UUID projectId, MultipartFile file) {
        if (file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File is empty");
        }

        FileMetadataRepository repository = metadata();
        MinioClient client = client();
        UUID id = UUID.randomUUID();
        long size = file.getSize();
        String filename = safeFilename(file.getOriginalFilename(), id.toString());
        String encodedFilename = Base64.getEncoder().encodeToString(filename.getBytes(StandardCharsets.UTF_8));
        try (InputStream input = file.getInputStream()) {
            client.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(id.toString())
                    .stream(input, size, -1L)
                    .contentType("application/octet-stream")
                    .userMetadata(Map.of(FILENAME_METADATA, encodedFilename))
                    .build());
        } catch (IOException | MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "File storage rejected or failed the upload", exception);
        }

        try {
            if (projectId == null) {
                repository.insert(id, owner, bucket, filename, size);
            } else {
                repository.insertProject(id, owner, projectId, bucket, filename, size);
            }
        } catch (DataAccessException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "File content stored, but metadata persistence failed for " + id, exception);
        }
        return new UploadResult(id, filename, size, null, false);
    }

    public List<UploadResult> list(UUID owner) {
        return listFiles(metadata().accessibleFiles(owner, bucket));
    }

    public List<UploadResult> listProject(UUID owner, UUID projectId) {
        return listFiles(metadata().projectFiles(owner, projectId, bucket));
    }

    private List<UploadResult> listFiles(List<FileMetadataRepository.AccessibleFile> accessible) {
        MinioClient client = client();
        List<UploadResult> files = new ArrayList<>();

        try {
            Set<String> trashed = trashedKeys(client);
            for (var file : accessible) {
                String key = file.id().toString();
                if (trashed.contains(key)) {
                    continue;
                }

                try {
                    var metadata = client.statObject(StatObjectArgs.builder().bucket(bucket).object(key).build());
                    files.add(new UploadResult(file.id(),
                            file.filename() == null ? decodeFilename(metadata.headers().get(FILENAME_HEADER), key) : file.filename(), metadata.size(),
                            metadata.lastModified().toInstant(), file.shared()));
                } catch (ErrorResponseException exception) {
                    if (!isMissingObject(exception)) {
                        throw exception;
                    }
                }
            }
            return files;
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not list stored files", exception);
        }
    }

    public Download download(UUID owner, UUID id) {
        if (!metadata().canRead(id, owner, bucket)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
        }
        return readFile(id);
    }

    public Download downloadProject(UUID projectId, UUID id) {
        String filename = metadata().projectFilename(id, projectId, bucket);
        if (filename == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
        }
        return new Download(filename, readFile(id).stream());
    }

    private Download readFile(UUID id) {
        String key = id.toString();
        MinioClient client = client();
        try {
            if (exists(client, TRASH_PREFIX + key)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
            }
            GetObjectResponse object = client.getObject(GetObjectArgs.builder().bucket(bucket).object(key).build());
            String filename = decodeFilename(object.headers().get(FILENAME_HEADER), key);
            return new Download(filename, object);
        } catch (ErrorResponseException exception) {
            if (isMissingObject(exception)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found", exception);
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not download stored file", exception);
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not download stored file", exception);
        }
    }

    public List<FileShare> shares(UUID owner, UUID id) {
        requireOwner(owner, id);
        return metadata().shares(id, owner);
    }

    public synchronized void share(UUID owner, UUID id, UUID recipient) {
        requireOwner(owner, id);
        if (owner.equals(recipient)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The recipient must be a different user");
        }
        MinioClient client = client();
        String key = id.toString();
        try {
            if (exists(client, TRASH_PREFIX + key) || !exists(client, key)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
            }
            metadata().share(id, owner, recipient);
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown recipient", exception);
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not verify the stored file", exception);
        }
    }

    public void revokeShare(UUID owner, UUID id, UUID recipient) {
        requireOwner(owner, id);
        metadata().revoke(id, owner, recipient);
    }

    public synchronized void moveToTrash(UUID owner, UUID id) {
        requireOwner(owner, id);
        trashFile(id);
    }

    private void trashFile(UUID id) {
        MinioClient client = client();
        String key = id.toString();
        try {
            if (exists(client, TRASH_PREFIX + key)) {
                return;
            }
            if (!exists(client, key)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
            }

            byte[] marker = Instant.now().toString().getBytes(StandardCharsets.UTF_8);
            client.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(TRASH_PREFIX + key)
                    .data(marker, marker.length)
                    .contentType("text/plain")
                    .build());
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not move file to trash", exception);
        }
    }

    public List<TrashEntry> listTrash(UUID owner) {
        return trashEntries(new HashSet<>(metadata().ownedKeys(owner, bucket)), Map.of());
    }

    public List<TrashEntry> listProjectTrash(UUID owner, UUID project) {
        Map<String, String> filenames = new java.util.HashMap<>();
        for (var file : metadata().projectFiles(owner, project, bucket)) {
            if (!file.shared()) {
                filenames.put(file.id().toString(), file.filename());
            }
        }
        return trashEntries(filenames.keySet(), filenames);
    }

    private List<TrashEntry> trashEntries(Set<String> owned, Map<String, String> filenames) {
        MinioClient client = client();
        List<TrashEntry> entries = new ArrayList<>();
        try {
            for (var result : client.listObjects(trashObjects())) {
                var marker = result.get();
                String key = marker.objectName().substring(TRASH_PREFIX.length());
                if (!FILE_KEY.matcher(key).matches() || !owned.contains(key)) continue;

                String filename = key;
                Long size = null;
                try {
                    var metadata = client.statObject(StatObjectArgs.builder().bucket(bucket).object(key).build());
                    filename = decodeFilename(metadata.headers().get(FILENAME_HEADER), key);
                    size = metadata.size();
                } catch (ErrorResponseException exception) {
                    if (!isMissingObject(exception)) throw exception;
                }
                entries.add(new TrashEntry(UUID.fromString(key), filenames.getOrDefault(key, filename), size, marker.lastModified().toInstant()));
            }
            entries.sort(Comparator.comparing(TrashEntry::deletedAt).reversed());
            return entries;
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not list the trash", exception);
        }
    }

    public synchronized void restore(UUID owner, UUID id) {
        requireOwner(owner, id);
        restoreFile(id);
    }

    private void restoreFile(UUID id) {
        MinioClient client = client();
        String key = id.toString();
        try {
            if (!exists(client, key)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
            }
            remove(client, TRASH_PREFIX + key);
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not restore the file", exception);
        }
    }

    public synchronized void purge(UUID owner, UUID id) {
        requireOwner(owner, id);
        MinioClient client = client();
        String key = id.toString();
        String marker = TRASH_PREFIX + key;
        try {
            if (!exists(client, marker)) {
                if (exists(client, key)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "File must be in the trash");
                }
                return;
            }
            var status = client.getBucketVersioning(GetBucketVersioningArgs.builder().bucket(bucket).build()).status();
            if (status != null && status != Status.OFF) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Permanent deletion requires an unversioned bucket");
            }
            remove(client, key);
            remove(client, marker);
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not permanently delete the file", exception);
        }
    }

    public synchronized void trashProjectFile(UUID owner, UUID project, UUID id) {
        requireProjectOwner(owner, project, id);
        trashFile(id);
    }

    public synchronized void restoreProjectFile(UUID owner, UUID project, UUID id) {
        requireProjectOwner(owner, project, id);
        restoreFile(id);
    }

    public synchronized void renameProjectFile(UUID owner, UUID project, UUID id, String filename) {
        requireProjectOwner(owner, project, id);
        String name = safeFilename(filename, "");
        if (name.isBlank() || name.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid filename");
        }
        try {
            if (exists(client(), TRASH_PREFIX + id) || !exists(client(), id.toString())) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
            }
        } catch (MinioException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not verify the stored file", exception);
        }
        metadata().renameProjectFile(id, owner, project, bucket, name);
    }

    private void requireProjectOwner(UUID owner, UUID project, UUID id) {
        if (!metadata().ownsProjectFile(id, owner, project, bucket)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
        }
    }

    private void remove(MinioClient client, String key) throws MinioException {
        client.removeObject(RemoveObjectArgs.builder().bucket(bucket).object(key).build());
    }

    private ListObjectsArgs trashObjects() {
        return ListObjectsArgs.builder().bucket(bucket).prefix(TRASH_PREFIX).recursive(true).build();
    }

    private Set<String> trashedKeys(MinioClient client) throws MinioException {
        Set<String> trashed = new HashSet<>();
        for (var result : client.listObjects(trashObjects())) {
            trashed.add(result.get().objectName().substring(TRASH_PREFIX.length()));
        }
        return trashed;
    }

    private boolean exists(MinioClient client, String objectKey) throws MinioException {
        try {
            client.statObject(StatObjectArgs.builder().bucket(bucket).object(objectKey).build());
            return true;
        } catch (ErrorResponseException exception) {
            if (isMissingObject(exception)) {
                return false;
            }
            throw exception;
        }
    }

    private MinioClient client() {
        MinioClient client = clients.getIfAvailable();
        if (client == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "File storage is not configured");
        }
        return client;
    }

    private FileMetadataRepository metadata() {
        FileMetadataRepository repository = metadataRepository.getIfAvailable();
        if (repository == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "File ownership storage is not configured");
        }
        return repository;
    }

    private void requireOwner(UUID owner, UUID id) {
        if (!metadata().isOwned(id, owner, bucket)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found");
        }
    }

    private static boolean isMissingObject(ErrorResponseException exception) {
        return "NoSuchKey".equals(exception.errorResponse().code());
    }

    private static String decodeFilename(String encoded, String fallback) {
        if (encoded == null) {
            return fallback;
        }
        try {
            return safeFilename(new String(Base64.getDecoder().decode(encoded), StandardCharsets.UTF_8), fallback);
        } catch (IllegalArgumentException exception) {
            return fallback;
        }
    }

    private static String safeFilename(String filename, String fallback) {
        if (filename == null) {
            return fallback;
        }
        int separator = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
        String name = filename.substring(separator + 1).replaceAll("\\p{Cntrl}", "").strip();
        return name.isBlank() || name.equals(".") || name.equals("..") ? fallback : name;
    }

    public record UploadResult(UUID id, String originalFilename, long size, Instant modifiedAt, boolean shared) {
    }

    public record TrashEntry(UUID id, String originalFilename, Long size, Instant deletedAt) {
    }

    public record Download(String filename, InputStream stream) {
    }
}
