use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdshipCommandRequest {
    pub mdship_path: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub debug_logs: bool,
    pub managed_tool_config: Option<ManagedToolConfig>,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<MdshipStructuredError>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdshipStructuredError {
    pub source: String,
    pub code: String,
    pub kind: Option<String>,
    pub message: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub suggestions: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagedToolConfig {
    pub install_location: Option<String>,
    pub custom_root: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallManagedRuntimeToolRequest {
    pub name: String,
    pub config: Option<ManagedToolConfig>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagedRuntimeTool {
    pub name: String,
    pub label: String,
    pub installed: bool,
    pub version: Option<String>,
    pub binary_path: Option<String>,
    pub install_dir: Option<String>,
    pub managed_root: Option<String>,
    pub install_location: Option<String>,
    pub source: Option<String>,
    pub repo: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagedToolInstallProgress {
    pub operation_id: String,
    pub name: String,
    pub label: String,
    pub repo: String,
    pub status: String,
    pub phase: String,
    pub message: String,
    pub version: Option<String>,
    pub asset_name: Option<String>,
    pub install_location: Option<String>,
    pub managed_root: Option<String>,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceAssetInput {
    pub id: String,
    pub file_name: String,
    pub base64: String,
    pub relative_path: Option<String>,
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceHistoryEntry {
    pub path: String,
    pub name: String,
    pub updated_at_unix_ms: u64,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceCacheSummary {
    pub workspace_count: usize,
    pub total_bytes: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupWorkspaceCacheRequest {
    #[serde(default)]
    pub keep_history: bool,
    pub max_entries: Option<usize>,
    pub max_total_bytes: Option<u64>,
    pub preserve_paths: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupWorkspaceCacheResult {
    pub removed_paths: Vec<String>,
    pub workspace_count: usize,
    pub total_bytes: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolveResourcePathsRequest {
    #[serde(default)]
    pub roots: Vec<String>,
    #[serde(default)]
    pub resource_paths: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedResourcePath {
    pub resource_path: String,
    pub resolved_path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedTextFile {
    pub path: String,
    pub file_name: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedAssetFolder {
    pub path: String,
    pub folder_name: String,
}
