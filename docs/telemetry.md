# Telemetry

L8 Editor uses PostHog EU for product analytics, errors, and session replay.
Project: https://eu.posthog.com/project/329571 (organization: L8 Editor).

Set `VITE_POSTHOG_PROJECT_TOKEN` and `VITE_POSTHOG_HOST` in the environment used
by Vite, including the desktop release build. The project token is a public
ingestion token, not an administration credential. An empty token disables the
integration. Local configuration lives in the ignored `.env.local`.

Captured signals:

- Pageviews (including hash routing), page leaves, clicks and interactions.
- Editor command start, completion, cancellation, failure, and elapsed time.
  Command parameters and project/media contents are deliberately excluded.
- Unhandled browser errors, rejected promises, React root/boundary errors, and
  caught editor command errors. Error events include stack traces and command
  context and are correlated with the browser session.
- Clerk user IDs after sign-in, with identity reset at sign-out. Names and email
  addresses are not passed to identify.
- Masked session recordings, when enabled in PostHog project settings. All input
  values and rendered text are masked; canvas, video, images, authentication UI,
  and elements marked `data-private` are blocked. Console recording is disabled.

Error properties redact common credential fields, email addresses, local user
paths, and URL queries. This is a defensive filter, not a guarantee that arbitrary
exception messages are safe; avoid embedding private content in errors.

Checks performed locally: TypeScript, Vite production build, telemetry delivery
and privacy tests, existing auth/editor tests, Chrome visual inspection, and
PostHog ingestion of pageviews and a caught desktop-only engine error. A real
35-second recording was received and played back in Chrome; rendered text was
visually verified as masked. Short test recordings require lowering the default
replay list filter of more than five active seconds.

Deployment limits: the browser test cannot validate native Rust panics, process
crashes, or the packaged Tauri runtime. Those are not captured by this JavaScript
integration. Production source map upload and alert destinations are not yet
configured. Build output retains minified stack locations in production until
source maps are uploaded. Replay ingestion can lag by several minutes.
