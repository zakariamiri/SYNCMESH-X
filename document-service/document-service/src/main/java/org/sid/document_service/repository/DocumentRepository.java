package org.sid.document_service.repository;

import org.sid.document_service.entity.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentRepository extends JpaRepository<Document, UUID> {
    List<Document> findByWorkspaceIdOrderByTitleAscIdAsc(UUID workspaceId);

    @Query(value = "select document_id from document_schema.document_favorites where user_id = :userId", nativeQuery = true)
    List<UUID> favorites(@Param("userId") UUID userId);

    @Modifying
    @Query(value = "insert into document_schema.document_favorites (document_id, user_id) values (:id, :userId) on conflict do nothing", nativeQuery = true)
    void addFavorite(@Param("id") UUID id, @Param("userId") UUID userId);

    @Modifying
    @Query(value = "delete from document_schema.document_favorites where document_id = :id and user_id = :userId", nativeQuery = true)
    void removeFavorite(@Param("id") UUID id, @Param("userId") UUID userId);

    @Query(value = "select restriction from document_schema.document_permissions where document_id = :id and user_id = :userId", nativeQuery = true)
    Optional<String> restriction(@Param("id") UUID id, @Param("userId") UUID userId);

    @Query(value = "select document_id from document_schema.document_permissions where user_id = :userId and restriction = 'BLOCKED'", nativeQuery = true)
    List<UUID> blockedDocuments(@Param("userId") UUID userId);

    @Modifying
    @Query(value = """
            insert into document_schema.document_permissions (document_id, user_id, restriction)
            values (:id, :userId, :restriction)
            on conflict (document_id, user_id) do update set restriction = excluded.restriction
            """, nativeQuery = true)
    void setRestriction(@Param("id") UUID id, @Param("userId") UUID userId, @Param("restriction") String restriction);

    @Modifying
    @Query(value = "delete from document_schema.document_permissions where document_id = :id and user_id = :userId", nativeQuery = true)
    void clearRestriction(@Param("id") UUID id, @Param("userId") UUID userId);
}
