use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use rfd::FileDialog;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

use crate::runtime::types::{
    CreateWorkspaceOutput, CreateWorkspaceRequest, WorkspaceAssetPath, WorkspaceFileEntry,
};

const TEXT_PREVIEW_LIMIT_BYTES: usize = 262_144;
const BINARY_PREVIEW_LIMIT_BYTES: usize = 268_435_456;
const WORKSPACES_DIR_NAME: &str = "workspaces";

pub fn create_workspace(
    app: &AppHandle,
    request: CreateWorkspaceRequest,
) -> Result<CreateWorkspaceOutput, String> {
    let CreateWorkspaceRequest {
        project_name,
        markdown_file_name,
        markdown_content,
        bibliography_file_name,
        bibliography_content,
        assets,
    } = request;

    let project_name = sanitize_project_name(project_name.as_deref().unwrap_or("project"));
    let workspace_dir = create_workspace_dir(app, &project_name)?;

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

    let markdown_file_name = sanitize_file_name(&markdown_file_name, "document.md");
    let markdown_path = input_dir.join(markdown_file_name);
    fs::write(&markdown_path, markdown_content).map_err(|err| {
        format!(
            "failed to write markdown file {}: {err}",
            markdown_path.display()
        )
    })?;

    let bibliography_path = if let Some(content) = bibliography_content {
        let file_name = sanitize_file_name(
            bibliography_file_name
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

    let mut asset_paths = Vec::with_capacity(assets.len());
    for asset in assets {
        let file_name = sanitize_file_name(&asset.file_name, "asset.bin");
        let relative_path = sanitize_relative_asset_path(
            asset.relative_path.as_deref().unwrap_or(&file_name),
            &file_name,
        );
        let unique_relative_path = dedupe_relative_asset_path(&assets_dir, &relative_path);
        let file_path = assets_dir.join(&unique_relative_path);
        if let Some(parent) = file_path.parent() {
            fs::create_dir_all(parent).map_err(|err| {
                format!("failed to create asset parent {}: {err}", parent.display())
            })?;
        }
        let payload = decode_base64_payload(&asset.base64)?;
        fs::write(&file_path, payload)
            .map_err(|err| format!("failed to write asset {}: {err}", file_path.display()))?;
        let stored_name = unique_relative_path.to_string_lossy().replace('\\', "/");

        asset_paths.push(WorkspaceAssetPath {
            id: asset.id,
            file_name: stored_name,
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

fn create_workspace_dir(app: &AppHandle, project_name: &str) -> Result<PathBuf, String> {
    let workspaces_root = app
        .path()
        .app_cache_dir()
        .map_err(|err| format!("failed to resolve app cache dir: {err}"))?
        .join(WORKSPACES_DIR_NAME);
    fs::create_dir_all(&workspaces_root).map_err(|err| {
        format!(
            "failed to create workspaces root {}: {err}",
            workspaces_root.display()
        )
    })?;

    let unique_suffix = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or(0);
    let base_name = format!("{}-{}", project_name, unique_suffix);

    for index in 0..1000 {
        let directory_name = if index == 0 {
            base_name.clone()
        } else {
            format!("{base_name}-{index}")
        };
        let candidate = workspaces_root.join(directory_name);
        if candidate.exists() {
            continue;
        }
        fs::create_dir(&candidate).map_err(|err| {
            format!(
                "failed to create workspace directory {}: {err}",
                candidate.display()
            )
        })?;
        return Ok(candidate);
    }

    Err(format!(
        "failed to allocate workspace directory under {}",
        workspaces_root.display()
    ))
}

pub fn list_workspace_files(root_dir: &str) -> Result<Vec<WorkspaceFileEntry>, String> {
    let root = PathBuf::from(root_dir.trim());
    if !root.exists() {
        return Err(format!("workspace does not exist: {}", root.display()));
    }
    if !root.is_dir() {
        return Err(format!("workspace is not a directory: {}", root.display()));
    }

    collect_workspace_entries(&root, &root)
}

pub fn read_workspace_text_file(path: &str) -> Result<String, String> {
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

pub fn read_workspace_file_base64(path: &str) -> Result<String, String> {
    let file_path = PathBuf::from(path.trim());
    if !file_path.exists() {
        return Err(format!("file does not exist: {}", file_path.display()));
    }
    if !file_path.is_file() {
        return Err(format!("path is not a file: {}", file_path.display()));
    }

    let metadata = fs::metadata(&file_path).map_err(|err| {
        format!(
            "failed to read file metadata {}: {err}",
            file_path.display()
        )
    })?;
    if metadata.len() > BINARY_PREVIEW_LIMIT_BYTES as u64 {
        return Err(format!(
            "file is too large for preview (limit: {} MB): {}",
            BINARY_PREVIEW_LIMIT_BYTES / (1024 * 1024),
            file_path.display()
        ));
    }

    let bytes = fs::read(&file_path)
        .map_err(|err| format!("failed to read file {}: {err}", file_path.display()))?;
    Ok(BASE64_STANDARD.encode(bytes))
}

pub fn export_workspace_file(
    path: &str,
    suggested_name: Option<&str>,
) -> Result<Option<String>, String> {
    let source_path = PathBuf::from(path.trim());
    if !source_path.exists() {
        return Err(format!(
            "source file does not exist: {}",
            source_path.display()
        ));
    }
    if !source_path.is_file() {
        return Err(format!(
            "source path is not a file: {}",
            source_path.display()
        ));
    }

    let default_file_name = resolve_export_file_name(&source_path, suggested_name, "output.bin");
    let picked_target = FileDialog::new()
        .set_file_name(&default_file_name)
        .save_file();
    let Some(target_path) = picked_target else {
        return Ok(None);
    };

    if let Some(parent) = target_path.parent() {
        fs::create_dir_all(parent).map_err(|err| {
            format!(
                "failed to create target parent directory {}: {err}",
                parent.display()
            )
        })?;
    }

    fs::copy(&source_path, &target_path).map_err(|err| {
        format!(
            "failed to export file {} -> {}: {err}",
            source_path.display(),
            target_path.display()
        )
    })?;

    Ok(Some(target_path.display().to_string()))
}

pub fn export_workspace_directory(
    path: &str,
    suggested_name: Option<&str>,
) -> Result<Option<String>, String> {
    let source_dir = PathBuf::from(path.trim());
    if !source_dir.exists() {
        return Err(format!(
            "source directory does not exist: {}",
            source_dir.display()
        ));
    }
    if !source_dir.is_dir() {
        return Err(format!(
            "source path is not a directory: {}",
            source_dir.display()
        ));
    }

    let picked_parent = FileDialog::new().pick_folder();
    let Some(target_parent) = picked_parent else {
        return Ok(None);
    };

    let source_name = source_dir
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("package");
    let folder_name = suggested_name
        .map(sanitize_project_name)
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| sanitize_project_name(source_name));
    let target_dir = dedupe_export_directory_path(&target_parent, &folder_name);

    copy_directory_recursive(&source_dir, &target_dir)?;

    Ok(Some(target_dir.display().to_string()))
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

fn resolve_export_file_name(
    source_path: &Path,
    suggested_name: Option<&str>,
    fallback: &str,
) -> String {
    if let Some(value) = suggested_name {
        let sanitized = sanitize_file_name(value, fallback);
        if !sanitized.is_empty() {
            return sanitized;
        }
    }

    source_path
        .file_name()
        .and_then(|value| value.to_str())
        .map(|value| sanitize_file_name(value, fallback))
        .unwrap_or_else(|| fallback.to_string())
}

fn dedupe_export_directory_path(parent: &Path, base_name: &str) -> PathBuf {
    let normalized_name = sanitize_project_name(base_name);
    let default_name = if normalized_name.is_empty() {
        "package".to_string()
    } else {
        normalized_name
    };

    let initial = parent.join(&default_name);
    if !initial.exists() {
        return initial;
    }

    let mut index = 1;
    loop {
        let candidate = parent.join(format!("{default_name}-{index}"));
        if !candidate.exists() {
            return candidate;
        }
        index += 1;
    }
}

fn copy_directory_recursive(source: &Path, target: &Path) -> Result<(), String> {
    fs::create_dir_all(target).map_err(|err| {
        format!(
            "failed to create export directory {}: {err}",
            target.display()
        )
    })?;

    for entry_result in fs::read_dir(source)
        .map_err(|err| format!("failed to read source {}: {err}", source.display()))?
    {
        let entry = entry_result
            .map_err(|err| format!("failed to read source entry in {}: {err}", source.display()))?;
        let source_path = entry.path();
        let target_path = target.join(entry.file_name());
        let metadata = entry
            .metadata()
            .map_err(|err| format!("failed to read metadata {}: {err}", source_path.display()))?;

        if metadata.is_dir() {
            copy_directory_recursive(&source_path, &target_path)?;
            continue;
        }

        fs::copy(&source_path, &target_path).map_err(|err| {
            format!(
                "failed to copy {} -> {}: {err}",
                source_path.display(),
                target_path.display()
            )
        })?;
    }

    Ok(())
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
        "md"
            | "markdown"
            | "json"
            | "txt"
            | "text"
            | "typ"
            | "typst"
            | "yaml"
            | "yml"
            | "bib"
            | "log"
            | "csv"
            | "tex"
            | "toml"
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

fn sanitize_relative_asset_path(input: &str, fallback_file_name: &str) -> PathBuf {
    let normalized = input.trim().replace('\\', "/");
    let mut segments = Vec::new();

    for segment in normalized.split('/') {
        let trimmed = segment.trim();
        if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
            continue;
        }
        let sanitized = sanitize_file_name(trimmed, "segment");
        if sanitized != "." && sanitized != ".." {
            segments.push(sanitized);
        }
    }

    if segments.is_empty() {
        return PathBuf::from(fallback_file_name);
    }

    let mut result = PathBuf::new();
    for segment in segments {
        result.push(segment);
    }

    if result.file_name().is_none() {
        result.push(fallback_file_name);
    }

    result
}

fn dedupe_relative_asset_path(directory: &Path, relative_path: &Path) -> PathBuf {
    if !directory.join(relative_path).exists() {
        return relative_path.to_path_buf();
    }

    let parent = relative_path
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_default();
    let file_name = relative_path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("file");
    let file_path = Path::new(file_name);
    let stem = file_path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("file");
    let ext = file_path.extension().and_then(|value| value.to_str());

    let mut index = 1;
    loop {
        let candidate_name = match ext {
            Some(value) => format!("{stem}-{index}.{value}"),
            None => format!("{stem}-{index}"),
        };

        let candidate = if parent.as_os_str().is_empty() {
            PathBuf::from(&candidate_name)
        } else {
            parent.join(&candidate_name)
        };

        if !directory.join(&candidate).exists() {
            return candidate;
        }
        index += 1;
    }
}

fn sanitize_file_name(input: &str, fallback: &str) -> String {
    let trimmed = input.trim().replace('\\', "/");
    let candidate = trimmed.rsplit('/').next().unwrap_or(fallback);
    let mut sanitized = String::new();

    for ch in candidate.chars() {
        if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
            sanitized.push('_');
        } else {
            sanitized.push(ch);
        }
    }

    let compact = sanitized
        .trim()
        .trim_matches('.')
        .trim_matches(' ')
        .to_string();

    if compact.is_empty() || compact == "." || compact == ".." {
        fallback.to_string()
    } else {
        compact
    }
}

fn sanitize_project_name(input: &str) -> String {
    let mut sanitized = String::new();
    for ch in input.trim().chars() {
        if ch.is_control() {
            continue;
        }
        if matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || ch.is_whitespace() {
            sanitized.push('-');
        } else {
            sanitized.push(ch);
        }
    }

    while sanitized.contains("--") {
        sanitized = sanitized.replace("--", "-");
    }

    let compact = sanitized.trim_matches('-').trim();
    if compact.is_empty() || compact == "." || compact == ".." {
        "project".to_string()
    } else {
        compact.to_string()
    }
}
