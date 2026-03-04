use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

const ALLOWED_SUBCOMMANDS: &[&str] = &["check", "profiles", "pack", "convert", "ship"];
const TEXT_PREVIEW_LIMIT_BYTES: usize = 262_144;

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

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceAssetInput {
    pub id: String,
    pub file_name: String,
    pub base64: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateWorkspaceRequest {
    pub project_name: Option<String>,
    pub markdown_file_name: String,
    pub markdown_content: String,
    pub bibliography_file_name: Option<String>,
    pub bibliography_content: Option<String>,
    #[serde(default)]
    pub assets: Vec<WorkspaceAssetInput>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceAssetPath {
    pub id: String,
    pub file_name: String,
    pub path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateWorkspaceOutput {
    pub workspace_dir: String,
    pub input_markdown_path: String,
    pub bibliography_path: Option<String>,
    pub assets_dir: String,
    pub asset_paths: Vec<WorkspaceAssetPath>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileEntry {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub file_type: String,
    pub extension: Option<String>,
    pub content: Option<String>,
    pub children: Option<Vec<WorkspaceFileEntry>>,
    pub path: String,
    pub size: Option<u64>,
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

#[tauri::command]
pub fn create_mdship_workspace(
    request: CreateWorkspaceRequest,
) -> Result<CreateWorkspaceOutput, String> {
    let project_name = sanitize_project_name(request.project_name.as_deref().unwrap_or("project"));
    let unique_suffix = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or(0);
    let workspace_dir =
        std::env::temp_dir().join(format!("mdship-gui-{project_name}-{unique_suffix}"));

    let input_dir = workspace_dir.join("input");
    let assets_dir = workspace_dir.join("assets");
    fs::create_dir_all(&input_dir).map_err(|err| {
        format!(
            "failed to create input directory {}: {err}",
            input_dir.display()
        )
    })?;
    fs::create_dir_all(&assets_dir).map_err(|err| {
        format!(
            "failed to create assets directory {}: {err}",
            assets_dir.display()
        )
    })?;

    let markdown_file_name = sanitize_file_name(&request.markdown_file_name, "document.md");
    let markdown_path = input_dir.join(markdown_file_name);
    fs::write(&markdown_path, request.markdown_content).map_err(|err| {
        format!(
            "failed to write markdown file {}: {err}",
            markdown_path.display()
        )
    })?;

    let bibliography_path = if let Some(content) = request.bibliography_content {
        let file_name = sanitize_file_name(
            request
                .bibliography_file_name
                .as_deref()
                .unwrap_or("bibliography.bib"),
            "bibliography.bib",
        );
        let path = input_dir.join(file_name);
        fs::write(&path, content).map_err(|err| {
            format!(
                "failed to write bibliography file {}: {err}",
                path.display()
            )
        })?;
        Some(path)
    } else {
        None
    };

    let mut asset_paths = Vec::with_capacity(request.assets.len());
    for asset in request.assets {
        let file_name = sanitize_file_name(&asset.file_name, "asset.bin");
        let unique_name = dedupe_file_name(&assets_dir, &file_name);
        let file_path = assets_dir.join(&unique_name);
        let payload = decode_base64_payload(&asset.base64)?;
        fs::write(&file_path, payload)
            .map_err(|err| format!("failed to write asset {}: {err}", file_path.display()))?;

        asset_paths.push(WorkspaceAssetPath {
            id: asset.id,
            file_name: unique_name,
            path: file_path.display().to_string(),
        });
    }

    Ok(CreateWorkspaceOutput {
        workspace_dir: workspace_dir.display().to_string(),
        input_markdown_path: markdown_path.display().to_string(),
        bibliography_path: bibliography_path.map(|path| path.display().to_string()),
        assets_dir: assets_dir.display().to_string(),
        asset_paths,
    })
}

#[tauri::command]
pub fn list_workspace_files(root_dir: String) -> Result<Vec<WorkspaceFileEntry>, String> {
    let root = PathBuf::from(root_dir.trim());
    if !root.exists() {
        return Err(format!("workspace does not exist: {}", root.display()));
    }
    if !root.is_dir() {
        return Err(format!("workspace is not a directory: {}", root.display()));
    }

    collect_workspace_entries(&root, &root)
}

#[tauri::command]
pub fn read_workspace_text_file(path: String) -> Result<String, String> {
    let file_path = PathBuf::from(path.trim());
    if !file_path.exists() {
        return Err(format!("file does not exist: {}", file_path.display()));
    }
    let bytes = fs::read(&file_path)
        .map_err(|err| format!("failed to read file {}: {err}", file_path.display()))?;

    let clipped = if bytes.len() > TEXT_PREVIEW_LIMIT_BYTES {
        &bytes[..TEXT_PREVIEW_LIMIT_BYTES]
    } else {
        &bytes
    };
    let mut text = String::from_utf8_lossy(clipped).into_owned();
    if bytes.len() > TEXT_PREVIEW_LIMIT_BYTES {
        text.push_str("\n\n... (truncated)");
    }
    Ok(text)
}

fn collect_workspace_entries(
    root: &Path,
    current: &Path,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let mut directories: Vec<WorkspaceFileEntry> = Vec::new();
    let mut files: Vec<WorkspaceFileEntry> = Vec::new();

    let read_dir = fs::read_dir(current)
        .map_err(|err| format!("failed to list directory {}: {err}", current.display()))?;

    for entry_result in read_dir {
        let entry = entry_result.map_err(|err| {
            format!(
                "failed to read directory entry in {}: {err}",
                current.display()
            )
        })?;
        let path = entry.path();
        let metadata = entry
            .metadata()
            .map_err(|err| format!("failed to read metadata {}: {err}", path.display()))?;

        if metadata.is_dir() {
            directories.push(build_directory_entry(root, &path)?);
        } else {
            files.push(build_file_entry(root, &path, metadata.len())?);
        }
    }

    directories.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    directories.extend(files);
    Ok(directories)
}

fn build_directory_entry(root: &Path, path: &Path) -> Result<WorkspaceFileEntry, String> {
    let children = collect_workspace_entries(root, path)?;
    let (display_path, id) = make_display_path(root, path);
    let name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("folder")
        .to_string();

    Ok(WorkspaceFileEntry {
        id,
        name,
        file_type: "folder".to_string(),
        extension: None,
        content: None,
        children: Some(children),
        path: display_path,
        size: None,
    })
}

fn build_file_entry(root: &Path, path: &Path, size: u64) -> Result<WorkspaceFileEntry, String> {
    let (display_path, id) = make_display_path(root, path);
    let name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("file")
        .to_string();

    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());

    let content = if extension.as_deref().map(is_text_extension).unwrap_or(false) {
        Some(read_file_preview(path)?)
    } else {
        None
    };

    Ok(WorkspaceFileEntry {
        id,
        name,
        file_type: "file".to_string(),
        extension,
        content,
        children: None,
        path: display_path,
        size: Some(size),
    })
}

fn read_file_preview(path: &Path) -> Result<String, String> {
    let bytes =
        fs::read(path).map_err(|err| format!("failed to read {}: {err}", path.display()))?;
    let clipped = if bytes.len() > TEXT_PREVIEW_LIMIT_BYTES {
        &bytes[..TEXT_PREVIEW_LIMIT_BYTES]
    } else {
        &bytes
    };

    let mut text = String::from_utf8_lossy(clipped).into_owned();
    if bytes.len() > TEXT_PREVIEW_LIMIT_BYTES {
        text.push_str("\n\n... (truncated)");
    }
    Ok(text)
}

fn is_text_extension(extension: &str) -> bool {
    matches!(
        extension,
        "md" | "markdown" | "json" | "txt" | "typ" | "yaml" | "yml" | "bib" | "log"
    )
}

fn make_display_path(root: &Path, path: &Path) -> (String, String) {
    let relative = path
        .strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");

    let display = if relative.is_empty() {
        "/".to_string()
    } else {
        format!("/{relative}")
    };

    (display.clone(), display)
}

fn decode_base64_payload(value: &str) -> Result<Vec<u8>, String> {
    let payload = value
        .split_once(',')
        .map(|(_, tail)| tail)
        .unwrap_or(value)
        .trim();

    BASE64_STANDARD
        .decode(payload)
        .map_err(|err| format!("invalid base64 payload: {err}"))
}

fn dedupe_file_name(directory: &Path, file_name: &str) -> String {
    let path = Path::new(file_name);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("file");
    let ext = path.extension().and_then(|value| value.to_str());

    let mut attempt = file_name.to_string();
    let mut index = 1;
    while directory.join(&attempt).exists() {
        attempt = match ext {
            Some(value) => format!("{stem}-{index}.{value}"),
            None => format!("{stem}-{index}"),
        };
        index += 1;
    }
    attempt
}

fn sanitize_file_name(input: &str, fallback: &str) -> String {
    let trimmed = input.trim().replace('\\', "/");
    let candidate = trimmed.rsplit('/').next().unwrap_or(fallback);
    let mut sanitized = String::new();

    for ch in candidate.chars() {
        if ch.is_ascii_alphanumeric() || ch == '.' || ch == '-' || ch == '_' {
            sanitized.push(ch);
        } else {
            sanitized.push('_');
        }
    }

    if sanitized.is_empty() || sanitized == "." || sanitized == ".." {
        fallback.to_string()
    } else {
        sanitized
    }
}

fn sanitize_project_name(input: &str) -> String {
    let mut sanitized = String::new();
    for ch in input.trim().chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            sanitized.push(ch.to_ascii_lowercase());
        } else if ch.is_whitespace() {
            sanitized.push('-');
        }
    }

    let compact = sanitized.trim_matches('-');
    if compact.is_empty() {
        "project".to_string()
    } else {
        compact.to_string()
    }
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
    let mut search_roots = Vec::new();

    if let Ok(current_dir) = std::env::current_dir() {
        collect_ancestor_roots(&mut search_roots, current_dir, 4);
    }

    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(exe_dir) = current_exe.parent() {
            collect_ancestor_roots(&mut search_roots, exe_dir.to_path_buf(), 4);
        }
    }

    if let Some(manifest_dir) = option_env!("CARGO_MANIFEST_DIR") {
        collect_ancestor_roots(&mut search_roots, PathBuf::from(manifest_dir), 4);
    }

    for root in &search_roots {
        push_workspace_binary_candidates(&mut candidates, root);
    }

    push_path_env_candidates(&mut candidates);
    candidates
}

fn push_unique_candidate(candidates: &mut Vec<String>, value: String) {
    if !candidates.iter().any(|item| item == &value) {
        candidates.push(value);
    }
}

fn collect_ancestor_roots(collection: &mut Vec<PathBuf>, start: PathBuf, depth: usize) {
    let mut current = Some(start);
    for _ in 0..=depth {
        let Some(path) = current else {
            break;
        };
        push_unique_path(collection, path.clone());
        current = path.parent().map(|parent| parent.to_path_buf());
    }
}

fn push_workspace_binary_candidates(candidates: &mut Vec<PathBuf>, root: &Path) {
    for binary_name in mdship_binary_names() {
        push_unique_path(
            candidates,
            root.join("mdship").join("bin").join(binary_name),
        );
        push_unique_path(candidates, root.join("bin").join(binary_name));
    }
}

fn push_path_env_candidates(candidates: &mut Vec<PathBuf>) {
    let Some(path_env) = std::env::var_os("PATH") else {
        return;
    };

    for directory in std::env::split_paths(&path_env) {
        for binary_name in mdship_binary_names() {
            let candidate = directory.join(binary_name);
            if candidate.is_file() {
                push_unique_path(candidates, candidate);
            }
        }
    }
}

fn push_unique_path(collection: &mut Vec<PathBuf>, candidate: PathBuf) {
    if !collection.iter().any(|item| item == &candidate) {
        collection.push(candidate);
    }
}

fn mdship_binary_names() -> &'static [&'static str] {
    #[cfg(target_os = "windows")]
    {
        &["mdship.exe", "mdship"]
    }

    #[cfg(not(target_os = "windows"))]
    {
        &["mdship"]
    }
}
