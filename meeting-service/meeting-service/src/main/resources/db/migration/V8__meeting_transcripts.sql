ALTER TABLE meeting.meeting
    ADD COLUMN provider_transcript_id VARCHAR(512),
    ADD COLUMN transcript_status VARCHAR(24) NOT NULL DEFAULT 'NOT_REQUESTED',
    ADD COLUMN transcript_text TEXT,
    ADD COLUMN transcript_updated_at TIMESTAMPTZ;
