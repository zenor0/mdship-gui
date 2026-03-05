mod runtime;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            runtime::commands::detect_mdship_binaries,
            runtime::commands::create_mdship_workspace,
            runtime::commands::list_workspace_files,
            runtime::commands::read_workspace_text_file,
            runtime::commands::read_workspace_file_base64,
            runtime::commands::pick_markdown_file,
            runtime::commands::pick_asset_folder,
            runtime::commands::export_workspace_file,
            runtime::commands::export_workspace_directory,
            runtime::commands::run_mdship_command,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
