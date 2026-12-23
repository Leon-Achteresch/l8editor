//! Read related editor state in one owner-thread turn and one IPC response.
use l8engine_automation::Backend;
use serde_json::{Value, json};

pub fn read(backend: &mut Backend, params: Value) -> Result<Value, String> {
    let bindings = match params.get("bindings") {
        None => false,
        Some(Value::Bool(value)) => *value,
        _ => return Err("Ungültige Shortcut-Abfrage".into()),
    };
    let snapshot = super::dispatch(backend, "l8.snapshot", json!({}))?;
    let commands = backend
        .exec("command.list", json!({}))
        .map_err(|e| e.to_string())?;
    let mut result = Value::from_iter([("snapshot", snapshot), ("commands", commands)]);
    if bindings {
        result["bindings"] = backend
            .exec("shortcuts.list", json!({"assigned": true}))
            .map_err(|e| e.to_string())?;
    }
    Ok(result)
}

pub fn update(backend: &mut Backend, params: Value) -> Result<Value, String> {
    update_frame(backend, params, |backend, comp, time| {
        super::frame_png(
            backend,
            Some(comp),
            Some(time),
            super::editor_pixels::PREVIEW_MAX_SIDE,
        )
        .map(|frame| ("frame", frame))
    })
}

pub fn update_pixels(
    backend: &mut Backend,
    params: Value,
    channel: tauri::ipc::Channel<tauri::ipc::Response>,
    frames: &mut super::editor_pixels::FrameCache,
) -> Result<Value, String> {
    let known_revision = params.get("frameRevision").and_then(Value::as_u64);
    let response = update_frame(backend, params, |backend, comp, time| {
        let (metadata, bitmap) = super::editor_pixels::render_comp(backend, comp, time)?;
        let (metadata, transfer) = frames.prepare(metadata, bitmap, known_revision);
        if let Some(bitmap) = transfer {
            channel
                .send(tauri::ipc::Response::new(bitmap))
                .map_err(|error| error.to_string())?;
        }
        Ok(("raster", metadata))
    })?;
    if response["snapshot"]["comp"].is_null() && response["snapshot"]["viewerPin"].is_null() {
        frames.clear();
    }
    Ok(response)
}

fn update_frame(
    backend: &mut Backend,
    params: Value,
    render_frame: impl FnOnce(&mut Backend, u64, f64) -> Result<(&'static str, Value), String>,
) -> Result<Value, String> {
    let command = params["command"]
        .as_str()
        .filter(|command| !command.starts_with("l8."))
        .ok_or("Ungültiger Editorbefehl")?;
    let arguments = params
        .get("params")
        .filter(|value| value.is_object())
        .ok_or("Ungültige Editorparameter")?;
    let render = params["render"]
        .as_bool()
        .ok_or("Ungültige Vorschauabfrage")?;
    let bindings = params["bindings"]
        .as_bool()
        .ok_or("Ungültige Shortcut-Abfrage")?;
    let mut cancelled = false;
    let mut project_open_report = None;
    let mut lottie_export_result = None;
    let error = match backend.exec(command, arguments.clone()) {
        Ok(response) if matches!(command, "file.import" | "file.importMultiple") => {
            import_error(&response)
        }
        Ok(response) if matches!(command, "file.open" | "file.revert") => {
            let newer_version = response["savedBy"].as_str().is_some_and(|version| {
                l8engine_engine::project::is_newer_version(
                    version,
                    l8engine_engine::project::APP_VERSION,
                )
            });
            project_open_report = Some(json!({
                "path": response["path"], "savedBy": response["savedBy"],
                "repaired": response["repaired"], "newerVersion": newer_version,
                "unreadFiles": response["unreadFiles"]
            }));
            None
        }
        Ok(response) if command == "file.exportLottie" => {
            lottie_export_result = Some(response);
            None
        }
        Ok(_) => None,
        Err(l8engine_automation::Error::Engine(l8engine_engine::EngineError::Cancelled)) => {
            cancelled = true;
            None
        }
        Err(error) => Some(error.to_string()),
    };
    // Even a failed command may have changed state. Return its original error
    // alongside the current snapshot instead of leaving the frontend stale.
    let mut result = read(backend, json!({"bindings": bindings}))?;
    result["commandSucceeded"] = json!(error.is_none() && !cancelled);
    if let Some(report) = project_open_report {
        result["projectOpenReport"] = report;
    }
    if let Some(export) = lottie_export_result {
        result["lottieExportResult"] = export;
    }
    if cancelled {
        result["cancelled"] = json!(true);
    }
    if let Some(error) = &error {
        result["error"] = json!(error);
    }
    let snapshot = &result["snapshot"];
    let pin = &snapshot["viewerPin"];
    let previous = &params["previous"];
    let comp = pin["comp"]
        .as_u64()
        .or_else(|| snapshot["comp"]["id"].as_u64());
    let time = pin["time"]
        .as_f64()
        .or_else(|| snapshot["project"]["time"].as_f64());
    let previous_comp = previous["viewerPin"]["comp"]
        .as_u64()
        .or_else(|| previous["comp"].as_u64());
    let previous_time = previous["viewerPin"]["time"]
        .as_f64()
        .or_else(|| previous["time"].as_f64());
    let source_changed = comp != previous_comp || time != previous_time;
    if let Some(comp) = comp
        && (render || source_changed || error.is_some())
    {
        let time = time.ok_or("Ungültige Vorschauzeit")?;
        match render_frame(backend, comp, time) {
            Ok((key, frame)) => result[key] = frame,
            Err(frame_error) => result["error"] = json!(error.unwrap_or(frame_error)),
        }
    }
    Ok(result)
}

fn import_error(response: &Value) -> Option<String> {
    let errors: Vec<&str> = response["errors"]
        .as_array()?
        .iter()
        .filter_map(Value::as_str)
        .filter(|message| !message.is_empty())
        .collect();
    if errors.is_empty() {
        return None;
    }
    let shown = errors
        .iter()
        .take(3)
        .copied()
        .collect::<Vec<_>>()
        .join("\n");
    let remaining = errors.len().saturating_sub(3);
    let more = if remaining > 0 {
        format!("\nWeitere Fehler: {remaining}")
    } else {
        String::new()
    };
    Some(format!(
        "Nicht alle Dateien konnten importiert werden:\n{shown}{more}"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn includes_dynamic_command_availability_and_only_requested_bindings() {
        let mut backend = Backend::headless(l8engine_host::session());
        let initial = read(&mut backend, json!({"bindings": true})).unwrap();
        assert!(initial["snapshot"]["comp"].is_null());
        assert!(initial["bindings"]["commands"].is_array());
        backend
            .exec("comp.new", json!({"width":64,"height":36}))
            .unwrap();
        backend
            .exec("layer.newSolid", json!({"color":"#ff0000"}))
            .unwrap();
        let current = read(&mut backend, json!({})).unwrap();
        assert!(current["snapshot"]["comp"].is_object());
        assert!(current["snapshot"]["layer"].is_object());
        assert!(current.get("bindings").is_none());
        assert_eq!(
            current["commands"],
            backend.exec("command.list", json!({})).unwrap()
        );
        assert_ne!(current["commands"], initial["commands"]);
        assert!(read(&mut backend, json!({"bindings":"true"})).is_err());
    }

    #[test]
    fn snapshots_report_direct_project_usage_and_refresh_after_replace_and_undo() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("Logo.png");
        image::RgbaImage::from_pixel(4, 4, image::Rgba([255, 0, 0, 255]))
            .save(&path)
            .unwrap();
        let mut backend = Backend::headless(l8engine_host::session());
        let media = backend
            .exec("file.import", json!({"paths":[path]}))
            .unwrap()["items"][0]
            .clone();
        let folder = backend
            .exec("project.newFolder", json!({"name":"Assets"}))
            .unwrap()["item"]
            .clone();
        backend
            .exec("comp.new", json!({"name":"Inner","width":64,"height":36}))
            .unwrap();
        let inner = read(&mut backend, json!({})).unwrap()["snapshot"]["comp"]["id"].clone();
        backend
            .exec("layer.addItem", json!({"item":media}))
            .unwrap();
        backend
            .exec("layer.addItem", json!({"item":media}))
            .unwrap();
        backend
            .exec("layer.setSwitch", json!({"switch":"video","value":false}))
            .unwrap();
        backend
            .exec("comp.new", json!({"name":"Outer","width":64,"height":36}))
            .unwrap();
        backend
            .exec("layer.addItem", json!({"item":inner}))
            .unwrap();
        backend
            .exec("layer.addItem", json!({"item":inner}))
            .unwrap();
        let direct = backend
            .exec("layer.addItem", json!({"item":media}))
            .unwrap()["layer"]
            .clone();
        let before = read(&mut backend, json!({})).unwrap();
        let items = before["snapshot"]["project"]["items"].as_array().unwrap();
        for item in items {
            if item["id"] == folder {
                assert!(item.get("usageCount").is_none());
                continue;
            }
            let expected = backend
                .exec("project.usedIn", json!({"item":item["id"]}))
                .unwrap();
            assert_eq!(item["usageCount"], expected["count"]);
        }
        let count = |response: &Value, id: &Value| {
            response["snapshot"]["project"]["items"]
                .as_array()
                .unwrap()
                .iter()
                .find(|item| item["id"] == *id)
                .unwrap()["usageCount"]
                .as_u64()
                .unwrap()
        };
        // Two inner layers count once each, even when that precomp is nested twice.
        // Muted layers still reference their source, and an unused comp has a real zero.
        assert_eq!(count(&before, &media), 3);
        assert_eq!(count(&before, &inner), 2);
        assert_eq!(count(&before, &before["snapshot"]["comp"]["id"]), 0);
        let replaced = update(&mut backend, json!({
            "command":"layer.replaceSource","params":{"layers":[direct],"item":inner},
            "render":false,"bindings":false,"previous":{"comp":before["snapshot"]["comp"]["id"],"time":0}
        })).unwrap();
        assert_eq!(replaced["commandSucceeded"], true);
        assert_eq!(count(&replaced, &media), 2);
        assert_eq!(count(&replaced, &inner), 3);
        let undone = update(
            &mut backend,
            json!({
                "command":"edit.undo","params":{},"render":false,"bindings":false,
                "previous":{"comp":before["snapshot"]["comp"]["id"],"time":0}
            }),
        )
        .unwrap();
        assert_eq!(count(&undone, &media), 3);
        assert_eq!(count(&undone, &inner), 2);
        backend.exec("file.newProject", json!({})).unwrap();
        assert!(
            read(&mut backend, json!({})).unwrap()["snapshot"]["project"]["items"]
                .as_array()
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn open_reports_keep_native_repairs_and_provenance_even_when_preview_fails() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("Repaired.ecproj");
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec(
                "comp.new",
                json!({"name":"Broken size","width":64,"height":36}),
            )
            .unwrap();
        let session = backend.session().unwrap();
        let comp = session.active_comp_id().unwrap();
        let mut project = session.project.as_ref().clone();
        project.comp_mut(comp).unwrap().width = 0;
        let mut document: Value = serde_json::from_str(&project.to_json()).unwrap();
        // Synthetic metadata, not a claim about an existing engine release.
        document["savedBy"] = json!("999.0.0");
        document["activeComp"] = json!(comp.0);
        let text = serde_json::to_string(&document).unwrap();
        let (_, repairs) = l8engine_engine::project::Project::from_json_repaired(&text).unwrap();
        assert!(!repairs.is_empty());
        std::fs::write(&path, &text).unwrap();
        let opened = update_frame(
            &mut backend,
            json!({
                "command":"file.open","params":{"path":path},"render":true,"bindings":false
            }),
            |_, _, _| Err("QA preview failed".into()),
        )
        .unwrap();
        assert_eq!(opened["commandSucceeded"], true);
        assert_eq!(opened["error"], "QA preview failed");
        assert_eq!(
            opened["projectOpenReport"],
            json!({
                "path":path,"savedBy":"999.0.0","repaired":repairs,"newerVersion":true,"unreadFiles":[]
            })
        );
        assert_eq!(opened["snapshot"]["project"]["path"], json!(path));
        assert_eq!(opened["snapshot"]["comp"]["width"], 1);
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            text,
            "opening never rewrites the source file"
        );
        // No sticky report on reads or unrelated editor commands.
        assert!(
            read(&mut backend, json!({}))
                .unwrap()
                .get("projectOpenReport")
                .is_none()
        );
        let refreshed = update(
            &mut backend,
            json!({
                "command":"project.summary","params":{},"render":false,"bindings":false,
                "previous":{"comp":comp.0,"time":0}
            }),
        )
        .unwrap();
        assert!(refreshed.get("projectOpenReport").is_none());
        // Reopening the same path must report this file's current content, not its prior repairs.
        std::fs::write(&path, project_without_repairs()).unwrap();
        for command in ["file.open", "file.revert"] {
            let current = update(
                &mut backend,
                json!({
                    "command":command,"params":if command == "file.open" { json!({"path":path}) } else { json!({}) },"render":false,"bindings":false
                }),
            )
            .unwrap();
            assert_eq!(
                current["commandSucceeded"], true,
                "{command}: {}",
                current["error"]
            );
            assert_eq!(
                current["projectOpenReport"],
                json!({
                    "path":path,"savedBy":null,"repaired":[],"newerVersion":false,"unreadFiles":[]
                })
            );
        }
        let failed = update(&mut backend, json!({
            "command":"file.open","params":{"path":directory.path().join("Missing.ecproj")},"render":false,"bindings":false
        })).unwrap();
        assert_eq!(failed["commandSucceeded"], false);
        assert!(failed.get("projectOpenReport").is_none());
        assert_eq!(failed["snapshot"]["project"]["path"], json!(path));
        let fresh = update(
            &mut backend,
            json!({
                "command":"file.newProject","params":{},"render":false,"bindings":false
            }),
        )
        .unwrap();
        assert!(fresh.get("projectOpenReport").is_none());
    }

    fn project_without_repairs() -> String {
        l8engine_engine::project::Project::default().to_json()
    }

    #[test]
    fn open_report_version_flags_use_the_engine_comparison_and_keep_missing_metadata_unknown() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("Version.ecproj");
        let mut backend = Backend::headless(l8engine_host::session());
        for version in [
            Some(l8engine_engine::project::APP_VERSION),
            Some("0.0.0"),
            Some("999.0.0"),
            None,
        ] {
            let mut document: Value = serde_json::from_str(&project_without_repairs()).unwrap();
            if let Some(version) = version {
                document["savedBy"] = json!(version);
            }
            std::fs::write(&path, serde_json::to_string(&document).unwrap()).unwrap();
            let current = update(
                &mut backend,
                json!({
                    "command":"file.open","params":{"path":path},"render":false,"bindings":false
                }),
            )
            .unwrap();
            assert_eq!(current["projectOpenReport"]["savedBy"], json!(version));
            assert_eq!(current["projectOpenReport"]["repaired"], json!([]));
            assert_eq!(
                current["projectOpenReport"]["newerVersion"],
                version.is_some_and(|version| {
                    l8engine_engine::project::is_newer_version(
                        version,
                        l8engine_engine::project::APP_VERSION,
                    )
                })
            );
        }
    }

    #[test]
    fn lottie_exports_return_written_file_metadata_and_original_layer_warnings() {
        let directory = tempfile::tempdir().unwrap();
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec("comp.new", json!({"width":64,"height":36}))
            .unwrap();
        let layer = backend
            .exec(
                "layer.newText",
                json!({"text":"Brand","name":"Titel: Marke"}),
            )
            .unwrap()["layer"]
            .clone();
        backend
            .exec("layer.setText", json!({"layer":layer,"fauxBold":true}))
            .unwrap();
        for extension in ["json", "lottie"] {
            let path = directory.path().join(format!("export.{extension}"));
            let current = update_frame(&mut backend, json!({
                "command":"file.exportLottie","params":{"path":path},"render":true,"bindings":false
            }), |_, _, _| Err("QA preview failed".into())).unwrap();
            assert_eq!(current["commandSucceeded"], true);
            assert_eq!(current["error"], "QA preview failed");
            let report = &current["lottieExportResult"];
            assert_eq!(report["path"], json!(path));
            let bytes = std::fs::read(&path).unwrap();
            assert_eq!(report["bytes"].as_u64(), Some(bytes.len() as u64));
            assert!(report["bytes"].as_u64().unwrap() > 0);
            assert_eq!(
                report["warnings"],
                json!([
                    "Titel: Marke: horizontal/vertical scale and faux styles are not part of Lottie text"
                ])
            );
            if extension == "json" {
                assert!(serde_json::from_slice::<Value>(&bytes).unwrap()["layers"].is_array());
            } else {
                assert!(bytes.starts_with(b"PK"));
            }
        }
        assert!(
            read(&mut backend, json!({}))
                .unwrap()
                .get("lottieExportResult")
                .is_none()
        );
        let failed = update(&mut backend, json!({
            "command":"file.exportLottie","params":{"path":directory.path()},"render":false,"bindings":false
        })).unwrap();
        assert_eq!(failed["commandSucceeded"], false);
        assert!(failed["error"].is_string());
        assert!(failed.get("lottieExportResult").is_none());
    }

    #[test]
    fn clean_lottie_exports_return_an_empty_warning_list_without_previous_warnings() {
        let directory = tempfile::tempdir().unwrap();
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec("comp.new", json!({"width":64,"height":36}))
            .unwrap();
        let current = update(&mut backend, json!({
            "command":"file.exportLottie","params":{"path":directory.path().join("clean.json")},"render":false,"bindings":false
        })).unwrap();
        assert_eq!(current["commandSucceeded"], true);
        assert_eq!(current["lottieExportResult"]["warnings"], json!([]));
        assert!(current["lottieExportResult"]["bytes"].as_u64().unwrap() > 0);
        let next = update(
            &mut backend,
            json!({
                "command":"file.newProject","params":{},"render":false,"bindings":false
            }),
        )
        .unwrap();
        assert!(next.get("lottieExportResult").is_none());
    }

    #[test]
    fn reports_shortcut_changes_without_restarting_the_session() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec(
                "shortcuts.set",
                json!({"command":"layer.newNull","keys":"F2"}),
            )
            .unwrap();
        let current = read(&mut backend, json!({"bindings": true})).unwrap();
        let assigned = current["bindings"]["commands"]
            .as_array()
            .unwrap()
            .iter()
            .find(|binding| binding["command"] == "layer.newNull")
            .unwrap();
        assert!(assigned["keys"].as_array().unwrap().contains(&json!("F2")));
    }

    #[test]
    fn combined_updates_keep_selection_pixels_and_render_time_changes() {
        let mut backend = Backend::headless(l8engine_host::session());
        let run = |backend: &mut Backend, command, arguments, render, previous| {
            update(backend, json!({"command":command,"params":arguments,"render":render,"bindings":false,"previous":previous})).unwrap()
        };
        let created = run(
            &mut backend,
            "comp.new",
            json!({"width":64,"height":36,"frameRate":30}),
            false,
            Value::Null,
        );
        assert!(
            created["frame"]["src"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
        let comp = created["snapshot"]["comp"]["id"].clone();
        let previous = json!({"comp":comp,"time":0});
        run(
            &mut backend,
            "layer.newSolid",
            json!({"color":"#ff0000"}),
            true,
            previous.clone(),
        );
        let selected = run(
            &mut backend,
            "layer.select",
            json!({"layers":[]}),
            false,
            previous.clone(),
        );
        assert!(selected.get("frame").is_none());
        assert_eq!(selected["snapshot"]["project"]["selectedLayers"], json!([]));
        // A changed source overrides the caller's request to reuse the old image.
        let moved = run(
            &mut backend,
            "time.set",
            json!({"time":1}),
            false,
            previous.clone(),
        );
        assert_eq!(moved["frame"]["time"], json!(1.0));
        let reference =
            super::super::dispatch(&mut backend, "l8.frame", json!({"time":1})).unwrap();
        assert_eq!(moved["frame"]["time"], reference["time"]);
        assert_eq!(moved["frame"]["width"], reference["width"]);
        let failed = run(&mut backend, "not.a.command", json!({}), false, previous);
        assert!(failed["error"].is_string());
        assert!(failed["snapshot"]["comp"].is_object());
        assert!(failed["frame"].is_object());
        let closed = run(&mut backend, "comp.close", json!({}), true, Value::Null);
        assert!(closed["snapshot"]["comp"].is_null());
        assert!(closed.get("frame").is_none());
    }

    #[test]
    fn distinguishes_command_success_from_a_failed_preview() {
        let mut backend = Backend::headless(l8engine_host::session());
        let created = update_frame(
            &mut backend,
            json!({"command":"comp.new","params":{"width":64,"height":36},"render":true,"bindings":false}),
            |_, _, _| Err("QA preview failed".into()),
        ).unwrap();
        assert_eq!(created["commandSucceeded"], json!(true));
        assert_eq!(created["error"], json!("QA preview failed"));
        assert!(created["snapshot"]["comp"].is_object());
        let failed = update_frame(
            &mut backend,
            json!({"command":"not.a.command","params":{},"render":true,"bindings":false}),
            |_, _, _| Err("QA preview failed".into()),
        )
        .unwrap();
        assert_eq!(failed["commandSucceeded"], json!(false));
        assert_ne!(failed["error"], json!("QA preview failed"));
    }

    #[test]
    fn reports_failed_media_imports_without_replacing_the_project() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec("comp.new", json!({"width":64,"height":36}))
            .unwrap();
        let before = read(&mut backend, json!({})).unwrap();
        let current = update(
            &mut backend,
            json!({
                "command":"file.import",
                "params":{"paths":["/definitely-missing-l8-qa-media.png"]},
                "render":false,"bindings":false,
                "previous":{"comp":before["snapshot"]["comp"]["id"],"time":0}
            }),
        )
        .unwrap();
        assert!(
            current["error"]
                .as_str()
                .is_some_and(|error| error.contains("definitely-missing-l8-qa-media.png"))
        );
        assert_eq!(current["snapshot"]["comp"], before["snapshot"]["comp"]);
        assert_eq!(
            current["snapshot"]["project"]["items"],
            before["snapshot"]["project"]["items"]
        );
    }

    #[test]
    fn partial_media_import_keeps_successful_items_and_reports_the_failed_path() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("Valid image.png");
        image::RgbaImage::from_pixel(4, 4, image::Rgba([255, 0, 0, 255]))
            .save(&path)
            .unwrap();
        let missing = directory.path().join("Missing image.png");
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec("comp.new", json!({"width":64,"height":36}))
            .unwrap();
        let current = update(
            &mut backend,
            json!({
                "command":"file.import",
                "params":{"paths":[path,missing],"addToComp":true},
                "render":false,"bindings":false,"previous":null
            }),
        )
        .unwrap();
        assert!(
            current["error"]
                .as_str()
                .is_some_and(|error| error.contains("Missing image.png")),
            "unexpected import result: {}",
            current["error"]
        );
        assert_eq!(
            current["snapshot"]["project"]["items"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert_eq!(
            current["snapshot"]["comp"]["layers"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        backend.exec("edit.undo", json!({})).unwrap();
        let undone = read(&mut backend, json!({})).unwrap();
        assert_eq!(
            undone["snapshot"]["project"]["items"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert!(
            undone["snapshot"]["comp"]["layers"]
                .as_array()
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn import_error_summaries_are_bounded_and_ignore_empty_messages() {
        assert!(import_error(&json!({"errors":[]})).is_none());
        assert!(import_error(&json!({"errors":[null,""]})).is_none());
        let error = import_error(&json!({"errors":["one","two","three","four","five"]})).unwrap();
        assert!(error.contains("one\ntwo\nthree"));
        assert!(error.contains("Weitere Fehler: 2"));
        assert!(!error.contains("four"));
    }

    #[test]
    fn validates_combined_requests_before_mutating_the_session() {
        let mut backend = Backend::headless(l8engine_host::session());
        for params in [
            json!({"command":"l8.editorUpdate","params":{},"render":true,"bindings":false}),
            json!({"command":"comp.new","params":[],"render":true,"bindings":false}),
            json!({"command":"comp.new","params":{},"render":"yes","bindings":false}),
            json!({"command":"comp.new","params":{},"render":true,"bindings":"yes"}),
        ] {
            assert!(update(&mut backend, params).is_err());
            assert!(backend.session().unwrap().active_comp_id().is_none());
        }
    }
}

#[cfg(test)]
#[path = "viewer_pin_tests.rs"]
mod viewer_pin_tests;
