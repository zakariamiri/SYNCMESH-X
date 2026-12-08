BEGIN;

CREATE SCHEMA IF NOT EXISTS file_schema;

CREATE TABLE IF NOT EXISTS file_schema.file_metadata (
    id UUID PRIMARY KEY,
    bucket TEXT NOT NULL,
    object_key TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (bucket, object_key)
);

ALTER TABLE file_schema.file_metadata ENABLE ROW LEVEL SECURITY;

COMMIT;
