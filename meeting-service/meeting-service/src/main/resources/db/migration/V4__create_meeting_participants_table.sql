-- CREATE TABLE meeting.meeting_participants (
--     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     email VARCHAR(255),
--     display_name VARCHAR(255),
--     provider_user_id VARCHAR(255),
--     meeting_id UUID NOT NULL REFERENCES meeting.meeting(id) ON DELETE CASCADE
-- );
--
-- CREATE INDEX meeting_participants_meeting_id_idx
--     ON meeting.meeting_participants(meeting_id);

CREATE UNIQUE INDEX meeting_participants_meeting_email_unique_idx
    ON meeting.meeting_participants(meeting_id, lower(email));
