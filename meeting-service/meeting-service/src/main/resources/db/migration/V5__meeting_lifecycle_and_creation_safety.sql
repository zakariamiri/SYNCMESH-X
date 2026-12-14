ALTER TABLE meeting.meeting
    ADD COLUMN creation_request_id UUID,
    ADD COLUMN link_status VARCHAR(24) NOT NULL DEFAULT 'READY',
    ADD COLUMN link_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE meeting.meeting
SET link_status = 'PENDING'
WHERE status = 'PENDING_LINK';

UPDATE meeting.meeting
SET status = 'SCHEDULED'
WHERE status IN ('CREATED', 'PENDING_LINK');

CREATE UNIQUE INDEX meeting_creator_request_unique_idx
    ON meeting.meeting(created_by, creation_request_id)
    WHERE creation_request_id IS NOT NULL;
