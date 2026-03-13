use reqwest::blocking::Client;
use reqwest::header::{ACCEPT, USER_AGENT};
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

use crate::runtime::types::{
    InstallManagedRuntimeToolRequest, ManagedRuntimeTool, ManagedToolConfig,
    ManagedToolInstallProgress,
};

const APP_DATA_LOCATION: &str = "appData";
const USER_HOME_LOCATION: &str = "userHome";
const CUSTOM_LOCATION: &str = "custom";
const METADATA_FILE_NAME: &str = "install.json";
const CURRENT_DIR_NAME: &str = "current";
const INSTALL_LOCK_FILE_NAME: &str = "install.lock";
pub const MANAGED_TOOL_INSTALL_PROGRESS_EVENT: &str = "managed-tool-install-progress";

const INSTALL_STATUS_RUNNING: &str = "running";
const INSTALL_STATUS_COMPLETED: &str = "completed";
const INSTALL_STATUS_FAILED: &str = "failed";

struct ToolSpec {
    name: &'static str,
    label: &'static str,
    repo: &'static str,
}

const TOOL_SPECS: &[ToolSpec] = &[
    ToolSpec {
        name: "mdship",
        label: "MDShip",
        repo: "zenor0/mdship",
    },
    ToolSpec {
        name: "pandoc",
        label: "Pandoc",
        repo: "jgm/pandoc",
    },
    ToolSpec {
        name: "typst",
        label: "Typst",
        repo: "typst/typst",
    },
];

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    assets: Vec<GitHubReleaseAsset>,
}

#[derive(Debug, Clone, Deserialize)]
struct GitHubReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct InstalledToolMetadata {
    name: String,
    label: String,
    repo: String,
    version: String,
    asset_name: String,
    binary_relative_path: String,
    install_location: String,
    managed_root: String,
    installed_at_unix_ms: u128,
}

struct InstallLock {
    path: PathBuf,
    _file: File,
}

struct InstallProgressContext {
    operation_id: String,
    tool_name: String,
    tool_label: String,
    repo: String,
    install_location: String,
    managed_root: PathBuf,
    version: Option<String>,
    asset_name: Option<String>,
}

impl Drop for InstallLock {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

fn all_tool_specs() -> &'static [ToolSpec] {
    TOOL_SPECS
}

fn find_tool_spec(name: &str) -> Option<&'static ToolSpec> {
    all_tool_specs()
        .iter()
        .find(|spec| spec.name.eq_ignore_ascii_case(name.trim()))
}

fn resolve_app_data_root(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("failed to resolve app data dir: {err}"))?;
    Ok(root.join("tools"))
}

fn resolve_user_home_root() -> Result<PathBuf, String> {
    let root =
        dirs::home_dir().ok_or_else(|| "failed to resolve user home directory".to_string())?;
    Ok(root.join(".mdship").join("tools"))
}

fn resolve_selected_root(
    app: &AppHandle,
    config: Option<&ManagedToolConfig>,
) -> Result<(String, PathBuf), String> {
    let location = config
        .and_then(|value| value.install_location.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(APP_DATA_LOCATION);

    match location {
        APP_DATA_LOCATION => Ok((APP_DATA_LOCATION.to_string(), resolve_app_data_root(app)?)),
        USER_HOME_LOCATION => Ok((USER_HOME_LOCATION.to_string(), resolve_user_home_root()?)),
        CUSTOM_LOCATION => {
            let custom_root = config
                .and_then(|value| value.custom_root.as_deref())
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .ok_or_else(|| "custom tool install directory is empty".to_string())?;
            Ok((CUSTOM_LOCATION.to_string(), PathBuf::from(custom_root)))
        }
        _ => Err(format!("unsupported tool install location: {location}")),
    }
}

fn push_unique_root(collection: &mut Vec<(String, PathBuf)>, location: &str, root: PathBuf) {
    if collection.iter().any(|(_, path)| path == &root) {
        return;
    }
    collection.push((location.to_string(), root));
}

fn resolve_candidate_roots(
    app: &AppHandle,
    config: Option<&ManagedToolConfig>,
) -> Result<Vec<(String, PathBuf)>, String> {
    let mut roots = Vec::new();
    let (selected_location, selected_root) = resolve_selected_root(app, config)?;
    push_unique_root(&mut roots, &selected_location, selected_root);
    push_unique_root(&mut roots, APP_DATA_LOCATION, resolve_app_data_root(app)?);
    push_unique_root(&mut roots, USER_HOME_LOCATION, resolve_user_home_root()?);

    if let Some(custom_root) = config
        .and_then(|value| value.custom_root.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        push_unique_root(&mut roots, CUSTOM_LOCATION, PathBuf::from(custom_root));
    }

    Ok(roots)
}

fn tool_root(managed_root: &Path, spec: &ToolSpec) -> PathBuf {
    managed_root.join(spec.name)
}

fn current_install_dir(managed_root: &Path, spec: &ToolSpec) -> PathBuf {
    tool_root(managed_root, spec).join(CURRENT_DIR_NAME)
}

fn metadata_path(managed_root: &Path, spec: &ToolSpec) -> PathBuf {
    tool_root(managed_root, spec).join(METADATA_FILE_NAME)
}

fn install_lock_path(managed_root: &Path, spec: &ToolSpec) -> PathBuf {
    tool_root(managed_root, spec).join(INSTALL_LOCK_FILE_NAME)
}

fn now_unix_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0)
}

fn create_install_lock(managed_root: &Path, spec: &ToolSpec) -> Result<InstallLock, String> {
    let root = tool_root(managed_root, spec);
    fs::create_dir_all(&root)
        .map_err(|err| format!("failed to create tool root {}: {err}", root.display()))?;
    let lock_path = install_lock_path(managed_root, spec);
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&lock_path)
        .map_err(|err| {
            if err.kind() == io::ErrorKind::AlreadyExists {
                format!("{} installation is already in progress", spec.label)
            } else {
                format!(
                    "failed to create install lock {}: {err}",
                    lock_path.display()
                )
            }
        })?;
    Ok(InstallLock {
        path: lock_path,
        _file: file,
    })
}

fn install_operation_id(spec: &ToolSpec) -> String {
    format!("{}-{}", spec.name, now_unix_ms())
}

fn build_install_progress(
    context: &InstallProgressContext,
    status: &str,
    phase: &str,
    message: String,
    downloaded_bytes: Option<u64>,
    total_bytes: Option<u64>,
    error: Option<String>,
) -> ManagedToolInstallProgress {
    ManagedToolInstallProgress {
        operation_id: context.operation_id.clone(),
        name: context.tool_name.clone(),
        label: context.tool_label.clone(),
        repo: context.repo.clone(),
        status: status.to_string(),
        phase: phase.to_string(),
        message,
        version: context.version.clone(),
        asset_name: context.asset_name.clone(),
        install_location: Some(context.install_location.clone()),
        managed_root: Some(context.managed_root.display().to_string()),
        downloaded_bytes,
        total_bytes,
        error,
    }
}

fn emit_install_progress(app: &AppHandle, progress: ManagedToolInstallProgress) {
    if let Err(err) = app.emit(MANAGED_TOOL_INSTALL_PROGRESS_EVENT, progress) {
        log::warn!(
            target: "mdship.runtime",
            "failed to emit managed tool install progress: {err}"
        );
    }
}

fn emit_install_phase(
    app: &AppHandle,
    context: &InstallProgressContext,
    phase: &str,
    message: String,
) {
    emit_install_progress(
        app,
        build_install_progress(
            context,
            INSTALL_STATUS_RUNNING,
            phase,
            message,
            None,
            None,
            None,
        ),
    );
}

fn emit_install_download_progress(
    app: &AppHandle,
    context: &InstallProgressContext,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
) {
    let message = match total_bytes {
        Some(total) if total > 0 => format!(
            "Downloading {}: {} / {} bytes",
            context.tool_label, downloaded_bytes, total
        ),
        _ => format!(
            "Downloading {}: {} bytes",
            context.tool_label, downloaded_bytes
        ),
    };
    emit_install_progress(
        app,
        build_install_progress(
            context,
            INSTALL_STATUS_RUNNING,
            "downloading",
            message,
            Some(downloaded_bytes),
            total_bytes,
            None,
        ),
    );
}

fn emit_install_completed(app: &AppHandle, context: &InstallProgressContext, message: String) {
    emit_install_progress(
        app,
        build_install_progress(
            context,
            INSTALL_STATUS_COMPLETED,
            "completed",
            message,
            None,
            None,
            None,
        ),
    );
}

fn emit_install_failed(
    app: &AppHandle,
    context: &InstallProgressContext,
    phase: &str,
    message: String,
) {
    emit_install_progress(
        app,
        build_install_progress(
            context,
            INSTALL_STATUS_FAILED,
            phase,
            format!("{} installation failed", context.tool_label),
            None,
            None,
            Some(message),
        ),
    );
}

fn github_client() -> Result<Client, String> {
    Client::builder()
        .build()
        .map_err(|err| format!("failed to create http client: {err}"))
}

fn fetch_latest_release(spec: &ToolSpec) -> Result<GitHubRelease, String> {
    let url = format!("https://api.github.com/repos/{}/releases/latest", spec.repo);
    let response = github_client()?
        .get(url)
        .header(USER_AGENT, "mdship-gui/0.1.0")
        .header(ACCEPT, "application/vnd.github+json")
        .send()
        .map_err(|err| format!("failed to query {} latest release: {err}", spec.label))?;

    let status = response.status();
    if !status.is_success() {
        return Err(format!(
            "failed to query {} latest release: github returned {}",
            spec.label, status
        ));
    }

    response
        .json::<GitHubRelease>()
        .map_err(|err| format!("failed to parse {} release metadata: {err}", spec.label))
}

fn current_target_tokens(spec: &ToolSpec) -> Result<Vec<&'static str>, String> {
    match (spec.name, std::env::consts::OS, std::env::consts::ARCH) {
        ("mdship", "linux", "x86_64") => Ok(vec!["linux-amd64.tar.gz"]),
        ("mdship", "linux", "aarch64") => Ok(vec!["linux-arm64.tar.gz"]),
        ("mdship", "macos", "x86_64") => Ok(vec!["darwin-amd64.tar.gz"]),
        ("mdship", "macos", "aarch64") => Ok(vec!["darwin-arm64.tar.gz"]),
        ("mdship", "windows", "x86_64") => Ok(vec!["windows-amd64.zip"]),
        ("mdship", "windows", "aarch64") => Ok(vec!["windows-arm64.zip"]),
        ("pandoc", "linux", "x86_64") => Ok(vec!["linux-amd64.tar.gz"]),
        ("pandoc", "linux", "aarch64") => Ok(vec!["linux-arm64.tar.gz"]),
        ("pandoc", "macos", "x86_64") => Ok(vec!["x86_64-macOS.zip"]),
        ("pandoc", "macos", "aarch64") => Ok(vec!["arm64-macOS.zip"]),
        ("pandoc", "windows", "x86_64") => Ok(vec!["windows-x86_64.zip"]),
        ("typst", "linux", "x86_64") => Ok(vec!["x86_64-unknown-linux-musl.tar.xz"]),
        ("typst", "linux", "aarch64") => Ok(vec!["aarch64-unknown-linux-musl.tar.xz"]),
        ("typst", "macos", "x86_64") => Ok(vec!["x86_64-apple-darwin.tar.xz"]),
        ("typst", "macos", "aarch64") => Ok(vec!["aarch64-apple-darwin.tar.xz"]),
        ("typst", "windows", "x86_64") => Ok(vec!["x86_64-pc-windows-msvc.zip"]),
        ("typst", "windows", "aarch64") => Ok(vec!["aarch64-pc-windows-msvc.zip"]),
        _ => Err(format!(
            "{} is not available for {}-{}",
            spec.label,
            std::env::consts::OS,
            std::env::consts::ARCH
        )),
    }
}

fn select_release_asset(
    spec: &ToolSpec,
    release: &GitHubRelease,
) -> Result<GitHubReleaseAsset, String> {
    let tokens = current_target_tokens(spec)?;
    release
        .assets
        .iter()
        .find(|asset| tokens.iter().all(|token| asset.name.contains(token)))
        .cloned()
        .ok_or_else(|| {
            let available = release
                .assets
                .iter()
                .map(|asset| asset.name.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            format!(
                "failed to find a {} download for this platform. Available assets: {}",
                spec.label, available
            )
        })
}

fn download_asset_to_path<F>(
    asset: &GitHubReleaseAsset,
    destination: &Path,
    mut on_progress: F,
) -> Result<(), String>
where
    F: FnMut(u64, Option<u64>),
{
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent).map_err(|err| {
            format!(
                "failed to create download directory {}: {err}",
                parent.display()
            )
        })?;
    }

    let mut response = github_client()?
        .get(&asset.browser_download_url)
        .header(USER_AGENT, "mdship-gui/0.1.0")
        .send()
        .map_err(|err| format!("failed to download {}: {err}", asset.name))?;

    let status = response.status();
    if !status.is_success() {
        return Err(format!(
            "failed to download {}: github returned {}",
            asset.name, status
        ));
    }

    let total_bytes = response.content_length();
    let mut output = File::create(destination)
        .map_err(|err| format!("failed to create {}: {err}", destination.display()))?;
    let mut buffer = [0_u8; 64 * 1024];
    let mut downloaded_bytes = 0_u64;
    on_progress(downloaded_bytes, total_bytes);

    loop {
        let read_count = response
            .read(&mut buffer)
            .map_err(|err| format!("failed to read {}: {err}", asset.name))?;
        if read_count == 0 {
            break;
        }

        output
            .write_all(&buffer[..read_count])
            .map_err(|err| format!("failed to write {}: {err}", destination.display()))?;
        downloaded_bytes = downloaded_bytes.saturating_add(read_count as u64);
        on_progress(downloaded_bytes, total_bytes);
    }

    Ok(())
}

fn extract_archive(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file_name = archive_path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();

    if file_name.ends_with(".zip") {
        return extract_zip(archive_path, destination);
    }
    if file_name.ends_with(".tar.gz") || file_name.ends_with(".tgz") {
        return extract_tar_gz(archive_path, destination);
    }
    if file_name.ends_with(".tar.xz") {
        return extract_tar_xz(archive_path, destination);
    }

    Err(format!(
        "unsupported archive format for {}",
        archive_path.display()
    ))
}

fn extract_zip(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = File::open(archive_path)
        .map_err(|err| format!("failed to open {}: {err}", archive_path.display()))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|err| format!("failed to read zip archive: {err}"))?;

    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|err| format!("failed to read zip entry {index}: {err}"))?;
        let Some(relative_path) = entry.enclosed_name().map(|value| value.to_path_buf()) else {
            continue;
        };
        let output_path = destination.join(relative_path);
        if entry.is_dir() {
            fs::create_dir_all(&output_path)
                .map_err(|err| format!("failed to create {}: {err}", output_path.display()))?;
            continue;
        }

        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("failed to create {}: {err}", parent.display()))?;
        }

        let mut output = File::create(&output_path)
            .map_err(|err| format!("failed to create {}: {err}", output_path.display()))?;
        io::copy(&mut entry, &mut output)
            .map_err(|err| format!("failed to extract {}: {err}", output_path.display()))?;

        #[cfg(unix)]
        if let Some(mode) = entry.unix_mode() {
            let permissions = fs::Permissions::from_mode(mode);
            let _ = fs::set_permissions(&output_path, permissions);
        }
    }

    Ok(())
}

fn extract_tar_gz(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = File::open(archive_path)
        .map_err(|err| format!("failed to open {}: {err}", archive_path.display()))?;
    let decoder = flate2::read::GzDecoder::new(file);
    let mut archive = tar::Archive::new(decoder);
    archive
        .unpack(destination)
        .map_err(|err| format!("failed to extract tar.gz archive: {err}"))
}

fn extract_tar_xz(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = File::open(archive_path)
        .map_err(|err| format!("failed to open {}: {err}", archive_path.display()))?;
    let decoder = xz2::read::XzDecoder::new(file);
    let mut archive = tar::Archive::new(decoder);
    archive
        .unpack(destination)
        .map_err(|err| format!("failed to extract tar.xz archive: {err}"))
}

fn binary_file_names(spec: &ToolSpec) -> &'static [&'static str] {
    match spec.name {
        "mdship" => {
            #[cfg(target_os = "windows")]
            {
                &["mdship.exe", "mdship"]
            }
            #[cfg(not(target_os = "windows"))]
            {
                &["mdship"]
            }
        }
        "pandoc" => {
            #[cfg(target_os = "windows")]
            {
                &["pandoc.exe", "pandoc"]
            }
            #[cfg(not(target_os = "windows"))]
            {
                &["pandoc"]
            }
        }
        "typst" => {
            #[cfg(target_os = "windows")]
            {
                &["typst.exe", "typst"]
            }
            #[cfg(not(target_os = "windows"))]
            {
                &["typst"]
            }
        }
        _ => &[],
    }
}

fn find_binary_path(root: &Path, spec: &ToolSpec) -> Result<PathBuf, String> {
    let candidates = binary_file_names(spec)
        .iter()
        .map(|value| value.to_ascii_lowercase())
        .collect::<Vec<_>>();
    let mut stack = vec![root.to_path_buf()];

    while let Some(current) = stack.pop() {
        let entries = fs::read_dir(&current)
            .map_err(|err| format!("failed to read {}: {err}", current.display()))?;
        for entry in entries {
            let entry = entry.map_err(|err| format!("failed to inspect directory entry: {err}"))?;
            let path = entry.path();
            if path.is_dir() {
                stack.push(path);
                continue;
            }

            let file_name = path
                .file_name()
                .and_then(|value| value.to_str())
                .map(|value| value.to_ascii_lowercase())
                .unwrap_or_default();
            if candidates.iter().any(|value| value == &file_name) {
                return Ok(path);
            }
        }
    }

    Err(format!(
        "failed to find {} binary in {}",
        spec.label,
        root.display()
    ))
}

fn write_metadata(
    metadata_file_path: &Path,
    metadata: &InstalledToolMetadata,
) -> Result<(), String> {
    let payload = serde_json::to_vec_pretty(metadata)
        .map_err(|err| format!("failed to serialize install metadata: {err}"))?;
    fs::write(metadata_file_path, payload)
        .map_err(|err| format!("failed to write {}: {err}", metadata_file_path.display()))
}

fn read_metadata(metadata_file_path: &Path) -> Result<InstalledToolMetadata, String> {
    let content = fs::read(metadata_file_path)
        .map_err(|err| format!("failed to read {}: {err}", metadata_file_path.display()))?;
    serde_json::from_slice::<InstalledToolMetadata>(&content)
        .map_err(|err| format!("failed to parse {}: {err}", metadata_file_path.display()))
}

fn managed_tool_from_install(
    spec: &ToolSpec,
    managed_root: &Path,
    install_location: &str,
    metadata: &InstalledToolMetadata,
) -> Option<ManagedRuntimeTool> {
    let install_dir = current_install_dir(managed_root, spec);
    let binary_path = install_dir.join(&metadata.binary_relative_path);
    if !binary_path.is_file() {
        return None;
    }

    Some(ManagedRuntimeTool {
        name: spec.name.to_string(),
        label: spec.label.to_string(),
        installed: true,
        version: Some(metadata.version.clone()),
        binary_path: Some(binary_path.display().to_string()),
        install_dir: Some(install_dir.display().to_string()),
        managed_root: Some(managed_root.display().to_string()),
        install_location: Some(install_location.to_string()),
        source: Some("managed".to_string()),
        repo: spec.repo.to_string(),
    })
}

fn read_managed_tool(
    spec: &ToolSpec,
    managed_root: &Path,
    install_location: &str,
) -> Option<ManagedRuntimeTool> {
    let metadata = read_metadata(&metadata_path(managed_root, spec)).ok()?;
    managed_tool_from_install(spec, managed_root, install_location, &metadata)
}

fn placeholder_tool(
    spec: &ToolSpec,
    managed_root: Option<&Path>,
    install_location: Option<&str>,
) -> ManagedRuntimeTool {
    ManagedRuntimeTool {
        name: spec.name.to_string(),
        label: spec.label.to_string(),
        installed: false,
        version: None,
        binary_path: None,
        install_dir: None,
        managed_root: managed_root.map(|value| value.display().to_string()),
        install_location: install_location.map(str::to_string),
        source: Some("managed".to_string()),
        repo: spec.repo.to_string(),
    }
}

pub fn list_managed_tools(
    app: &AppHandle,
    config: Option<&ManagedToolConfig>,
) -> Result<Vec<ManagedRuntimeTool>, String> {
    let roots = resolve_candidate_roots(app, config)?;
    let selected = resolve_selected_root(app, config).ok();
    let mut tools = Vec::new();

    for spec in all_tool_specs() {
        let installed = roots
            .iter()
            .find_map(|(location, root)| read_managed_tool(spec, root, location));
        tools.push(match installed {
            Some(tool) => tool,
            None => placeholder_tool(
                spec,
                selected.as_ref().map(|(_, root)| root.as_path()),
                selected.as_ref().map(|(location, _)| location.as_str()),
            ),
        });
    }

    Ok(tools)
}

pub fn resolve_managed_tool_binary(
    app: &AppHandle,
    tool_name: &str,
    config: Option<&ManagedToolConfig>,
) -> Result<Option<PathBuf>, String> {
    let Some(spec) = find_tool_spec(tool_name) else {
        return Ok(None);
    };

    let roots = resolve_candidate_roots(app, config)?;
    for (location, root) in roots {
        if let Some(tool) = read_managed_tool(spec, &root, &location) {
            if let Some(binary_path) = tool.binary_path {
                return Ok(Some(PathBuf::from(binary_path)));
            }
        }
    }

    Ok(None)
}

pub fn collect_managed_tool_bin_dirs(
    app: &AppHandle,
    config: Option<&ManagedToolConfig>,
) -> Result<Vec<PathBuf>, String> {
    let mut paths = Vec::new();
    for spec in all_tool_specs() {
        if let Some(binary_path) = resolve_managed_tool_binary(app, spec.name, config)? {
            let Some(parent) = binary_path.parent() else {
                continue;
            };
            if !paths.iter().any(|value| value == parent) {
                paths.push(parent.to_path_buf());
            }
        }
    }
    Ok(paths)
}

#[cfg(unix)]
fn mark_binary_executable(binary_path: &Path) -> Result<(), String> {
    let mut permissions = fs::metadata(binary_path)
        .map_err(|err| format!("failed to inspect {}: {err}", binary_path.display()))?
        .permissions();
    permissions.set_mode(0o755);
    fs::set_permissions(binary_path, permissions).map_err(|err| {
        format!(
            "failed to update {} permissions: {err}",
            binary_path.display()
        )
    })
}

#[cfg(not(unix))]
fn mark_binary_executable(_binary_path: &Path) -> Result<(), String> {
    Ok(())
}

pub fn install_managed_tool(
    app: &AppHandle,
    request: &InstallManagedRuntimeToolRequest,
) -> Result<ManagedRuntimeTool, String> {
    let spec = find_tool_spec(&request.name)
        .ok_or_else(|| format!("unsupported managed tool: {}", request.name.trim()))?;
    let (install_location, managed_root) = resolve_selected_root(app, request.config.as_ref())?;
    let mut progress_context = InstallProgressContext {
        operation_id: install_operation_id(spec),
        tool_name: spec.name.to_string(),
        tool_label: spec.label.to_string(),
        repo: spec.repo.to_string(),
        install_location: install_location.clone(),
        managed_root: managed_root.clone(),
        version: None,
        asset_name: None,
    };

    emit_install_phase(
        app,
        &progress_context,
        "preparing",
        format!("Preparing {} installation directory", spec.label),
    );
    let _lock = match create_install_lock(&managed_root, spec) {
        Ok(value) => value,
        Err(err) => {
            emit_install_failed(app, &progress_context, "preparing", err.clone());
            return Err(err);
        }
    };

    if let Err(err) = fs::create_dir_all(&managed_root).map_err(|err| {
        format!(
            "failed to prepare managed tool root {}: {err}",
            managed_root.display()
        )
    }) {
        emit_install_failed(app, &progress_context, "preparing", err.clone());
        return Err(err);
    }

    emit_install_phase(
        app,
        &progress_context,
        "resolvingRelease",
        format!("Resolving latest {} release from {}", spec.label, spec.repo),
    );
    let release = match fetch_latest_release(spec) {
        Ok(value) => value,
        Err(err) => {
            emit_install_failed(app, &progress_context, "resolvingRelease", err.clone());
            return Err(err);
        }
    };
    progress_context.version = Some(release.tag_name.clone());
    let asset = match select_release_asset(spec, &release) {
        Ok(value) => value,
        Err(err) => {
            emit_install_failed(app, &progress_context, "resolvingRelease", err.clone());
            return Err(err);
        }
    };
    progress_context.asset_name = Some(asset.name.clone());
    let tool_root_path = tool_root(&managed_root, spec);
    let staging_dir = tool_root_path.join(format!(".staging-{}", now_unix_ms()));
    let download_dir = tool_root_path.join(".downloads");
    let archive_path = download_dir.join(&asset.name);

    if staging_dir.exists() {
        if let Err(err) = fs::remove_dir_all(&staging_dir).map_err(|err| {
            format!(
                "failed to clear staging directory {}: {err}",
                staging_dir.display()
            )
        }) {
            emit_install_failed(app, &progress_context, "preparing", err.clone());
            return Err(err);
        }
    }

    if let Err(err) = fs::create_dir_all(&staging_dir).map_err(|err| {
        format!(
            "failed to create staging directory {}: {err}",
            staging_dir.display()
        )
    }) {
        emit_install_failed(app, &progress_context, "preparing", err.clone());
        return Err(err);
    }

    emit_install_phase(
        app,
        &progress_context,
        "downloading",
        format!("Downloading {}", asset.name),
    );
    if let Err(err) =
        download_asset_to_path(&asset, &archive_path, |downloaded_bytes, total_bytes| {
            emit_install_download_progress(app, &progress_context, downloaded_bytes, total_bytes);
        })
    {
        emit_install_failed(app, &progress_context, "downloading", err.clone());
        return Err(err);
    }

    let mut failure_phase = "extracting";
    let install_result = (|| -> Result<ManagedRuntimeTool, String> {
        emit_install_phase(
            app,
            &progress_context,
            "extracting",
            format!("Extracting {}", asset.name),
        );
        extract_archive(&archive_path, &staging_dir)?;
        let discovered_binary = find_binary_path(&staging_dir, spec)?;
        mark_binary_executable(&discovered_binary)?;
        let relative_binary_path = discovered_binary
            .strip_prefix(&staging_dir)
            .map_err(|err| format!("failed to normalize installed binary path: {err}"))?
            .to_path_buf();
        let current_dir = current_install_dir(&managed_root, spec);

        failure_phase = "activating";
        emit_install_phase(
            app,
            &progress_context,
            "activating",
            format!("Activating {} {}", spec.label, release.tag_name),
        );
        if current_dir.exists() {
            fs::remove_dir_all(&current_dir).map_err(|err| {
                format!(
                    "failed to replace existing installation {}: {err}",
                    current_dir.display()
                )
            })?;
        }

        fs::rename(&staging_dir, &current_dir).map_err(|err| {
            format!(
                "failed to activate installation {} -> {}: {err}",
                staging_dir.display(),
                current_dir.display()
            )
        })?;

        let metadata = InstalledToolMetadata {
            name: spec.name.to_string(),
            label: spec.label.to_string(),
            repo: spec.repo.to_string(),
            version: release.tag_name.clone(),
            asset_name: asset.name.clone(),
            binary_relative_path: relative_binary_path.display().to_string(),
            install_location: install_location.clone(),
            managed_root: managed_root.display().to_string(),
            installed_at_unix_ms: now_unix_ms(),
        };
        write_metadata(&metadata_path(&managed_root, spec), &metadata)?;

        let binary_path = current_dir.join(&relative_binary_path);
        Ok(ManagedRuntimeTool {
            name: spec.name.to_string(),
            label: spec.label.to_string(),
            installed: true,
            version: Some(release.tag_name.clone()),
            binary_path: Some(binary_path.display().to_string()),
            install_dir: Some(current_dir.display().to_string()),
            managed_root: Some(managed_root.display().to_string()),
            install_location: Some(install_location.clone()),
            source: Some("managed".to_string()),
            repo: spec.repo.to_string(),
        })
    })();

    let _ = fs::remove_file(&archive_path);
    let _ = fs::remove_dir_all(&staging_dir);

    match install_result {
        Ok(tool) => {
            emit_install_completed(
                app,
                &progress_context,
                format!("{} {} installed successfully", spec.label, release.tag_name),
            );
            Ok(tool)
        }
        Err(err) => {
            emit_install_failed(app, &progress_context, failure_phase, err.clone());
            Err(err)
        }
    }
}
