use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use rfd::FileDialog;
use std::collections::HashSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

use crate::runtime::types::{
    CleanupWorkspaceCacheRequest, CleanupWorkspaceCacheResult, CreateWorkspaceOutput,
    CreateWorkspaceRequest, ResolvedResourcePath, WorkspaceAssetPath, WorkspaceCacheSummary,
    WorkspaceFileEntry, WorkspaceHistoryEntry,
};

const TEXT_PREVIEW_LIMIT_BYTES: usize = 262_144;
const BINARY_PREVIEW_LIMIT_BYTES: usize = 268_435_456;
const WORKSPACES_DIR_NAME: &str = "workspaces";
const WORKSPACE_USAGE_FILE_NAME: &str = ".mdship-workspace-usage";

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
    touch_workspace_usage(&workspace_dir)?;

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
    let workspaces_root = workspaces_root(app)?;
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

pub fn list_workspace_files(
    app: &AppHandle,
    root_dir: &str,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let root = PathBuf::from(root_dir.trim());
    if !root.exists() {
        return Err(format!("workspace does not exist: {}", root.display()));
    }
    if !root.is_dir() {
        return Err(format!("workspace is not a directory: {}", root.display()));
    }

    if is_workspace_under_history_root(app, &root) {
        touch_workspace_usage(&root)?;
    }

    collect_workspace_entries(&root, &root)
}

pub fn list_workspace_history(app: &AppHandle) -> Result<Vec<WorkspaceHistoryEntry>, String> {
    let root = workspaces_root(app)?;
    if !root.exists() {
        return Ok(Vec::new());
    }

    let mut entries = list_workspace_roots(&root)?
        .into_iter()
        .map(|path| workspace_history_entry(&path))
        .collect::<Result<Vec<_>, _>>()?;
    entries.sort_by(|left, right| right.updated_at_unix_ms.cmp(&left.updated_at_unix_ms));
    Ok(entries)
}

pub fn workspace_cache_summary(app: &AppHandle) -> Result<WorkspaceCacheSummary, String> {
    let root = workspaces_root(app)?;
    if !root.exists() {
        return Ok(WorkspaceCacheSummary {
            workspace_count: 0,
            total_bytes: 0,
        });
    }

    let mut total_bytes = 0u64;
    let mut workspace_count = 0usize;
    for path in list_workspace_roots(&root)? {
        total_bytes = total_bytes.saturating_add(compute_directory_size(&path)?);
        workspace_count += 1;
    }

    Ok(WorkspaceCacheSummary {
        workspace_count,
        total_bytes,
    })
}

pub fn cleanup_workspace_cache(
    app: &AppHandle,
    request: CleanupWorkspaceCacheRequest,
) -> Result<CleanupWorkspaceCacheResult, String> {
    let root = workspaces_root(app)?;
    if !root.exists() {
        return Ok(CleanupWorkspaceCacheResult {
            removed_paths: Vec::new(),
            workspace_count: 0,
            total_bytes: 0,
        });
    }

    let preserved = request
        .preserve_paths
        .unwrap_or_default()
        .into_iter()
        .map(PathBuf::from)
        .collect::<Vec<_>>();

    let mut entries = list_workspace_roots(&root)?
        .into_iter()
        .map(|path| workspace_cleanup_entry(&path))
        .collect::<Result<Vec<_>, _>>()?;

    let mut removed_paths = Vec::new();
    if !request.keep_history {
        for entry in &entries {
            if is_preserved_path(&entry.path, &preserved) {
                continue;
            }
            remove_workspace_dir(&entry.path)?;
            removed_paths.push(entry.path.display().to_string());
        }
    } else {
        entries.sort_by(|left, right| right.last_used_at_unix_ms.cmp(&left.last_used_at_unix_ms));

        let max_entries = request.max_entries.unwrap_or(usize::MAX);
        let max_total_bytes = request.max_total_bytes.unwrap_or(u64::MAX);

        let mut keep_flags = vec![true; entries.len()];
        let mut kept_count = entries.len();

        if max_entries < kept_count {
            for index in (0..entries.len()).rev() {
                if kept_count <= max_entries {
                    break;
                }
                if is_preserved_path(&entries[index].path, &preserved) {
                    continue;
                }
                keep_flags[index] = false;
                kept_count -= 1;
            }
        }

        let mut kept_total_bytes = entries
            .iter()
            .zip(keep_flags.iter())
            .filter(|(_, keep)| **keep)
            .fold(0u64, |total, (entry, _)| {
                total.saturating_add(entry.size_bytes)
            });

        if kept_total_bytes > max_total_bytes {
            for index in (0..entries.len()).rev() {
                if kept_total_bytes <= max_total_bytes {
                    break;
                }
                if !keep_flags[index] || is_preserved_path(&entries[index].path, &preserved) {
                    continue;
                }
                keep_flags[index] = false;
                kept_total_bytes = kept_total_bytes.saturating_sub(entries[index].size_bytes);
            }
        }

        for (entry, keep) in entries.iter().zip(keep_flags.iter()) {
            if *keep {
                continue;
            }
            remove_workspace_dir(&entry.path)?;
            removed_paths.push(entry.path.display().to_string());
        }
    }

    let summary = workspace_cache_summary(app)?;
    Ok(CleanupWorkspaceCacheResult {
        removed_paths,
        workspace_count: summary.workspace_count,
        total_bytes: summary.total_bytes,
    })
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

pub fn resolve_resource_paths(
    roots: &[String],
    resource_paths: &[String],
) -> Result<Vec<ResolvedResourcePath>, String> {
    let normalized_roots = roots
        .iter()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .collect::<Vec<_>>();

    let mut resolved = Vec::new();
    let mut seen = HashSet::new();

    for resource_path in resource_paths {
        let trimmed = resource_path.trim();
        if trimmed.is_empty() {
            continue;
        }

        let key = trimmed.to_lowercase();
        if !seen.insert(key) {
            continue;
        }

        let Some(path) = resolve_resource_path_from_roots(&normalized_roots, trimmed) else {
            continue;
        };

        resolved.push(ResolvedResourcePath {
            resource_path: trimmed.to_string(),
            resolved_path: path.display().to_string(),
        });
    }

    Ok(resolved)
}

pub fn export_workspace_file(
    path: &str,
    suggested_name: Option<&str>,
    target_dir: Option<&str>,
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
    let target_path = if let Some(target_dir) = target_dir {
        let export_root = resolve_auto_export_root(Some(target_dir))?;
        fs::create_dir_all(&export_root).map_err(|err| {
            format!(
                "failed to create export root directory {}: {err}",
                export_root.display()
            )
        })?;
        dedupe_export_file_path(&export_root, &default_file_name)
    } else {
        let picked_target = FileDialog::new()
            .set_file_name(&default_file_name)
            .save_file();
        let Some(target_path) = picked_target else {
            return Ok(None);
        };
        target_path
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
    target_dir: Option<&str>,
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

    let target_parent = if let Some(target_dir) = target_dir {
        let export_root = resolve_auto_export_root(Some(target_dir))?;
        fs::create_dir_all(&export_root).map_err(|err| {
            format!(
                "failed to create export root directory {}: {err}",
                export_root.display()
            )
        })?;
        export_root
    } else {
        let picked_parent = FileDialog::new().pick_folder();
        let Some(target_parent) = picked_parent else {
            return Ok(None);
        };
        target_parent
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

fn resolve_resource_path_from_roots(roots: &[PathBuf], resource_path: &str) -> Option<PathBuf> {
    let trimmed = resource_path.trim();
    if trimmed.is_empty() {
        return None;
    }

    if looks_like_absolute_path(trimmed) {
        let candidate = PathBuf::from(trimmed);
        return candidate.is_file().then_some(candidate);
    }

    let relative_path = PathBuf::from(trimmed);
    for root in roots {
        let candidate = root.join(&relative_path);
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    None
}

fn looks_like_absolute_path(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return false;
    }
    if Path::new(trimmed).is_absolute() {
        return true;
    }

    let bytes = trimmed.as_bytes();
    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'/' | b'\\')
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
        if is_internal_workspace_path(&path) {
            continue;
        }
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

fn dedupe_export_file_path(parent: &Path, file_name: &str) -> PathBuf {
    let sanitized_name = sanitize_file_name(file_name, "output.bin");
    let initial = parent.join(&sanitized_name);
    if !initial.exists() {
        return initial;
    }

    let candidate_path = Path::new(&sanitized_name);
    let stem = candidate_path
        .file_stem()
        .and_then(|value| value.to_str())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("output");
    let extension = candidate_path
        .extension()
        .and_then(|value| value.to_str())
        .filter(|value| !value.trim().is_empty());

    let mut index = 1;
    loop {
        let candidate_name = match extension {
            Some(extension) => format!("{stem}-{index}.{extension}"),
            None => format!("{stem}-{index}"),
        };
        let candidate = parent.join(candidate_name);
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
        if is_internal_workspace_path(&source_path) {
            continue;
        }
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

fn workspaces_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_cache_dir()
        .map_err(|err| format!("failed to resolve app cache dir: {err}"))?
        .join(WORKSPACES_DIR_NAME))
}

fn default_workspace_root() -> Result<PathBuf, String> {
    if let Some(path) = dirs::document_dir() {
        return Ok(path.join("MDShip").join("Workspace"));
    }

    if let Some(path) = dirs::home_dir() {
        return Ok(path.join("Documents").join("MDShip").join("Workspace"));
    }

    Err("failed to resolve default workspace directory".to_string())
}

fn expand_user_path(path: &str) -> Result<PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return default_workspace_root();
    }

    if trimmed == "~" {
        return dirs::home_dir().ok_or_else(|| "failed to resolve user home directory".to_string());
    }

    if let Some(suffix) = trimmed
        .strip_prefix("~/")
        .or_else(|| trimmed.strip_prefix("~\\"))
    {
        let home_dir =
            dirs::home_dir().ok_or_else(|| "failed to resolve user home directory".to_string())?;
        return Ok(home_dir.join(suffix));
    }

    Ok(PathBuf::from(trimmed))
}

fn resolve_auto_export_root(target_dir: Option<&str>) -> Result<PathBuf, String> {
    let raw_value = target_dir.unwrap_or_default();
    expand_user_path(raw_value)
}

fn usage_file_path(workspace_root: &Path) -> PathBuf {
    workspace_root.join(WORKSPACE_USAGE_FILE_NAME)
}

fn touch_workspace_usage(workspace_root: &Path) -> Result<(), String> {
    let payload = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis().to_string())
        .unwrap_or_else(|_| "0".to_string());
    fs::write(usage_file_path(workspace_root), payload).map_err(|err| {
        format!(
            "failed to update workspace usage marker {}: {err}",
            workspace_root.display()
        )
    })
}

fn is_workspace_under_history_root(app: &AppHandle, root: &Path) -> bool {
    workspaces_root(app)
        .ok()
        .map(|history_root| root.starts_with(&history_root))
        .unwrap_or(false)
}

fn is_internal_workspace_path(path: &Path) -> bool {
    path.file_name()
        .and_then(|value| value.to_str())
        .map(|value| value == WORKSPACE_USAGE_FILE_NAME)
        .unwrap_or(false)
}

fn list_workspace_roots(root: &Path) -> Result<Vec<PathBuf>, String> {
    let mut results = Vec::new();
    for entry_result in
        fs::read_dir(root).map_err(|err| format!("failed to read {}: {err}", root.display()))?
    {
        let entry = entry_result
            .map_err(|err| format!("failed to read entry in {}: {err}", root.display()))?;
        let path = entry.path();
        if !entry
            .file_type()
            .map_err(|err| format!("failed to inspect {}: {err}", path.display()))?
            .is_dir()
        {
            continue;
        }
        results.push(path);
    }
    Ok(results)
}

fn compute_directory_size(root: &Path) -> Result<u64, String> {
    let mut total = 0u64;
    let mut stack = vec![root.to_path_buf()];

    while let Some(current) = stack.pop() {
        for entry_result in fs::read_dir(&current)
            .map_err(|err| format!("failed to read {}: {err}", current.display()))?
        {
            let entry = entry_result
                .map_err(|err| format!("failed to read entry in {}: {err}", current.display()))?;
            let path = entry.path();
            if is_internal_workspace_path(&path) {
                continue;
            }
            let metadata = entry
                .metadata()
                .map_err(|err| format!("failed to read metadata {}: {err}", path.display()))?;
            if metadata.is_dir() {
                stack.push(path);
            } else {
                total = total.saturating_add(metadata.len());
            }
        }
    }

    Ok(total)
}

fn workspace_last_used_at_unix_ms(root: &Path) -> Result<u64, String> {
    let usage_file = usage_file_path(root);
    let target = if usage_file.is_file() {
        usage_file
    } else {
        root.to_path_buf()
    };
    let modified = fs::metadata(&target)
        .map_err(|err| format!("failed to read metadata {}: {err}", target.display()))?
        .modified()
        .map_err(|err| format!("failed to read modified time {}: {err}", target.display()))?;
    Ok(modified
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0))
}

fn derive_workspace_name(root: &Path) -> String {
    let input_dir = root.join("input");
    if input_dir.is_dir() {
        if let Ok(entries) = fs::read_dir(&input_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let extension = path
                    .extension()
                    .and_then(|value| value.to_str())
                    .map(|value| value.to_ascii_lowercase());
                if matches!(extension.as_deref(), Some("md" | "markdown")) {
                    if let Some(stem) = path.file_stem().and_then(|value| value.to_str()) {
                        let trimmed = stem.trim();
                        if !trimmed.is_empty() {
                            return trimmed.to_string();
                        }
                    }
                }
            }
        }
    }

    root.file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("workspace")
        .to_string()
}

fn workspace_history_entry(root: &Path) -> Result<WorkspaceHistoryEntry, String> {
    Ok(WorkspaceHistoryEntry {
        path: root.display().to_string(),
        name: derive_workspace_name(root),
        updated_at_unix_ms: workspace_last_used_at_unix_ms(root)?,
        size_bytes: compute_directory_size(root)?,
    })
}

struct WorkspaceCleanupEntry {
    path: PathBuf,
    last_used_at_unix_ms: u64,
    size_bytes: u64,
}

fn workspace_cleanup_entry(root: &Path) -> Result<WorkspaceCleanupEntry, String> {
    Ok(WorkspaceCleanupEntry {
        path: root.to_path_buf(),
        last_used_at_unix_ms: workspace_last_used_at_unix_ms(root)?,
        size_bytes: compute_directory_size(root)?,
    })
}

fn is_preserved_path(path: &Path, preserved: &[PathBuf]) -> bool {
    preserved.iter().any(|candidate| candidate == path)
}

fn remove_workspace_dir(path: &Path) -> Result<(), String> {
    match fs::remove_dir_all(path) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(()),
        Err(err) => Err(format!(
            "failed to remove workspace {}: {err}",
            path.display()
        )),
    }
}

fn is_text_extension(extension: &str) -> bool {
    matches!(
        extension,
        "md" | "markdown"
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
        if matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || ch.is_whitespace()
        {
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

#[cfg(test)]
mod tests {
    use super::resolve_resource_paths;
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    struct TempDirGuard {
        path: PathBuf,
    }

    impl TempDirGuard {
        fn new(prefix: &str) -> Self {
            let unique = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|value| value.as_nanos())
                .unwrap_or(0);
            let path = std::env::temp_dir().join(format!("{prefix}-{unique}"));
            fs::create_dir_all(&path).expect("temp dir should be created");
            Self { path }
        }
    }

    impl Drop for TempDirGuard {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn resolve_resource_paths_finds_relative_files_with_spaces() {
        let root = TempDirGuard::new("mdship-resource-roots");
        let asset_dir = root.path.join("images");
        fs::create_dir_all(&asset_dir).expect("asset dir should be created");
        let asset_path = asset_dir.join("architecture diagram.png");
        fs::write(&asset_path, b"png").expect("asset file should be written");

        let resolved = resolve_resource_paths(
            &[root.path.display().to_string()],
            &[String::from("images/architecture diagram.png")],
        )
        .expect("resource resolution should succeed");

        assert_eq!(resolved.len(), 1);
        assert_eq!(resolved[0].resource_path, "images/architecture diagram.png");
        assert_eq!(PathBuf::from(&resolved[0].resolved_path), asset_path);
    }

    #[test]
    fn resolve_resource_paths_prefers_the_first_matching_root() {
        let first_root = TempDirGuard::new("mdship-resource-root-a");
        let second_root = TempDirGuard::new("mdship-resource-root-b");
        let relative_path = PathBuf::from("images/logo space.png");

        let first_match = first_root.path.join(&relative_path);
        let second_match = second_root.path.join(&relative_path);
        fs::create_dir_all(first_match.parent().expect("first parent should exist"))
            .expect("first parent dir should be created");
        fs::create_dir_all(second_match.parent().expect("second parent should exist"))
            .expect("second parent dir should be created");
        fs::write(&first_match, b"first").expect("first file should be written");
        fs::write(&second_match, b"second").expect("second file should be written");

        let resolved = resolve_resource_paths(
            &[
                first_root.path.display().to_string(),
                second_root.path.display().to_string(),
            ],
            &[relative_path.to_string_lossy().into_owned()],
        )
        .expect("resource resolution should succeed");

        assert_eq!(resolved.len(), 1);
        assert_eq!(PathBuf::from(&resolved[0].resolved_path), first_match);
    }
}
