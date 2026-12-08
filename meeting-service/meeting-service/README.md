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

`projectId` is the UUID for a project in your platform. It is stored with the meeting so your app can associate the Meet space with that project. It is unrelated to the Google Cloud project used to enable the Meet API and configure OAuth credentials. The optional `title` is MeshX metadata; Google Meet spaces do not use calendar event titles, dates, or attendee invitations.
