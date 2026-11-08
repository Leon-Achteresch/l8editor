# Desktop release verification — 2026-11-08

The requested production release is **not complete**. The user requires a native
application with no owned domain or hosted application website. Clerk production
requires an owned domain even for native applications, so the existing development
instance must be replaced before shipping a production release. WorkOS AuthKit
with a native public-client PKCE flow is the recommended replacement; provider
selection is pending. No authentication migration has been deployed.

## Existing v0.1.0 artifacts

Source: `39813e533d5da288836039e4bc8efc5bd912c7f2`.
All four platform builds and their executable native test jobs succeeded in
[the existing workflow](https://github.com/Leon-Achteresch/l8editor/actions/runs/42270103762).
The verifier originally failed because tauri-action wrote `v__VERSION__` literally
into every update URL when given an existing release ID. The draft manifest was
corrected to `v0.1.0`; Windows now selects the signed NSIS setup EXE.
All four actual update packages passed detached-signature comparison and
cryptographic verification with the configured public updater key.

A retry uploaded all four platforms and both macOS DMGs to production Convex
Storage and inserted the immutable `desktopReleases` v0.1.0 record. The Convex
mutation succeeded, but the old script then attempted JSON.parse on the empty
output of a void mutation and failed. GitHub v0.1.0 remains a draft; do not describe
it as a finished production release. Convex `/downloads` can already serve these
internal packages because the Convex record exists.

The downloaded macOS ARM app was launched directly from its release archive.
Its real email-code login succeeded; Convex accepted the Clerk session. The
subsequent profile sync failed with `Beta access denied`, confirmed in the
production dashboard logs: the account used is outside the configured
`common-solutions.de` restriction. The restriction was preserved. A screenshot
of the profile error was visually inspected using Computer Use.

Local internal installer copies are in `/Users/leon/Downloads/L8-Editor-v0.1.0`.
The Windows EXE SHA-256 is
`e6abb79e325440165c844a722d5f128a5b40047cc2a3b2d9034e247c017bc003`.
The macOS ARM DMG SHA-256 is
`97a3a39b653bdf9d2907bc25da5c3fc334942c9622519680f4224f80824a79af`.
These are the original Clerk-based internal builds, not the forthcoming auth
migration or the updater cancellation fix.

## Release corrections

Commit `b3bad8a` in the separate `/tmp/l8editor-release` checkout fixes:

- Literal manifest tag URLs, NSIS selection and the tauri-action input name.
- Automatic patch version allocation, preserving drafts on retries and materializing
  the same version in the frontend, Tauri, Cargo and Cargo.lock.
- The void-mutation output failure and safe retries after a completed Convex publish.
- Cryptographic verification of all four updater packages before publication.
- Pull-request validation and automatic deployment of tested Convex functions.
- Repeated automatic install prompts after cancellation of the save dialog.

The original workspace's uncommitted edits were not included in this commit.
Production Convex already contains newer Canva tables/functions not present in
`main`. **Do not deploy the older clean checkout over production**. The production
backend source must be reconciled with Git before merging the automatic deployment.

## Checks

- Clean release checkout: `bun run build` (includes typecheck) passed; existing
  large-chunk warning remains.
- Clean release checkout full suite: 963 tests in 184 files passed. Later additions
  to release-script coverage were rerun with the focused suite.
- Final focused release/updater suite: 60 tests in 10 files passed.
- Original dirty workspace baseline: typecheck and 979 tests in 190 files passed.
- `actionlint .github/workflows/*.yml`, JavaScript syntax and diff whitespace checks passed.
- Real signatures for macOS ARM/Intel, Windows x64 and Linux x64 verified.
- Production Convex health was ok; production configuration, successful publish
  mutation and rejected profile synchronization were verified via the native Chrome UI.

Not completed: Windows installation, a full editor session after login, a real
signed update between two versions, OS trust signing/notarization, auth-provider
migration, and the final production release. No new Rust changes were made.
