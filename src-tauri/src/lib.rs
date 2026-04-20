mod runtime;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .clear_targets()
                .level(log::LevelFilter::Info)
                .targets([
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir {
                        file_name: Some("mdship-gui".to_string()),
                    }),
                ])
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            runtime::commands::detect_mdship_binaries,
            runtime::commands::list_managed_runtime_tools,
            runtime::commands::install_managed_runtime_tool,
            runtime::commands::create_mdship_workspace,
            runtime::commands::list_workspace_files,
            runtime::commands::list_workspace_history,
            runtime::commands::get_workspace_cache_summary,
            runtime::commands::cleanup_workspace_cache,
            runtime::commands::read_workspace_text_file,
            runtime::commands::read_workspace_file_base64,
            runtime::commands::resolve_resource_paths,
            runtime::commands::open_main_devtools,
            runtime::commands::get_app_log_dir,
            runtime::commands::reveal_app_log_dir,
            runtime::commands::load_app_settings,
            runtime::commands::save_app_settings,
            runtime::commands::pick_markdown_file,
            runtime::commands::pick_asset_folder,
            runtime::commands::pick_directory,
            runtime::commands::pick_file,
            runtime::commands::pick_bibliography_file,
            runtime::commands::pick_cli_config_file,
            runtime::commands::pick_template_file,
            runtime::commands::export_workspace_file,
            runtime::commands::export_workspace_directory,
            runtime::commands::run_mdship_command,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
