# Desktop release verification — 2026-11-08

The release is being completed in the isolated `release/first-installers` branch.
The user approved incorporating the existing editor/Canva working tree after
review. Its production Convex functions and schema have been reconciled with the
release source, avoiding rollback of the already deployed Canva tables.

## Authentication

Appwrite Cloud Free project `6af0afaf001d4863642d` is configured in Frankfurt,
with Email OTP and JWT enabled. Google console sign-in and terms acceptance were
explicitly authorized. No billing or paid plan was activated. New native builds
contain no Clerk or Firebase client. Convex remains the data and release backend.

The native Rust client stores session credentials in the OS keychain. A tested
Convex token exchange verifies active, verified Appwrite accounts and issues
five-minute RS256 tokens with a fixed issuer and audience. Matching public JWKS
and PKCS8 private keys have been validated for both Convex deployments. The
production dashboard shows the configured Custom JWT provider. Production health
returns `ok`. The company-domain restriction remains, with a single exact owner
email exception; no whole public-email domain was opened.

The debug native application was built and launched with the production Convex
URL. A real Appwrite email-code request succeeded. The sign-in and code entry
screens were inspected with current Computer Use screenshots. The real email code was accepted, Convex authenticated the account, and the
editor opened. The demo rendered, composition renaming worked and a separate
project file was saved through the native dialog. The runtime test found and fixed
an account-ID/JWT-subject mismatch in cloud writes; regression coverage now checks
the exact subject. Retesting authenticated cloud writes and session restoration
is pending the OS keychain access prompt after rebuilding the macOS binary.
Computer Use refused access to SecurityAgent for safety reasons, so the user was
asked to approve the OS dialog directly. Keychain operations now have a bounded
wait and a visible retry, without an insecure credential-storage fallback.

## Release automation

- Corrected literal manifest tag URLs and selected the Windows NSIS installer.
- Automatically allocate the next free patch version after a merge to `main`,
  materializing it consistently in frontend, Tauri, Cargo and Cargo.lock.
- Preserve same-commit drafts on retries; refuse published version replacement.
- Verify all four updater packages cryptographically, including trusted comments.
- Handle void Convex mutations and retries after successful immutable publication.
- Validate pull requests and deploy the tested backend after platform builds.
- Prevent automatic install prompts from repeating after a cancelled save dialog.
- Added Windows silent installation, installed application launch/window response
  and uninstall checks before a release can be published. These checks must still
  run on the Windows GitHub Actions runner.

## Checks completed

- Integrated full TypeScript suite: 1,017 tests in 197 files passed.
- Additional public-JWKS validation: four tests passed; malformed escaped JSON,
  private key material and ambiguous signing keys are rejected before deployment.
- `bun run build` including typecheck passed; existing large-chunk warning remains.
- Native Rust suite: 67 passed; five profiling tests intentionally ignored.
- Native macOS debug app bundle built successfully.
- `actionlint` and diff whitespace checks passed.
- Production Convex deployed successfully without deleting indexes; health is `ok`.

## Existing internal v0.1.0

The old workflow built all four platforms from commit
`39813e533d5da288836039e4bc8efc5bd912c7f2`. Its four actual updater packages passed
cryptographic verification. The old publisher inserted the immutable Convex
v0.1.0 record before failing on JSON.parse of a void mutation. GitHub v0.1.0 is
still a draft. `/downloads` may serve these original Clerk internal packages until
the next verified version is published. They do not contain the new authentication
or cancellation fixes and are not the requested finished release.

Remaining runtime checks: session restart and final cloud-write retest,
Windows installer smoke run, real signed update between built versions, and final
release publication. Apple Developer-ID/notarization and Windows Authenticode are
not configured; updater signatures do not supply OS trust signing.
