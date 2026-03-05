use serde_json::{json, Value};
use std::fs;
use std::io::ErrorKind;
use std::process::Command;

use crate::runtime::binary;
use crate::runtime::types::{
    CreateWorkspaceOutput, CreateWorkspaceRequest, MdshipCommandOutput, MdshipCommandRequest,
    MdshipStructuredError, PickedAssetFolder, PickedTextFile, WorkspaceFileEntry,
};
use crate::runtime::workspace;

const ALLOWED_SUBCOMMANDS: &[&str] = &["check", "profiles", "pack", "convert", "ship"];
const CLI_ERROR_JSON_PREFIX: &str = "MDSHIP_ERROR_JSON:";

fn build_bridge_error(
    code: &str,
    kind: Option<&str>,
    message: String,
    details: Option<Value>,
) -> MdshipStructuredError {
    MdshipStructuredError {
        source: "bridge".to_string(),
        code: code.to_string(),
        kind: kind.map(str::to_string),
        message,
        suggestions: Vec::new(),
        details,
    }
}

fn build_cli_error(
    code: &str,
    kind: Option<&str>,
    message: String,
    details: Option<Value>,
) -> MdshipStructuredError {
    MdshipStructuredError {
        source: "cli".to_string(),
        code: code.to_string(),
        kind: kind.map(str::to_string),
        message,
        suggestions: Vec::new(),
        details,
    }
}

fn make_failed_output(
    binary_path: String,
    args: Vec<String>,
    stderr: String,
    error: MdshipStructuredError,
) -> MdshipCommandOutput {
    MdshipCommandOutput {
        ok: false,
        exit_code: None,
        stdout: String::new(),
        stderr,
        binary_path,
        args,
        error: Some(error),
    }
}

fn first_non_empty_line(value: &str) -> Option<String> {
    value
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(str::to_string)
}

fn summarize_non_zero_exit(stderr: &str, stdout: &str, exit_code: Option<i32>) -> String {
    if let Some(message) = first_non_empty_line(stderr) {
        return message;
    }
    if let Some(message) = first_non_empty_line(stdout) {
        return message;
    }

    match exit_code {
        Some(code) => format!("mdship command failed with exit code {code}."),
        None => "mdship command failed with non-zero exit status.".to_string(),
    }
}

fn parse_cli_structured_error(stdout: &str, stderr: &str) -> Option<MdshipStructuredError> {
    parse_cli_structured_error_from_stream(stderr)
        .or_else(|| parse_cli_structured_error_from_stream(stdout))
}

fn parse_cli_structured_error_from_stream(stream: &str) -> Option<MdshipStructuredError> {
    for line in stream.lines().rev() {
        if let Some(parsed) = parse_cli_structured_error_line(line) {
            return Some(parsed);
        }
    }

    parse_cli_structured_error_payload(stream.trim())
}

fn parse_cli_structured_error_line(line: &str) -> Option<MdshipStructuredError> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Some(payload) = trimmed.strip_prefix(CLI_ERROR_JSON_PREFIX).map(str::trim) {
        return parse_cli_structured_error_payload(payload);
    }

    parse_cli_structured_error_payload(trimmed)
}

fn parse_cli_structured_error_payload(payload: &str) -> Option<MdshipStructuredError> {
    if payload.is_empty() {
        return None;
    }

    let value: Value = serde_json::from_str(payload).ok()?;
    parse_cli_structured_error_value(&value)
}

fn parse_cli_structured_error_value(value: &Value) -> Option<MdshipStructuredError> {
    if let Some(inner) = value.get("error") {
        return parse_cli_structured_error_object(inner);
    }
    parse_cli_structured_error_object(value)
}

fn parse_cli_structured_error_object(value: &Value) -> Option<MdshipStructuredError> {
    let object = value.as_object()?;
    let code = object
        .get("code")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())?;

    let message = object
        .get("message")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("mdship command failed")
        .to_string();

    let source = object
        .get("source")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("cli")
        .to_string();

    let kind = object
        .get("kind")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);

    let suggestions = object
        .get("suggestions")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
                .collect::<Vec<String>>()
        })
        .unwrap_or_default();

    let details = object.get("details").cloned();

    Some(MdshipStructuredError {
        source,
        code: code.to_string(),
        kind,
        message,
        suggestions,
        details,
    })
}

#[tauri::command]
pub fn run_mdship_command(request: MdshipCommandRequest) -> MdshipCommandOutput {
    let requested_binary_path = request
        .mdship_path
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("mdship")
        .to_string();

    if request.args.is_empty() {
        let message = "mdship args cannot be empty".to_string();
        let error = build_bridge_error(
            "BRIDGE_EMPTY_ARGS",
            Some("flagInvalid"),
            message.clone(),
            Some(json!({
                "allowedSubcommands": ALLOWED_SUBCOMMANDS,
            })),
        );
        return make_failed_output(requested_binary_path, request.args, message, error);
    }

    let subcommand = request.args[0].trim().to_ascii_lowercase();
    if !ALLOWED_SUBCOMMANDS.contains(&subcommand.as_str()) {
        let message = format!(
            "unsupported mdship subcommand: {subcommand} (allowed: {})",
            ALLOWED_SUBCOMMANDS.join(", ")
        );
        let error = build_bridge_error(
            "BRIDGE_UNSUPPORTED_SUBCOMMAND",
            Some("flagInvalid"),
            message.clone(),
            Some(json!({
                "subcommand": subcommand,
                "allowedSubcommands": ALLOWED_SUBCOMMANDS,
            })),
        );
        return make_failed_output(requested_binary_path, request.args, message, error);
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

    let output = match command.output() {
        Ok(output) => output,
        Err(err) => {
            let error_kind = err.kind();
            let (code, kind) = match error_kind {
                ErrorKind::NotFound => ("BRIDGE_BINARY_NOT_FOUND", Some("binaryMissing")),
                ErrorKind::PermissionDenied => {
                    ("BRIDGE_PERMISSION_DENIED", Some("permissionDenied"))
                }
                _ => ("BRIDGE_SPAWN_FAILED", None),
            };
            let message = format!("failed to run {}: {err}", binary_path.display());
            let error = build_bridge_error(
                code,
                kind,
                message.clone(),
                Some(json!({
                    "ioErrorKind": format!("{error_kind:?}"),
                })),
            );
            return make_failed_output(
                binary_path.display().to_string(),
                request.args,
                message,
                error,
            );
        }
    };

    let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
    let stderr = String::from_utf8_lossy(&output.stderr).into_owned();
    let exit_code = output.status.code();
    let ok = output.status.success();

    let error = if ok {
        None
    } else {
        parse_cli_structured_error(&stdout, &stderr).or_else(|| {
            let message = summarize_non_zero_exit(&stderr, &stdout, exit_code);
            Some(build_cli_error(
                "CLI_NON_ZERO_EXIT",
                None,
                message,
                Some(json!({
                    "exitCode": exit_code,
                })),
            ))
        })
    };

    MdshipCommandOutput {
        ok,
        exit_code,
        stdout,
        stderr,
        binary_path: binary_path.display().to_string(),
        args: request.args,
        error,
    }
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

#[tauri::command]
pub fn pick_asset_folder() -> Result<Option<PickedAssetFolder>, String> {
    let picked = rfd::FileDialog::new().pick_folder();

    let Some(path) = picked else {
        return Ok(None);
    };

    let folder_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("folder")
        .to_string();

    Ok(Some(PickedAssetFolder {
        path: path.display().to_string(),
        folder_name,
    }))
}

#[tauri::command]
pub fn export_workspace_file(
    path: String,
    suggested_name: Option<String>,
) -> Result<Option<String>, String> {
    workspace::export_workspace_file(&path, suggested_name.as_deref())
}

#[tauri::command]
pub fn export_workspace_directory(
    path: String,
    suggested_name: Option<String>,
) -> Result<Option<String>, String> {
    workspace::export_workspace_directory(&path, suggested_name.as_deref())
}
