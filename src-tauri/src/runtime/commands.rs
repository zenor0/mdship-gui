use std::fs;
use std::process::Command;

use crate::runtime::binary;
use crate::runtime::types::{
    CreateWorkspaceOutput, CreateWorkspaceRequest, MdshipCommandOutput, MdshipCommandRequest,
    PickedTextFile, WorkspaceFileEntry,
};
use crate::runtime::workspace;

const ALLOWED_SUBCOMMANDS: &[&str] = &["check", "profiles", "pack", "convert", "ship"];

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

    let binary_path = binary::resolve_binary_path(request.mdship_path.as_deref());
    let mut command = Command::new(&binary_path);
    command.args(&request.args);
    command.env("NO_COLOR", "1");
    command.env("CLICOLOR", "0");
    command.env("CLICOLOR_FORCE", "0");
    command.env("TERM", "dumb");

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
        .map_err(|err| format!("failed to run {}: {err}", binary_path.display()))?;

    Ok(MdshipCommandOutput {
        ok: output.status.success(),
        exit_code: output.status.code(),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
        binary_path: binary_path.display().to_string(),
        args: request.args,
    })
}

#[tauri::command]
pub fn detect_mdship_binaries() -> Vec<String> {
    binary::detect_binaries()
}

#[tauri::command]
pub fn create_mdship_workspace(
    request: CreateWorkspaceRequest,
) -> Result<CreateWorkspaceOutput, String> {
    workspace::create_workspace(request)
}

#[tauri::command]
pub fn list_workspace_files(root_dir: String) -> Result<Vec<WorkspaceFileEntry>, String> {
    workspace::list_workspace_files(&root_dir)
}

#[tauri::command]
pub fn read_workspace_text_file(path: String) -> Result<String, String> {
    workspace::read_workspace_text_file(&path)
}

#[tauri::command]
pub fn read_workspace_file_base64(path: String) -> Result<String, String> {
    workspace::read_workspace_file_base64(&path)
}

#[tauri::command]
pub fn pick_markdown_file() -> Result<Option<PickedTextFile>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Markdown", &["md", "markdown"])
        .pick_file();

    let Some(path) = picked else {
        return Ok(None);
    };

    let content_bytes = fs::read(&path)
        .map_err(|err| format!("failed to read selected file {}: {err}", path.display()))?;
    let content = String::from_utf8_lossy(&content_bytes).into_owned();
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("document.md")
        .to_string();

    Ok(Some(PickedTextFile {
        path: path.display().to_string(),
        file_name,
        content,
    }))
}
