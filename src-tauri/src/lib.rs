mod mdship;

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
            mdship::detect_mdship_binaries,
            mdship::create_mdship_workspace,
            mdship::list_workspace_files,
            mdship::read_workspace_text_file,
            mdship::run_mdship_command,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
