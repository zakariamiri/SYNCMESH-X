BEGIN;

CREATE TABLE IF NOT EXISTS document_schema.document_revisions (
    id UUID PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES document_schema.documents(id),
    author_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS document_revision_lookup
    ON document_schema.document_revisions (document_id, created_at DESC, id);

CREATE TABLE IF NOT EXISTS document_schema.document_comments (
    id UUID PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES document_schema.documents(id),
    parent_id UUID REFERENCES document_schema.document_comments(id),
    author_id UUID NOT NULL,
    body VARCHAR(4000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS document_comment_lookup
    ON document_schema.document_comments (document_id, created_at, id);

CREATE TABLE IF NOT EXISTS document_schema.document_favorites (
    document_id UUID NOT NULL REFERENCES document_schema.documents(id),
    user_id UUID NOT NULL,
    PRIMARY KEY (document_id, user_id)
);

ALTER TABLE document_schema.document_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_schema.document_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_schema.document_favorites ENABLE ROW LEVEL SECURITY;
COMMIT;
