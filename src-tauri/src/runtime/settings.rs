use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const SETTINGS_FILE_NAME: &str = "settings.json";

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|err| format!("failed to resolve app config dir: {err}"))?;
    Ok(config_dir.join(SETTINGS_FILE_NAME))
}

pub fn load_settings(app: &AppHandle) -> Result<Option<Value>, String> {
    let path = settings_file_path(app)?;
    if !path.exists() {
        return Ok(None);
    }
    if !path.is_file() {
        return Err(format!("settings path is not a file: {}", path.display()));
    }

    let content =
        fs::read(&path).map_err(|err| format!("failed to read {}: {err}", path.display()))?;
    let value = serde_json::from_slice::<Value>(&content)
        .map_err(|err| format!("failed to parse {}: {err}", path.display()))?;
    if !value.is_object() {
        return Err(format!(
            "settings file must contain a json object: {}",
            path.display()
        ));
    }

    Ok(Some(value))
}

pub fn save_settings(app: &AppHandle, settings: Value) -> Result<(), String> {
    if !settings.is_object() {
        return Err("settings payload must be a json object".to_string());
    }

    let path = settings_file_path(app)?;
    let Some(parent) = path.parent() else {
        return Err(format!(
            "settings path has no parent directory: {}",
            path.display()
        ));
    };
    fs::create_dir_all(parent)
        .map_err(|err| format!("failed to create {}: {err}", parent.display()))?;

    let payload = serde_json::to_vec_pretty(&settings)
        .map_err(|err| format!("failed to serialize settings: {err}"))?;
    fs::write(&path, payload).map_err(|err| format!("failed to write {}: {err}", path.display()))
}
