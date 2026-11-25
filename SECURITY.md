# Security Policy

## Supported Versions

Only the latest stable release receives security fixes.

## Reporting a Vulnerability

Report vulnerabilities via **GitHub Security Advisories**
(repository → Security → Advisories → New draft security advisory).
Do not open public issues for unpatched vulnerabilities.

Include: affected version, impact, and reproduction steps if available.
You will receive an initial response within 7 days.

## Secret Handling

The app runs locally and has no account or backend. Canva credentials and
tokens live in the OS keychain (Keychain / Credential Manager / Secret Service)
and are never written to localStorage, logs, or error messages. The optional
Anthropic key for the feedback chat stays in this device's local storage and is
sent only to the Anthropic API. Updates are downloaded from GitHub Releases and
installed only when their signature matches the public key built into the app.
