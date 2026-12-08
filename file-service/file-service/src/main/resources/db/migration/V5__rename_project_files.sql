BEGIN;
GRANT SELECT (original_filename), UPDATE (original_filename)
    ON file_schema.file_metadata TO syncmesh_file_service;

DROP POLICY IF EXISTS file_service_rename_project_metadata ON file_schema.file_metadata;
CREATE POLICY file_service_rename_project_metadata ON file_schema.file_metadata FOR UPDATE TO syncmesh_file_service
    USING (project_id IS NOT NULL AND owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid)
    WITH CHECK (project_id IS NOT NULL AND owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid);
COMMIT;
