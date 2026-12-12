# Third-party notices

`bun run build` runs `bun run third-party-licenses`, which generates
`public/third-party-licenses.txt` for the platform being built. The file is not
committed; the Vite public asset is included in the desktop application
resources. The report lists the resolved runtime Rust and
npm dependencies, selected SPDX licence for each package, available licence
texts, source URLs, and the EffectCraft engine notices.

The policy elects a known permissive choice for SPDX `OR` expressions and
requires every `AND` term to pass. Unknown identifiers and copyleft choices
fail. The named, unmodified MPL-2.0 registry crates are listed in
`scripts/lib/third-party-license-policy.mjs`; OFL-1.1 is permitted only for
`@fontsource-variable/inter` and its full licence text must be present.
The canonical MPL-2.0 text used when crates omit the file is stored in
`docs/third-party/licenses/MPL-2.0.txt`.

Do not add an exception without updating `docs/product/decisions.md` and the
policy tests.
