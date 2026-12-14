BEGIN;
CREATE TABLE IF NOT EXISTS document_schema.document_permissions (
    document_id UUID NOT NULL REFERENCES document_schema.documents(id),
    user_id UUID NOT NULL,
    restriction VARCHAR(12) NOT NULL CHECK (restriction IN ('READ_ONLY', 'BLOCKED')),
    PRIMARY KEY (document_id, user_id)
);
ALTER TABLE document_schema.document_permissions ENABLE ROW LEVEL SECURITY;
COMMIT;
