fn main() {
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
