fn main() {
    println!("cargo:rerun-if-env-changed=TAURI_CONFIG");
    println!("cargo:rerun-if-env-changed=L8EDITOR_LICENSE_PUBLIC_KEY");
    println!("cargo:rerun-if-env-changed=L8EDITOR_BUILD_DATE");
    println!("cargo:rerun-if-env-changed=SOURCE_DATE_EPOCH");
    let build_date = std::env::var("L8EDITOR_BUILD_DATE").unwrap_or_else(|_| build_date());
    println!("cargo:rustc-env=L8EDITOR_BUILD_DATE={build_date}");
    if let Ok(public_key) = std::env::var("L8EDITOR_LICENSE_PUBLIC_KEY") {
        println!("cargo:rustc-env=L8EDITOR_LICENSE_PUBLIC_KEY={public_key}");
    }
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        let config: serde_json::Value = std::env::var("TAURI_CONFIG")
            .ok()
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or_default();
        let updater = &config["plugins"]["updater"];
        if updater.is_null() {
            println!(
                "cargo:warning=No updater key configured: this self-built release does not update itself."
            );
        } else {
            assert!(
                updater["pubkey"]
                    .as_str()
                    .is_some_and(|key| !key.is_empty())
                    && updater["endpoints"]
                        .as_array()
                        .is_some_and(|urls| !urls.is_empty())
                    && config["bundle"]["createUpdaterArtifacts"] == true,
                "The updater configuration is incomplete. Use bun run desktop:build with the release environment configured."
            );
        }
    }
    // Track platform overrides even when they are added after the first build.
    for config in [
        "tauri.macos.conf.json",
        "tauri.windows.conf.json",
        "tauri.linux.conf.json",
    ] {
        println!("cargo:rerun-if-changed={config}");
    }
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        println!("cargo:rustc-link-arg-examples=/MANIFEST:EMBED");
        println!("cargo:rustc-link-arg-examples=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'");
    }
    tauri_build::build()
}

fn build_date() -> String {
    let epoch = std::env::var("SOURCE_DATE_EPOCH")
        .ok()
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or_else(|| {
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |duration| duration.as_secs() as i64)
        });
    let days = epoch.div_euclid(86_400);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let mut year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = mp + if mp < 10 { 3 } else { -9 };
    year += i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}")
}
