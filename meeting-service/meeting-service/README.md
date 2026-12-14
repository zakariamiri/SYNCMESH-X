# Meeting service: Google Meet MVP

The Google provider flow creates a Google Meet space through the Google Meet REST API and stores its join link against a project in your platform. This creates a Meet space directly; it does not create a Calendar event or send calendar invitations.

## Local machine configuration

Keep machine credentials in `application-local.properties` beside this module's `pom.xml`.
The file is ignored by Git and is loaded when launching from the repository root,
the `SYNCMESH-X` IntelliJ directory, or this module. `MEETING_LOCAL_CONFIG` can point
to another local properties file.

The local file supplies `spring.datasource.url`, `spring.datasource.username`,
`spring.datasource.password`, `meeting.google.client-id`, `meeting.google.client-secret`,
and `meeting.google.token-encryption-key`. Keep the Google encryption key unchanged
when reusing existing encrypted refresh tokens. The workspace, document, and file
services also load their own local properties files and retain their separate schemas.

## Google setup

1. Create/select a Google Cloud project, enable the **Google Meet API**, and configure the OAuth consent screen.
2. Create an OAuth client of type **Web application**. Add the callback URL below to its authorized redirect URIs.
3. Configure these environment variables for the service:

   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI` (default `http://localhost:8087/api/meetings/oauth/google/callback`; callback goes through the gateway)
   - `GOOGLE_TOKEN_ENCRYPTION_KEY` (base64 encoding of exactly 32 random bytes; for example, `openssl rand -base64 32`)
   - `DB_USERNAME` and `DB_PASSWORD` (the service no longer provides a database password default)

The OAuth scope is `https://www.googleapis.com/auth/meetings.space.created`. It lets the app create and manage Meet spaces it creates. Google requires consent for this scope; configure test users in the OAuth consent screen while testing an external app.

Keep the encryption key stable and store it in the deployment secret manager. Changing it without re-encrypting stored refresh tokens will make existing Google connections unreadable.

## API flow

All requests below use the app's Supabase JWT in `Authorization: Bearer ...`, except Google's OAuth callback.

1. `GET /api/meetings/oauth/google/status` returns `{ "connected": false }` until linked.
2. `POST /api/meetings/oauth/google/connect` returns an `authorizationUrl`; send the browser to that URL. Google returns to the configured callback, which stores the encrypted refresh token and redirects to the configured frontend completion URL.
3. `POST /api/meetings` creates a Meet space and associates it with a project in your platform:

   ```json
   {
     "projectId": "<UUID of the project in your platform>",
     "title": "Planning"
   }
   ```

4. The response includes the platform meeting ID and Google Meet `joinUrl`. Share the link with participants. A Meet conference starts when someone joins the space.
5. `GET /api/meetings/{meetingId}/participants/live` returns actual Google conference participants for a meeting space. It lists conference records and paginates both records and participants. Signed-in Google users are identified by Google `users/{user}` and display name; Google does not expose an email address in this participant resource.

`projectId` is the UUID for a project in your platform. It is stored with the meeting so your app can associate the Meet space with that project. It is unrelated to the Google Cloud project used to enable the Meet API and configure OAuth credentials. The optional `title` is MeshX metadata; Google Meet spaces do not use calendar event titles, dates, or attendee invitations.

Meeting summaries are stored as PostgreSQL JSONB and returned by the meeting API as a structured `summary` object.

## Free fallback transcription with Whisper

Google Meet transcription can require a paid Workspace feature. Completed meetings can instead be transcribed locally by uploading meeting audio in the meeting-details page.

1. Build/start the included Whisper service:

   ```bash
   cd meeting-service/meeting-service/whisper-service
   docker build -t meshx-whisper .
   docker run --rm -p 8091:8091 meshx-whisper
   ```

2. Set `WHISPER_SERVICE_URL=http://localhost:8091` or add `meeting.whisper.url` to local properties.
3. Restart the meeting service.
4. On a completed meeting, use **Transcrire un audio** and upload WAV, MP3, M4A, OGG, MP4, or WebM audio.

The fallback keeps Google Meet transcript retrieval as the preferred source. If Google provides no transcript artifact, uploaded audio is sent to Whisper and the result is stored against the meeting.
