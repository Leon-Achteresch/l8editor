# L8 Engine

This Rust workspace powers the native backend of l8editor. Its registry contains
308 effects with editable parameters; the generated [effect catalog](docs/effects.md)
lists their identifiers and supported processing paths.

The editor connects through the Tauri integration in `../src/l8engine.rs`.
The workspace also contains command-line, scripting and other engine interfaces.

From this directory, run:

```sh
cargo test -p l8engine-host
cargo test -p l8engine-engine -p l8engine-effects -p l8engine-project -p l8engine-export
```

Regenerate the effect catalog after registry or branding changes:

```sh
UPDATE_DOCS=1 cargo test -p l8engine-effects --lib effects_doc_is_current
```

See [architecture](docs/architecture.md), [automation](docs/agents.md) and the
[control protocol](docs/control-protocol.md) for engine integration details.
