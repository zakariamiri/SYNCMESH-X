CREATE TABLE meeting.zoom_connection (
    user_id UUID PRIMARY KEY,
    encrypted_refresh_token TEXT NOT NULL,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE meeting.zoom_oauth_state (
    state VARCHAR(80) PRIMARY KEY,
    user_id UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX zoom_oauth_state_expires_at_idx ON meeting.zoom_oauth_state(expires_at);
