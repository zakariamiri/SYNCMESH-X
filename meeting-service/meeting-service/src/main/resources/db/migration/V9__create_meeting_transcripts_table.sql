CREATE TABLE IF NOT EXISTS meeting.meeting_transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL UNIQUE REFERENCES meeting.meeting(id) ON DELETE CASCADE,
    provider_transcript_id VARCHAR(512),
    transcript_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    transcript_text TEXT,
    transcript_updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS meeting_transcripts_meeting_id_idx
    ON meeting.meeting_transcripts(meeting_id);
