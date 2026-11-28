-- This service owns only the workspace schema in the shared PostgreSQL database.
-- Supabase owns auth. User IDs are logical references, never cross-schema ORM joins.
CREATE TABLE workspace.profiles (
    id UUID PRIMARY KEY,
    email VARCHAR(254),
    display_name VARCHAR(100) NOT NULL,
    created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
