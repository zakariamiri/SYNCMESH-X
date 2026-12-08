BEGIN;

ALTER TABLE file_schema.file_metadata ADD COLUMN IF NOT EXISTS owner_id UUID;
CREATE INDEX IF NOT EXISTS file_metadata_owner_bucket_idx ON file_schema.file_metadata (owner_id, bucket);

-- Le rôle backend peut lire uniquement les colonnes nécessaires au contrôle d'accès.
GRANT USAGE ON SCHEMA file_schema TO syncmesh_file_service;
GRANT SELECT (id, bucket, owner_id), INSERT ON file_schema.file_metadata TO syncmesh_file_service;

DROP POLICY IF EXISTS file_service_insert_metadata ON file_schema.file_metadata;
CREATE POLICY file_service_insert_metadata ON file_schema.file_metadata
    FOR INSERT TO syncmesh_file_service
    WITH CHECK (owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid);

DROP POLICY IF EXISTS file_service_read_owned_metadata ON file_schema.file_metadata;
CREATE POLICY file_service_read_owned_metadata ON file_schema.file_metadata
    FOR SELECT TO syncmesh_file_service
    USING (owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid);

COMMIT;
