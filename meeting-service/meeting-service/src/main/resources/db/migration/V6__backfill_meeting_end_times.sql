UPDATE meeting.meeting
SET ends_at = starts_at + INTERVAL '1 hour'
WHERE starts_at IS NOT NULL
  AND ends_at IS NULL
  AND status <> 'CANCELLED';
