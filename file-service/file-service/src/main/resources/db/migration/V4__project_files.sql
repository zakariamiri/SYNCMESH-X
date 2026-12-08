BEGIN;
ALTER TABLE file_schema.file_metadata ADD COLUMN IF NOT EXISTS project_id UUID;
CREATE INDEX IF NOT EXISTS file_metadata_project_bucket_idx
    ON file_schema.file_metadata (project_id, bucket) WHERE project_id IS NOT NULL;
GRANT SELECT (project_id) ON file_schema.file_metadata TO syncmesh_file_service;

DROP POLICY IF EXISTS file_service_read_project_metadata ON file_schema.file_metadata;
CREATE POLICY file_service_read_project_metadata ON file_schema.file_metadata FOR SELECT TO syncmesh_file_service
    USING (project_id = NULLIF(current_setting('app.file_project', true), '')::uuid);
COMMIT;
