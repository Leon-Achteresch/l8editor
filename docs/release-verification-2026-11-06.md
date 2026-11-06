# Convex desktop release — 2026-11-06

Release commit: `39813e5`; pushed to `main` and `development`. The active local
branch is `development`. Unrelated working changes were preserved.

Production functions deployed to `wandering-weasel-482.eu-west-1.convex.cloud`.
A project production deploy key was created and stored directly in the private
repository's `CONVEX_DEPLOY_KEY` Actions secret without logging the value.

Downloads: https://wandering-weasel-482.eu-west-1.convex.site/downloads

The endpoint returns 404 until the first complete release is published. Packages
are uploaded to Convex Storage after verification of all four signed platforms.
Only deployment administrators can publish; published versions are immutable.
Update checks require a permitted signed-in account. Installer downloads are
public. Automatic installation retains the unsaved-project protection and does
not automatically restart the application.

## Validation

- `bun run typecheck`: passed.
- `bun run build`: passed; existing large-chunk warning.
- `bun run test --maxWorkers=2`: 979 tests in 190 files passed.
- Focused update/backend/release tests: 48 passed in seven files.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib --locked`: 60 passed,
  five ignored benchmarks (includes existing local native changes).
- `actionlint .github/workflows/desktop-release.yml`: passed.
- `node --check scripts/publish-convex-release.mjs`: passed.
- Production `health:check`: status ok.
- GitHub validation and draft jobs: passed.

## Pending external execution

Workflow: https://github.com/Leon-Achteresch/l8editor/actions/runs/42270103762

`v0.1.0` exists as a draft. At the last inspection all platform build jobs were
queued without an assigned GitHub-hosted runner. No installer was published or
downloaded. No real installation, production login, screenshot of the released
application, or update between two signed versions has been tested. The public
download page cannot yet show release links and has not been visually verified.

Clerk still uses a test publishable key. Apple Developer-ID signing/notarization
and Windows Authenticode signing are not configured. This is a beta release
configuration, not a completed public production launch.
