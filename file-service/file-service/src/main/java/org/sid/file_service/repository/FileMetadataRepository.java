package org.sid.file_service.repository;

import java.util.List;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
@Profile("!standalone")
@Transactional
public class FileMetadataRepository {
    private final JdbcTemplate jdbc;

    public FileMetadataRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(UUID id, UUID ownerId, String bucket, String filename, long size) {
        setOwner(ownerId);
        jdbc.update("""
                INSERT INTO file_schema.file_metadata (id, owner_id, bucket, object_key, original_filename, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?)
                """, id, ownerId, bucket, id.toString(), filename, size);
    }

    public List<String> ownedKeys(UUID ownerId, String bucket) {
        setOwner(ownerId);
        return jdbc.query("""
                SELECT id FROM file_schema.file_metadata WHERE owner_id = ? AND bucket = ?
                """, (row, index) -> row.getObject("id", UUID.class).toString(), ownerId, bucket);
    }

    public boolean isOwned(UUID id, UUID ownerId, String bucket) {
        setOwner(ownerId);
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM file_schema.file_metadata WHERE id = ? AND owner_id = ? AND bucket = ?)
                """, Boolean.class, id, ownerId, bucket));
    }

    public List<AccessibleFile> accessibleFiles(UUID userId, String bucket) {
        setOwner(userId);
        return jdbc.query("""
                SELECT id, owner_id <> ? AS shared
                FROM file_schema.file_metadata AS file
                WHERE bucket = ? AND (owner_id = ? OR EXISTS (
                    SELECT 1 FROM file_schema.file_shares AS share
                    WHERE share.file_id = file.id AND share.recipient_id = ?
                ))
                """, (row, index) -> new AccessibleFile(row.getObject("id", UUID.class), row.getBoolean("shared")),
                userId, bucket, userId, userId);
    }

    public boolean canRead(UUID id, UUID userId, String bucket) {
        setOwner(userId);
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM file_schema.file_metadata AS file
                    WHERE id = ? AND bucket = ? AND (owner_id = ? OR EXISTS (
                        SELECT 1 FROM file_schema.file_shares AS share
                        WHERE share.file_id = file.id AND share.recipient_id = ?
                    ))
                )
                """, Boolean.class, id, bucket, userId, userId));
    }

    public List<FileShare> shares(UUID fileId, UUID ownerId) {
        setOwner(ownerId);
        return jdbc.query("""
                SELECT recipient_id, shared_at FROM file_schema.file_shares
                WHERE file_id = ? AND owner_id = ? ORDER BY shared_at DESC, recipient_id
                """, (row, index) -> new FileShare(row.getObject("recipient_id", UUID.class),
                        row.getObject("shared_at", OffsetDateTime.class).toInstant()), fileId, ownerId);
    }

    public void share(UUID fileId, UUID ownerId, UUID recipientId) {
        setOwner(ownerId);
        jdbc.update("""
                INSERT INTO file_schema.file_shares (file_id, owner_id, recipient_id) VALUES (?, ?, ?)
                ON CONFLICT (file_id, recipient_id) DO NOTHING
                """, fileId, ownerId, recipientId);
    }

    public void revoke(UUID fileId, UUID ownerId, UUID recipientId) {
        setOwner(ownerId);
        jdbc.update("""
                DELETE FROM file_schema.file_shares WHERE file_id = ? AND owner_id = ? AND recipient_id = ?
                """, fileId, ownerId, recipientId);
    }

    private void setOwner(UUID ownerId) {
        jdbc.queryForObject("SELECT set_config('app.file_owner', ?, true)", String.class, ownerId.toString());
    }

    public record AccessibleFile(UUID id, boolean shared) {
    }

    public record FileShare(UUID recipientId, Instant sharedAt) {
    }
}
