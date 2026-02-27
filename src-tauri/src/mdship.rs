use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Command;

const ALLOWED_SUBCOMMANDS: &[&str] = &["check", "profiles", "pack", "convert", "ship"];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdshipCommandRequest {
    pub mdship_path: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MdshipCommandOutput {
    pub ok: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub binary_path: String,
    pub args: Vec<String>,
}

#[tauri::command]
pub fn run_mdship_command(request: MdshipCommandRequest) -> Result<MdshipCommandOutput, String> {
    if request.args.is_empty() {
        return Err("mdship args cannot be empty".into());
    }

    let subcommand = request.args[0].trim().to_ascii_lowercase();
    if !ALLOWED_SUBCOMMANDS.contains(&subcommand.as_str()) {
        return Err(format!(
            "unsupported mdship subcommand: {subcommand} (allowed: {})",
            ALLOWED_SUBCOMMANDS.join(", ")
        ));
    }

    let binary = resolve_binary_path(request.mdship_path);
    let mut command = Command::new(&binary);
    command.args(&request.args);

    if let Some(cwd) = request
        .cwd
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        command.current_dir(cwd);
    }

    let output = command
        .output()
        .map_err(|err| format!("failed to run {}: {err}", binary.display()))?;

    Ok(MdshipCommandOutput {
        ok: output.status.success(),
        exit_code: output.status.code(),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
        binary_path: binary.display().to_string(),
        args: request.args,
    })
}

#[tauri::command]
pub fn detect_mdship_binaries() -> Vec<String> {
    let mut candidates: Vec<String> = Vec::new();

    if let Ok(value) = std::env::var("MDSHIP_BIN") {
        let trimmed = value.trim();
        if !trimmed.is_empty() {
            push_unique_candidate(&mut candidates, trimmed.to_string());
        }
    }

    for candidate in default_binary_candidates() {
        if candidate.is_file() {
            push_unique_candidate(&mut candidates, candidate.display().to_string());
        }
    }

    push_unique_candidate(&mut candidates, "mdship".to_string());
    candidates
}

fn resolve_binary_path(configured: Option<String>) -> PathBuf {
    if let Some(value) = configured
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        return PathBuf::from(value);
    }

    for candidate in default_binary_candidates() {
        if candidate.is_file() {
            return candidate;
        }
    }

    PathBuf::from("mdship")
}

fn default_binary_candidates() -> Vec<PathBuf> {
    let mut candidates = Vec::new();

    if let Ok(manifest_dir) = std::env::var("CARGO_MANIFEST_DIR") {
        let tauri_dir = PathBuf::from(manifest_dir);
        if let Some(project_dir) = tauri_dir.parent() {
            if let Some(workspace_dir) = project_dir.parent() {
                let sibling = workspace_dir.join("mdship").join("bin").join("mdship");
                candidates.push(sibling.clone());

                #[cfg(target_os = "windows")]
                {
                    candidates.push(sibling.with_extension("exe"));
                }
            }
        }
    }

    candidates
}

fn push_unique_candidate(candidates: &mut Vec<String>, value: String) {
    if !candidates.iter().any(|item| item == &value) {
        candidates.push(value);
    }
}
