BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS file_metadata_id_owner_idx ON file_schema.file_metadata (id, owner_id);

CREATE TABLE IF NOT EXISTS file_schema.file_shares (
    file_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    shared_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (file_id, recipient_id),
    FOREIGN KEY (file_id, owner_id) REFERENCES file_schema.file_metadata (id, owner_id) ON DELETE CASCADE,
    CHECK (owner_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS file_shares_recipient_idx ON file_schema.file_shares (recipient_id, file_id);

ALTER TABLE file_schema.file_shares ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON file_schema.file_shares TO syncmesh_file_service;

DROP POLICY IF EXISTS file_service_read_shares ON file_schema.file_shares;
CREATE POLICY file_service_read_shares ON file_schema.file_shares FOR SELECT TO syncmesh_file_service
    USING (NULLIF(current_setting('app.file_owner', true), '')::uuid IN (owner_id, recipient_id));

DROP POLICY IF EXISTS file_service_insert_shares ON file_schema.file_shares;
CREATE POLICY file_service_insert_shares ON file_schema.file_shares FOR INSERT TO syncmesh_file_service
    WITH CHECK (owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid);

DROP POLICY IF EXISTS file_service_revoke_shares ON file_schema.file_shares;
CREATE POLICY file_service_revoke_shares ON file_schema.file_shares FOR DELETE TO syncmesh_file_service
    USING (owner_id = NULLIF(current_setting('app.file_owner', true), '')::uuid);

DROP POLICY IF EXISTS file_service_read_shared_metadata ON file_schema.file_metadata;
CREATE POLICY file_service_read_shared_metadata ON file_schema.file_metadata FOR SELECT TO syncmesh_file_service
    USING (EXISTS (
        SELECT 1 FROM file_schema.file_shares AS share
        WHERE share.file_id = file_metadata.id
          AND share.recipient_id = NULLIF(current_setting('app.file_owner', true), '')::uuid
    ));

COMMIT;
