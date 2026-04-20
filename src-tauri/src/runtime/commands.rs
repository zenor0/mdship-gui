use serde_json::{json, Value};
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

use crate::runtime::binary;
use crate::runtime::settings;
use crate::runtime::tooling;
use crate::runtime::types::{
    CleanupWorkspaceCacheRequest, CleanupWorkspaceCacheResult, CreateWorkspaceOutput,
    CreateWorkspaceRequest, InstallManagedRuntimeToolRequest, ManagedRuntimeTool,
    ManagedToolConfig, MdshipCommandOutput, MdshipCommandRequest, MdshipStructuredError,
    PickedAssetFolder, PickedTextFile, ResolveResourcePathsRequest, ResolvedResourcePath,
    WorkspaceCacheSummary, WorkspaceFileEntry, WorkspaceHistoryEntry,
};
use crate::runtime::workspace;

const ALLOWED_SUBCOMMANDS: &[&str] = &["check", "profiles", "pack", "convert", "ship"];
const CLI_ERROR_JSON_PREFIX: &str = "MDSHIP_ERROR_JSON:";

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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

fn configure_mdship_command(command: &mut Command) {
    #[cfg(target_os = "windows")]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = command;
    }
}

fn prepend_paths_to_env(command: &mut Command, additional_paths: &[PathBuf]) -> Result<(), String> {
    if additional_paths.is_empty() {
        return Ok(());
    }

    let current_path = std::env::var_os("PATH").unwrap_or_default();
    let mut merged_paths = additional_paths.to_vec();
    merged_paths.extend(std::env::split_paths(&current_path));
    let joined = std::env::join_paths(merged_paths)
        .map_err(|err| format!("failed to compose PATH for managed tools: {err}"))?;
    command.env("PATH", joined);
    Ok(())
}

fn format_command_line(binary_path: &str, args: &[String]) -> String {
    fn quote_shell_arg(value: &str) -> String {
        if value.is_empty() {
            return "''".to_string();
        }
        if value
            .chars()
            .all(|character| matches!(character, 'a'..='z' | 'A'..='Z' | '0'..='9' | '_' | '.' | '/' | '\\' | ':' | '@' | '%' | '+' | '=' | ',' | '-'))
        {
            return value.to_string();
        }
        format!("'{}'", value.replace('\'', "'\\''"))
    }

    std::iter::once(binary_path.to_string())
        .chain(args.iter().cloned())
        .map(|item| quote_shell_arg(&item))
        .collect::<Vec<String>>()
        .join(" ")
}

fn ensure_app_log_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let path = app
        .path()
        .app_log_dir()
        .map_err(|err| format!("failed to resolve app log directory: {err}"))?;
    fs::create_dir_all(&path).map_err(|err| {
        format!(
            "failed to create app log directory {}: {err}",
            path.display()
        )
    })?;
    Ok(path)
}

fn reveal_path_in_system_file_manager(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut command = Command::new("explorer");
        command.arg(path);
        command
    };

    #[cfg(target_os = "macos")]
    let mut command = {
        let mut command = Command::new("open");
        command.arg(path);
        command
    };

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut command = {
        let mut command = Command::new("xdg-open");
        command.arg(path);
        command
    };

    command
        .spawn()
        .map_err(|err| format!("failed to open {}: {err}", path.display()))?;

    Ok(())
}

fn run_mdship_command_blocking(
    app: AppHandle,
    request: MdshipCommandRequest,
) -> MdshipCommandOutput {
    let debug_logs = request.debug_logs;
    let managed_tool_config = request.managed_tool_config.clone();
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

    let managed_mdship_path =
        match tooling::resolve_managed_tool_binary(&app, "mdship", managed_tool_config.as_ref()) {
            Ok(value) => value,
            Err(err) => {
                let error = build_bridge_error(
                    "BRIDGE_BINARY_RESOLUTION_FAILED",
                    Some("binaryMissing"),
                    err.clone(),
                    None,
                );
                return make_failed_output(requested_binary_path, request.args, err, error);
            }
        };
    let binary_path = binary::resolve_binary_path(
        request.mdship_path.as_deref(),
        managed_mdship_path.as_deref(),
    );
    let mut command = Command::new(&binary_path);
    configure_mdship_command(&mut command);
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

    let managed_tool_paths =
        match tooling::collect_managed_tool_bin_dirs(&app, managed_tool_config.as_ref()) {
            Ok(value) => value,
            Err(err) => {
                let error =
                    build_bridge_error("BRIDGE_MANAGED_TOOL_PATH_FAILED", None, err.clone(), None);
                return make_failed_output(
                    binary_path.display().to_string(),
                    request.args,
                    err,
                    error,
                );
            }
        };
    if let Err(err) = prepend_paths_to_env(&mut command, &managed_tool_paths) {
        let error = build_bridge_error("BRIDGE_MANAGED_TOOL_PATH_FAILED", None, err.clone(), None);
        return make_failed_output(binary_path.display().to_string(), request.args, err, error);
    }

    if debug_logs {
        let command_line = format_command_line(&binary_path.display().to_string(), &request.args);
        let cwd_suffix = request
            .cwd
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(|value| format!(" (cwd: {value})"))
            .unwrap_or_default();
        log::info!(target: "mdship.runtime", "running command: {command_line}{cwd_suffix}");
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

    let stdout_preview = first_non_empty_line(&stdout).unwrap_or_else(|| "-".to_string());
    let stderr_preview = first_non_empty_line(&stderr).unwrap_or_else(|| "-".to_string());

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

    if debug_logs || !ok {
        if ok {
            log::info!(
                target: "mdship.runtime",
                "command finished ok (exit_code={exit_code:?}, stdout={stdout_preview}, stderr={stderr_preview})"
            );
        } else {
            log::warn!(
                target: "mdship.runtime",
                "command failed (exit_code={exit_code:?}, stdout={stdout_preview}, stderr={stderr_preview})"
            );
        }
    }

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
pub async fn run_mdship_command(
    app: AppHandle,
    request: MdshipCommandRequest,
) -> MdshipCommandOutput {
    let requested_binary_path = request
        .mdship_path
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("mdship")
        .to_string();
    let requested_args = request.args.clone();

    match tauri::async_runtime::spawn_blocking(move || run_mdship_command_blocking(app, request))
        .await
    {
        Ok(output) => output,
        Err(err) => {
            let message = format!("mdship command task failed: {err}");
            let error = build_bridge_error(
                "BRIDGE_TASK_JOIN_FAILED",
                None,
                message.clone(),
                Some(json!({
                    "joinError": err.to_string(),
                })),
            );
            make_failed_output(requested_binary_path, requested_args, message, error)
        }
    }
}

#[tauri::command]
pub fn open_main_devtools(app: AppHandle) -> Result<(), String> {
    #[cfg(debug_assertions)]
    {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| "main window is not available".to_string())?;
        window.open_devtools();
        return Ok(());
    }

    #[cfg(not(debug_assertions))]
    {
        let _ = app;
        Err("Devtools are only available in debug builds. Use `pnpm tauri build --debug` or `pnpm tauri:dev`.".to_string())
    }
}

#[tauri::command]
pub fn get_app_log_dir(app: AppHandle) -> Result<String, String> {
    let path = ensure_app_log_dir(&app)?;
    Ok(path.display().to_string())
}

#[tauri::command]
pub fn reveal_app_log_dir(app: AppHandle) -> Result<String, String> {
    let path = ensure_app_log_dir(&app)?;
    reveal_path_in_system_file_manager(&path)?;
    Ok(path.display().to_string())
}

#[tauri::command]
pub fn load_app_settings(app: AppHandle) -> Result<Option<Value>, String> {
    settings::load_settings(&app)
}

#[tauri::command]
pub fn save_app_settings(app: AppHandle, settings: Value) -> Result<(), String> {
    settings::save_settings(&app, settings)
}

#[tauri::command]
pub fn detect_mdship_binaries(
    app: AppHandle,
    config: Option<ManagedToolConfig>,
) -> Result<Vec<String>, String> {
    let mut managed_candidates = Vec::new();
    if let Some(path) = tooling::resolve_managed_tool_binary(&app, "mdship", config.as_ref())? {
        managed_candidates.push(path);
    }
    Ok(binary::detect_binaries(&managed_candidates))
}

#[tauri::command]
pub fn list_managed_runtime_tools(
    app: AppHandle,
    config: Option<ManagedToolConfig>,
) -> Result<Vec<ManagedRuntimeTool>, String> {
    tooling::list_managed_tools(&app, config.as_ref())
}

#[tauri::command]
pub fn install_managed_runtime_tool(
    app: AppHandle,
    request: InstallManagedRuntimeToolRequest,
) -> Result<ManagedRuntimeTool, String> {
    tooling::install_managed_tool(&app, &request)
}

#[tauri::command]
pub fn create_mdship_workspace(
    app: AppHandle,
    request: CreateWorkspaceRequest,
) -> Result<CreateWorkspaceOutput, String> {
    workspace::create_workspace(&app, request)
}

#[tauri::command]
pub fn list_workspace_files(
    app: AppHandle,
    root_dir: String,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    workspace::list_workspace_files(&app, &root_dir)
}

#[tauri::command]
pub fn list_workspace_history(app: AppHandle) -> Result<Vec<WorkspaceHistoryEntry>, String> {
    workspace::list_workspace_history(&app)
}

#[tauri::command]
pub fn get_workspace_cache_summary(app: AppHandle) -> Result<WorkspaceCacheSummary, String> {
    workspace::workspace_cache_summary(&app)
}

#[tauri::command]
pub fn cleanup_workspace_cache(
    app: AppHandle,
    request: CleanupWorkspaceCacheRequest,
) -> Result<CleanupWorkspaceCacheResult, String> {
    workspace::cleanup_workspace_cache(&app, request)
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
pub fn resolve_resource_paths(
    request: ResolveResourcePathsRequest,
) -> Result<Vec<ResolvedResourcePath>, String> {
    workspace::resolve_resource_paths(&request.roots, &request.resource_paths)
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
pub fn pick_directory() -> Result<Option<String>, String> {
    let picked = rfd::FileDialog::new().pick_folder();
    Ok(picked.map(|path| path.display().to_string()))
}

#[tauri::command]
pub fn pick_file() -> Result<Option<String>, String> {
    let picked = rfd::FileDialog::new().pick_file();
    Ok(picked.map(|path| path.display().to_string()))
}

#[tauri::command]
pub fn pick_bibliography_file() -> Result<Option<String>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Bibliography", &["bib"])
        .pick_file();
    Ok(picked.map(|path| path.display().to_string()))
}

#[tauri::command]
pub fn pick_cli_config_file() -> Result<Option<String>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Config", &["yaml", "yml", "json"])
        .pick_file();
    Ok(picked.map(|path| path.display().to_string()))
}

#[tauri::command]
pub fn pick_template_file() -> Result<Option<String>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Templates", &["docx", "typst", "tex", "html", "htm"])
        .pick_file();
    Ok(picked.map(|path| path.display().to_string()))
}

#[tauri::command]
pub fn export_workspace_file(
    path: String,
    suggested_name: Option<String>,
    target_dir: Option<String>,
) -> Result<Option<String>, String> {
    workspace::export_workspace_file(&path, suggested_name.as_deref(), target_dir.as_deref())
}

#[tauri::command]
pub fn export_workspace_directory(
    path: String,
    suggested_name: Option<String>,
    target_dir: Option<String>,
) -> Result<Option<String>, String> {
    workspace::export_workspace_directory(&path, suggested_name.as_deref(), target_dir.as_deref())
}
