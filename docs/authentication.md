# Authentication

The React app uses Clerk and `ConvexProviderWithClerk`. The editor mounts only
when Convex has validated the Clerk session. Clerk provides sign in, sign up,
account management and sign out. Missing configuration blocks editor access.

Local setup:

Production builds always require sign-in. Development keeps direct studio
access with a required Convex connection; set `VITE_REQUIRE_AUTH=true` to
exercise Clerk locally. Private desktop updates require an authenticated
release build; see [desktop-releases.md](desktop-releases.md).

1. Copy `.env.example` to `.env.local` and fill in the Convex deployment URL and
   Clerk publishable key. Never add a Clerk secret key to Vite variables.
2. Enable the Convex integration in Clerk → Configure → Developers → Integrations.
   This adds the `convex` audience to session tokens; a legacy JWT template is
   unnecessary with the current Convex SDK.
3. Set `CLERK_JWT_ISSUER_DOMAIN` on the Convex deployment to the Clerk Frontend API
   origin, then run `bunx convex dev --once`.
4. Run `bun run dev` and open `http://localhost:1420`.

`account.current` rejects anonymous callers and returns the verified caller's
identity. New private queries and mutations must check `ctx.auth` on the server;
a UI gate alone does not authorize data access. `health.check` remains public.
Native editor project storage is unchanged; this does not add cloud project storage.

The configured instance is for development. Production requires its own Clerk
instance, publishable key, issuer, allowed application domains and Convex deployment.
Browser sign in is verified; OAuth redirects and cookie persistence inside the
Tauri webview require a separate native runtime check.

Validation: `bun run typecheck`, `bun run test src/auth convex`, `bun run build`.

## Convex user profiles

After Convex authenticates the session, the app upserts a `users` document before
opening the editor. The index uses the verified token identifier (issuer and
subject), so retries and repeated logins reuse the same profile. Name, primary
email and Clerk-hosted avatar URL are synchronized on login and when they change
in the open app. Users can upload or change their image through the account menu.

Profile fields are client-supplied display metadata, validated on the server.
They are not proof of email ownership and must never grant permissions. Ownership
is derived exclusively from `ctx.auth`; callers cannot supply a target user ID.
There is no Clerk webhook: changes made outside the running app sync on the next
login, and deleting a Clerk account does not automatically delete its Convex row.

Clerk development branding is configured in the dashboard: application name
`l8 editor`, the repository logo and favicon, violet initial avatars, and matching
light/dark Account Portal colors. The embedded account menu inherits the same
Clerk appearance variables as the login.
