CREATE TABLE meeting.meeting (
                          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                          project_id UUID NOT NULL,
                          created_by UUID NOT NULL,
                          provider VARCHAR(50),
                          provider_meeting_id VARCHAR(255),
                          join_url TEXT,
                          starts_at TIMESTAMPTZ,
                          ends_at TIMESTAMPTZ,
                          created_at TIMESTAMPTZ DEFAULT NOW()
);