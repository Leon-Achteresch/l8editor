fn main() {
    println!("cargo:rerun-if-env-changed=TAURI_CONFIG");
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        let config: serde_json::Value = std::env::var("TAURI_CONFIG")
            .ok()
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or_default();
        let updater = &config["plugins"]["updater"];
        assert!(
            updater["pubkey"]
                .as_str()
                .is_some_and(|key| !key.is_empty())
                && updater["endpoints"]
                    .as_array()
                    .is_some_and(|urls| !urls.is_empty())
                && config["bundle"]["createUpdaterArtifacts"] == true,
            "Desktop releases require signed updates. Use bun run desktop:build with the release environment configured."
        );
    }
    // Track platform overrides even when they are added after the first build.
    for config in [
        "tauri.macos.conf.json",
        "tauri.windows.conf.json",
        "tauri.linux.conf.json",
    ] {
        println!("cargo:rerun-if-changed={config}");
    }
    tauri_build::build()
}
