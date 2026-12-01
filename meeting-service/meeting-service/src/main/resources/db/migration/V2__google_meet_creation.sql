ALTER TABLE meeting.meeting ADD COLUMN title VARCHAR(255);
UPDATE meeting.meeting SET title = 'Untitled meeting' WHERE title IS NULL;
ALTER TABLE meeting.meeting ALTER COLUMN title SET NOT NULL;
ALTER TABLE meeting.meeting ADD COLUMN status VARCHAR(32) NOT NULL DEFAULT 'SCHEDULED';

CREATE TABLE meeting.google_connection (
    user_id UUID PRIMARY KEY,
    encrypted_refresh_token TEXT NOT NULL,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE meeting.google_oauth_state (
    state VARCHAR(80) PRIMARY KEY,
    user_id UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX google_oauth_state_expires_at_idx ON meeting.google_oauth_state(expires_at);
