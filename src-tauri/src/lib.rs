mod addon_preview;
pub mod agent_tools;
mod agent_wait;
mod ai;
mod canva;
mod collab;
mod confirm;
mod desktop;
mod drag_layers;
mod feedback;
mod frame_keys;
mod frame_store;
mod handover;
mod keychain;
pub mod l8engine;
pub mod license;
#[cfg(windows)]
mod main_window;
mod mcp;
mod open_export;
mod playback_priority;
mod preferences;
mod preview;
mod preview_activity;
mod preview_pool;
mod preview_queue;
mod preview_shared;
mod recordings;
mod reference;
#[cfg(test)]
mod scene3d_tests;
#[cfg(test)]
mod security_same_tests;
mod sound_outputs;
mod studio;
#[cfg(test)]
mod stored_media_tests;
mod system_limits;
mod undo_run;
mod variants;
mod viewer;

const CHOSEN_EXIT: i32 = 0;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    let first_arg = std::env::args_os().nth(1);
    if first_arg.as_deref().is_some_and(|arg| arg == "--version") {
        println!("l8editor {}", context.package_info().version);
        return;
    }
    if first_arg.as_deref().is_some_and(|arg| arg == mcp::relay::FLAG) {
        let folder = std::env::args_os().nth(2).map_or_else(|| mcp::config::config_dir(&context.config().identifier), Into::into);
        std::process::exit(mcp::relay::run(&folder));
    }
    feedback::crash::install(mcp::config::config_dir(&context.config().identifier));
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, arguments, folder| {
            desktop::show_main_window(app);
            handover::commands::open_arguments(app, arguments.into_iter().map(Into::into), folder.as_ref());
        }))
        .manage(handover::commands::Handover::default())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .register_asynchronous_uri_scheme_protocol(studio::stage::protocol::SCHEME, studio::stage::protocol::serve)
        .setup(|app| {
            use tauri::Manager;
            #[cfg(windows)]
            main_window::open(app);
            app.manage(ai::requests::AiRequests::default());
            app.manage(canva::CanvaState::default());
            app.manage(confirm::Confirmations::default());
            app.manage(ai::answer_undo::AnswerSteps::default());
            app.manage(ai::capability::ModelChecks::default());
            app.manage(ai::transcript::TranscriptFiles::default());
            app.manage(studio::stage::connected(app.handle()));
            studio::skills::store::clean_up(&studio::commands::root(app.handle()));
            system_limits::use_in_engine();
            let handle = app.handle().clone();
            let settings = mcp::config::config_dir(&app.config().identifier).join(preferences::FOLDER);
            let engine = l8engine::Engine::start_in(settings, move |report| {
                use tauri::Emitter;
                if let Err(error) = handle.emit(preferences::AUTOSAVE_EVENT, report) {
                    eprintln!("Auto-save report could not be delivered: {error}");
                }
            });
            let engine = engine.map_err(std::io::Error::other)?;
            app.state::<studio::Studio>().guard(&engine).map_err(std::io::Error::other)?;
            app.manage(engine);
            app.manage(mcp::endpoint::McpEndpoint::default());
            app.manage(collab::commands::Collab::default());
            app.manage(license::Licenses::default());
            app.manage(feedback::issues::IssueCache::default());
            app.manage(feedback::send::Submissions::default());
            mcp::endpoint::restore(app.handle());
            app.resources_table().add(ai::cli::process::StopAtExit);
            app.manage(preview::Previews::default());
            app.manage(addon_preview::AddonPreviews::default());
            app.manage(std::sync::Arc::<preview_shared::SharedFrames>::default());
            handover::commands::open_arguments(app.handle(), std::env::args_os(), &std::env::current_dir().unwrap_or_default());
            if app.config().plugins.0.contains_key("updater") {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            app.set_menu(desktop::menu(app.handle())?)?;
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if payload.event() == tauri::webview::PageLoadEvent::Started {
                preview::reset_on_page_load(webview);
            }
        })
        .on_menu_event(|app, event| desktop::emit_action(app, event.id().as_ref()))
        .invoke_handler(tauri::generate_handler![
            ai::agent::ai_agent,
            ai::answer_undo::ai_undo_answer,
            ai::answer_undo::ai_undone_answers,
            ai::guide::perform::guide_perform,
            confirm::ai_confirm,
            ai::chat::ai_models,
            ai::capability::ai_model_tools,
            ai::requests::ai_cancel,
            ai::profiles::ai_profiles,
            ai::cli::status::ai_cli_status,
            ai::profiles::ai_custom_endpoint_set,
            ai::profiles::ai_custom_endpoint_delete,
            ai::transcribe::ai_transcribe,
            ai::transcript::ai_transcript_load,
            ai::transcript::ai_transcript_save,
            ai::transcript::ai_transcript_delete,
            license::commands::license_status,
            license::commands::license_activate,
            license::commands::license_import,
            license::commands::license_open_purchase,
            ai::keys::ai_key_status,
            ai::keys::ai_key_set,
            ai::keys::ai_key_delete,
            canva::export::canva_save_export,
            canva::canva_status,
            canva::canva_open_portal,
            canva::canva_configure,
            canva::canva_connect,
            canva::canva_cancel_connect,
            canva::canva_disconnect,
            canva::canva_request,
            collab::commands::collab_networks,
            collab::commands::collab_status,
            collab::commands::collab_start,
            collab::commands::collab_join,
            collab::commands::collab_invite,
            collab::commands::collab_role,
            collab::commands::collab_remove,
            collab::commands::collab_take_back,
            collab::commands::collab_leave,
            collab::commands::collab_close,
            collab::commands::collab_show,
            desktop::update_missing_space,
            desktop::open_issue,
            open_export::open_export,
            feedback::facts::feedback_facts,
            feedback::issues::feedback_open_issues,
            feedback::send::feedback_cli_ready,
            feedback::send::feedback_send,
            feedback::save::feedback_save,
            l8engine::l8engine_call,
            variants::variants_queue,
            reference::command::reference_analyze,
            recordings::save_recording,
            l8engine::l8engine_cancel_tracking,
            l8engine::l8engine_editor_update,
            l8engine::l8engine_scrub_frame,
            l8engine::l8engine_live_preview,
            addon_preview::l8engine_addon_preview,
            addon_preview::l8engine_addon_preview_stop,
            mcp::endpoint::mcp_settings,
            mcp::endpoint::mcp_set_settings,
            mcp::endpoint::mcp_audit,
            mcp::endpoint::mcp_clear_audit,
            mcp::clients::mcp_clients,
            mcp::clients::mcp_register_client,
            mcp::clients::mcp_server_command,
            handover::commands::handover_overview,
            handover::commands::handover_pack,
            handover::commands::handover_describe,
            handover::commands::handover_accept,
            handover::commands::handover_cancel,
            handover::commands::handover_opened,
            handover::commands::handover_received,
            handover::commands::handover_note,
            preview::l8engine_preview,
            preview::l8engine_preview_cancel,
            preview::l8engine_preview_cached,
            preview::l8engine_preview_frame,
            preview::l8engine_preview_audio,
            preview_shared::l8engine_preview_share,
            sound_outputs::allow_sound_outputs,
            studio::commands::studio_capacity,
            studio::commands::studio_projects,
            studio::commands::studio_project_create,
            studio::commands::studio_thread_load,
            studio::commands::studio_thread_save,
            studio::commands::studio_thread_update,
            studio::commands::studio_thread_delete,
            studio::commands::studio_thread_search,
            studio::commands::studio_thread_fork,
            studio::fonts::commands::studio_fonts_add,
            studio::fonts::commands::studio_font_consent,
            studio::fonts::commands::studio_font_consent_set,
            studio::skills::commands::studio_skills,
            studio::skills::commands::studio_skill_search,
            studio::skills::commands::studio_skill_find,
            studio::skills::commands::studio_skill_consent,
            studio::skills::commands::studio_skill_consent_set,
            studio::skills::commands::studio_skill_preview,
            studio::skills::commands::studio_skill_update,
            studio::skills::commands::studio_skill_add,
            studio::skills::commands::studio_skill_remove,
            studio::skills::commands::studio_skill_enable,
            studio::commands::studio_version_create,
            studio::commands::studio_version_current,
            studio::commands::studio_media_check,
            studio::commands::studio_version_restore,
            studio::commands::studio_styles,
            studio::commands::studio_style_save,
            studio::commands::studio_style_delete,
            studio::stage::commands::studio_stage_job,
            studio::stage::commands::studio_stage_frame,
            studio::stage::commands::studio_stage_layout,
            studio::stage::commands::studio_stage_sound,
            studio::stage::commands::studio_stage_done,
            studio::dictation::studio_dictation,
            studio::dictation::studio_dictation_prepare,
            drag_layers::l8engine_drag_layers,
            playback_priority::l8engine_playback_priority,
            desktop::desktop_info
        ])
        .build(context)
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { code: Some(CHOSEN_EXIT), .. } = &event {
                use tauri::Manager;
                if let Err(error) = app.state::<l8engine::Engine>().discard_changes() {
                    eprintln!("{error}");
                }
            }
            if let tauri::RunEvent::Exit = event {
                use tauri::Manager;
                app.state::<studio::Studio>().desk.close();
                app.state::<l8engine::Engine>().shut_down();
                app.state::<mcp::endpoint::McpEndpoint>().stop();
                app.state::<handover::commands::Handover>().stop();
                app.state::<collab::commands::Collab>().stop();
            }
            preview::cleanup_on_exit(app, &event);
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = &event {
                use tauri::Manager;
                let files = urls.iter().filter_map(|url| url.to_file_path().ok());
                app.state::<handover::commands::Handover>().open_files(app, files);
            }
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = event
            {
                api.prevent_exit();
                desktop::emit_action(app, "desktop.quit");
            }
        });
}
