CREATE FUNCTION meeting.summary_text_to_jsonb(summary_value TEXT)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    parsed_value JSONB;
BEGIN
    IF summary_value IS NULL THEN
        RETURN NULL;
    END IF;

    BEGIN
        parsed_value := summary_value::jsonb;
    EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('text', summary_value);
    END;

    IF jsonb_typeof(parsed_value) = 'object' THEN
        RETURN parsed_value;
    END IF;
    RETURN jsonb_build_object('value', parsed_value);
END;
$$;

ALTER TABLE meeting.meeting
    ALTER COLUMN summary_text TYPE JSONB
    USING meeting.summary_text_to_jsonb(summary_text);

ALTER TABLE meeting.meeting_transcripts
    ALTER COLUMN summary_text TYPE JSONB
    USING meeting.summary_text_to_jsonb(summary_text);

DROP FUNCTION meeting.summary_text_to_jsonb(TEXT);
