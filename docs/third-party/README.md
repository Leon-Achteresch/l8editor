# Third-party notices

`bun run build` runs `bun run third-party-licenses`, which generates
`src/generated/third-party-licenses.txt`. The file is not committed. The app
shows it under „Lizenzen und Quellen“ → „Bibliotheken (Rust und npm)“. The
Rust part lists the crates of every platform, the npm part the packages
installed for the platform being built plus the build packages whose code ships
(Tailwind CSS, Vite). The report lists the resolved runtime Rust and
npm dependencies, selected SPDX licence for each package, available licence
texts, source URLs, and the EffectCraft engine notices.

The policy elects a known permissive choice for SPDX `OR` expressions and
requires every `AND` term to pass. Unknown identifiers and copyleft choices
fail. The named, unmodified MPL-2.0 registry crates are listed in
`scripts/lib/third-party-license-policy.mjs`; OFL-1.1 is permitted only for
`@fontsource-variable/inter` and its full licence text must be present.
The standard Apache-2.0, BSD-3-Clause, MIT and MPL-2.0 texts, used when a package
omits its license file, are stored in `LICENSE` and
`docs/third-party/licenses/`. A package without any known text fails the build.

Do not add an exception without updating `docs/product/decisions.md` and the
policy tests.
