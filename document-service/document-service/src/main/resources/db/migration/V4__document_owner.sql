ALTER TABLE document_schema.documents
    ADD COLUMN IF NOT EXISTS owner_id UUID;
