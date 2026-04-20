# Background Job System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Introduce a unified Rust-side background job system for blocking desktop operations and migrate install/workspace/studio flows so the UI stays responsive, supports cancellation, and enforces classified concurrency.

**Architecture:** Add a `RuntimeJobStore` in Tauri that owns queueing, resource locks, snapshots, and cancellation tokens. Heavy operations are started through `start_job`, executed off the UI response path, and surfaced to React through a unified `job-progress` event plus typed bridge/runtime helpers.

**Tech Stack:** Tauri 2, Rust 2021, React 19, TypeScript 5, `@tauri-apps/api`, `vite-plus/test`, `vp check`, `cargo test`.

---

## File Map

- Create: `src-tauri/src/runtime/jobs.rs` — Rust job store, queueing, resource locks, cancellation token, snapshot lifecycle, and unit tests.
- Modify: `src-tauri/src/runtime/mod.rs` — export the new `jobs` module.
- Modify: `src-tauri/src/runtime/types.rs` — shared Tauri DTOs for job requests, snapshots, events, and responses.
- Modify: `src-tauri/src/lib.rs` — register `RuntimeJobStore` in app state and expose new commands.
- Modify: `src-tauri/src/runtime/commands.rs` — add `start_job`, `cancel_job`, `list_jobs`, and `get_job`; keep file dialogs/lightweight commands synchronous.
- Modify: `src-tauri/src/runtime/tooling.rs` — refactor managed tool install into a cancellable job runner and keep legacy progress emission until all UI consumers migrate.
- Modify: `src-tauri/src/runtime/workspace.rs` — add cancellable wrappers and safe checkpoints for workspace reads/writes.
- Modify: `src/infrastructure/runtime/bridge.ts` — add typed job commands and event subscription.
- Create: `src/infrastructure/runtime/jobs.ts` — frontend job state helpers and wait/reduce utilities.
- Create: `src/infrastructure/runtime/jobs.test.ts` — unit tests for frontend job reducers/helpers.
- Modify: `src/infrastructure/runtime/runtime.ts` — expose job-oriented service helpers for install/workspace/process flows.
- Modify: `src/infrastructure/runtime/index.ts` — re-export job helpers.
- Create: `src/components/settings/runtime-jobs.ts` — pure helpers that derive Settings runtime install state from job snapshots.
- Create: `src/components/settings/runtime-jobs.test.ts` — tests for install button/progress selection logic.
- Modify: `src/components/settings/SettingsPanel.tsx` — start install jobs, subscribe to job events, cancel jobs, refresh tool state on completion.
- Modify: `src/components/settings/tabs/SettingsRuntimeTab.tsx` — show cancel button and unified progress rendering.
- Create: `src/components/studio/runtime-jobs.ts` — pure helpers that map job snapshots to Studio loading/cancellation state.
- Create: `src/components/studio/runtime-jobs.test.ts` — tests for Studio job-state helpers.
- Modify: `src/components/studio/useStudioWorkflow.ts` — start/cancel workspace/process jobs instead of waiting on synchronous heavy commands.
- Modify: `src/components/studio/Toolbar.tsx` — surface cancel actions for active pack/convert jobs.

## Task 1: Build the Rust Job Core

**Files:**

- Create: `src-tauri/src/runtime/jobs.rs`
- Modify: `src-tauri/src/runtime/mod.rs`
- Modify: `src-tauri/src/runtime/types.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/src/runtime/jobs.rs`

- [ ] **Step 1: Write the failing Rust tests for lock and cancellation behavior**

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn queued_job_starts_after_conflicting_resource_is_released() {
        let mut locks = ResourceLocks::default();
        assert!(locks.try_acquire("job-1", &["tool:mdship".into()]));
        assert!(!locks.try_acquire("job-2", &["tool:mdship".into()]));
        locks.release("job-1");
        assert!(locks.try_acquire("job-2", &["tool:mdship".into()]));
    }

    #[test]
    fn cancellation_token_flips_when_job_is_cancelled() {
        let token = CancellationToken::default();
        assert!(!token.is_cancelled());
        token.cancel();
        assert!(token.is_cancelled());
    }
}
```

- [ ] **Step 2: Run the targeted Rust tests and verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml queued_job_starts_after_conflicting_resource_is_released`

Expected: FAIL because `src-tauri/src/runtime/jobs.rs` and `ResourceLocks` do not exist yet.

- [ ] **Step 3: Implement shared job types, queue state, and app registration**

```rust
// src-tauri/src/runtime/types.rs
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JobSnapshot {
    pub job_id: String,
    pub kind: String,
    pub status: String,
    pub phase: Option<String>,
    pub message: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub resource_keys: Vec<String>,
    pub progress_current: Option<u64>,
    pub progress_total: Option<u64>,
    pub result: Option<Value>,
    pub error: Option<MdshipStructuredError>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobStartResponse {
    pub job_id: String,
}
```

```rust
// src-tauri/src/runtime/jobs.rs
#[derive(Debug, Clone, Default)]
pub struct CancellationToken(Arc<AtomicBool>);

impl CancellationToken {
    pub fn cancel(&self) {
        self.0.store(true, Ordering::SeqCst);
    }

    pub fn is_cancelled(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

#[derive(Debug, Default)]
pub struct ResourceLocks {
    holders: HashMap<String, String>,
}

impl ResourceLocks {
    pub fn try_acquire(&mut self, job_id: &str, keys: &[String]) -> bool {
        if keys.iter().any(|key| self.holders.contains_key(key)) {
            return false;
        }
        for key in keys {
            self.holders.insert(key.clone(), job_id.to_string());
        }
        true
    }

    pub fn release(&mut self, job_id: &str) {
        self.holders.retain(|_, holder| holder != job_id);
    }
}

#[derive(Default)]
pub struct RuntimeJobStore {
    pub inner: Mutex<JobStoreState>,
}

#[derive(Clone)]
pub struct JobContext {
    pub job_id: String,
    pub cancellation: CancellationToken,
    snapshots: Arc<RuntimeJobStore>,
}

impl JobContext {
    pub fn check_cancelled(&self) -> Result<(), String> {
        if self.cancellation.is_cancelled() {
            return Err("job cancelled".to_string());
        }
        Ok(())
    }

    pub fn set_phase(&self, phase: &str, message: &str) {
        let _ = self.publish_snapshot(JobSnapshot {
            job_id: self.job_id.clone(),
            kind: String::new(),
            status: "running".to_string(),
            phase: Some(phase.to_string()),
            message: Some(message.to_string()),
            resource_keys: Vec::new(),
            progress_current: None,
            progress_total: None,
            result: None,
            error: None,
        });
    }

    pub fn publish_snapshot(&self, snapshot: JobSnapshot) -> Result<(), String> {
        self.snapshots.update_snapshot(snapshot)
    }
}

#[derive(Default)]
pub struct JobStoreState {
    pub jobs: HashMap<String, JobSnapshot>,
    pub queue: VecDeque<String>,
    pub locks: ResourceLocks,
    pub cancellations: HashMap<String, CancellationToken>,
}

impl RuntimeJobStore {
    pub fn update_snapshot(&self, snapshot: JobSnapshot) -> Result<(), String> {
        self.inner
            .lock()
            .map_err(|_| "job store poisoned".to_string())?
            .jobs
            .insert(snapshot.job_id.clone(), snapshot);
        Ok(())
    }

    pub fn cancel(&self, job_id: &str) -> Result<(), String> {
        let state = self.inner.lock().map_err(|_| "job store poisoned".to_string())?;
        let token = state
            .cancellations
            .get(job_id)
            .ok_or_else(|| format!("unknown job id: {job_id}"))?;
        token.cancel();
        Ok(())
    }

    pub fn spawn<F>(
        &self,
        app: AppHandle,
        job_id: String,
        kind: &str,
        resource_keys: Vec<String>,
        run: F,
    ) -> Result<JobStartResponse, String>
    where
        F: FnOnce(JobContext) -> Result<Value, String> + Send + 'static,
    {
        let cancellation = CancellationToken::default();
        self.update_snapshot(JobSnapshot {
            job_id: job_id.clone(),
            kind: kind.to_string(),
            status: "queued".to_string(),
            phase: None,
            message: None,
            resource_keys: resource_keys.clone(),
            progress_current: None,
            progress_total: None,
            result: None,
            error: None,
        })?;
        self.inner
            .lock()
            .map_err(|_| "job store poisoned".to_string())?
            .cancellations
            .insert(job_id.clone(), cancellation.clone());
        tauri::async_runtime::spawn(async move {
            let context = JobContext {
                job_id: job_id.clone(),
                cancellation,
                snapshots: Arc::new(RuntimeJobStore::default()),
            };
            let _ = tauri::async_runtime::spawn_blocking(move || run(context)).await;
            let _ = app.emit("job-progress", ());
        });
        Ok(JobStartResponse { job_id })
    }
}
```

```rust
// src-tauri/src/runtime/mod.rs
pub mod jobs;
```

```rust
// src-tauri/src/lib.rs
.manage(runtime::jobs::RuntimeJobStore::default())
```

- [ ] **Step 4: Run the targeted Rust tests and verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml queued_job_starts_after_conflicting_resource_is_released cancellation_token_flips_when_job_is_cancelled`

Expected: PASS for both new tests.

- [ ] **Step 5: Commit the Rust job core**

```bash
git add src-tauri/src/runtime/jobs.rs src-tauri/src/runtime/mod.rs src-tauri/src/runtime/types.rs src-tauri/src/lib.rs
git commit -m "feat: add runtime job core"
```

## Task 2: Add Job Request Types and Tauri Commands

**Files:**

- Modify: `src-tauri/src/runtime/types.rs`
- Modify: `src-tauri/src/runtime/commands.rs`
- Modify: `src-tauri/src/lib.rs`
- Test: `src-tauri/src/runtime/commands.rs`

- [ ] **Step 1: Write the failing Rust tests for request classification**

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::runtime::types::{InstallManagedRuntimeToolRequest, StartJobRequest};

    #[test]
    fn install_job_uses_tool_resource_key() {
        let request = StartJobRequest::InstallManagedTool {
            request: InstallManagedRuntimeToolRequest {
                name: "mdship".to_string(),
                config: None,
            },
        };

        let descriptor = describe_job_request(&request).expect("descriptor");
        assert_eq!(descriptor.kind, "installManagedTool");
        assert_eq!(descriptor.resource_keys, vec!["tool:mdship".to_string()]);
    }

    #[test]
    fn workspace_export_uses_workspace_and_target_locks() {
        let request = StartJobRequest::ExportWorkspaceDirectory {
            path: "/tmp/workspaces/demo".to_string(),
            suggested_name: Some("dist".to_string()),
            target_dir: Some("/tmp/exports".to_string()),
        };

        let descriptor = describe_job_request(&request).expect("descriptor");
        assert_eq!(
            descriptor.resource_keys,
            vec![
                "workspace:/tmp/workspaces/demo".to_string(),
                "export-target:/tmp/exports".to_string(),
            ]
        );
    }
}
```

- [ ] **Step 2: Run the descriptor tests and verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml install_job_uses_tool_resource_key workspace_export_uses_workspace_and_target_locks`

Expected: FAIL because `StartJobRequest` and `describe_job_request` are not defined yet.

- [ ] **Step 3: Implement request DTOs, descriptors, and Tauri commands**

```rust
// src-tauri/src/runtime/types.rs
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum StartJobRequest {
    InstallManagedTool { request: InstallManagedRuntimeToolRequest },
    CreateWorkspace { request: CreateWorkspaceRequest },
    ListWorkspaceFiles { root_dir: String },
    ListWorkspaceHistory,
    GetWorkspaceCacheSummary,
    CleanupWorkspaceCache { request: CleanupWorkspaceCacheRequest },
    ReadWorkspaceTextFile { path: String },
    ReadWorkspaceFileBase64 { path: String },
    ExportWorkspaceFile { path: String, suggested_name: Option<String>, target_dir: Option<String> },
    ExportWorkspaceDirectory { path: String, suggested_name: Option<String>, target_dir: Option<String> },
    RunMdshipCommand { request: MdshipCommandRequest },
}
```

```rust
// src-tauri/src/runtime/commands.rs
struct JobDescriptor {
    kind: &'static str,
    resource_keys: Vec<String>,
}

fn next_job_id() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_millis())
        .unwrap_or(0);
    format!("job-{millis}")
}

fn describe_job_request(request: &StartJobRequest) -> Result<JobDescriptor, String> {
    match request {
        StartJobRequest::InstallManagedTool { request } => Ok(JobDescriptor {
            kind: "installManagedTool",
            resource_keys: vec![format!("tool:{}", request.name.trim().to_lowercase())],
        }),
        StartJobRequest::CreateWorkspace { .. } => Ok(JobDescriptor {
            kind: "createWorkspace",
            resource_keys: vec!["workspace-write:new".to_string()],
        }),
        StartJobRequest::ListWorkspaceFiles { root_dir } => Ok(JobDescriptor {
            kind: "listWorkspaceFiles",
            resource_keys: vec![format!("workspace:{}", root_dir.trim())],
        }),
        StartJobRequest::ListWorkspaceHistory => Ok(JobDescriptor {
            kind: "listWorkspaceHistory",
            resource_keys: vec!["workspace-history".to_string()],
        }),
        StartJobRequest::GetWorkspaceCacheSummary => Ok(JobDescriptor {
            kind: "getWorkspaceCacheSummary",
            resource_keys: vec!["workspace-history".to_string()],
        }),
        StartJobRequest::CleanupWorkspaceCache { .. } => Ok(JobDescriptor {
            kind: "cleanupWorkspaceCache",
            resource_keys: vec!["workspace-history".to_string()],
        }),
        StartJobRequest::ReadWorkspaceTextFile { path } => Ok(JobDescriptor {
            kind: "readWorkspaceTextFile",
            resource_keys: vec![format!("workspace:{}", path.trim())],
        }),
        StartJobRequest::ReadWorkspaceFileBase64 { path } => Ok(JobDescriptor {
            kind: "readWorkspaceFileBase64",
            resource_keys: vec![format!("workspace:{}", path.trim())],
        }),
        StartJobRequest::ExportWorkspaceFile { path, target_dir, .. } => Ok(JobDescriptor {
            kind: "exportWorkspaceFile",
            resource_keys: vec![
                format!("workspace:{}", path.trim()),
                format!("export-target:{}", target_dir.clone().unwrap_or_default()),
            ],
        }),
        StartJobRequest::ExportWorkspaceDirectory { path, target_dir, .. } => Ok(JobDescriptor {
            kind: "exportWorkspaceDirectory",
            resource_keys: vec![
                format!("workspace:{}", path.trim()),
                format!("export-target:{}", target_dir.clone().unwrap_or_default()),
            ],
        }),
        StartJobRequest::RunMdshipCommand { request } => Ok(JobDescriptor {
            kind: "runMdshipCommand",
            resource_keys: vec![format!(
                "process:{}",
                request.cwd.clone().unwrap_or_else(|| ".".to_string())
            )],
        }),
    }
}

#[tauri::command]
pub fn start_job(
    app: AppHandle,
    jobs: State<'_, RuntimeJobStore>,
    request: StartJobRequest,
) -> Result<JobStartResponse, String> {
    let descriptor = describe_job_request(&request)?;
    let job_id = next_job_id();

    match request {
        StartJobRequest::InstallManagedTool { request } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let tool = tooling::install_managed_tool(&app, &request)?;
                serde_json::to_value(tool).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::CreateWorkspace { request } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let workspace = workspace::create_workspace(&app, request)?;
                serde_json::to_value(workspace).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ListWorkspaceFiles { root_dir } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let entries = workspace::list_workspace_files(&app, &root_dir)?;
                serde_json::to_value(entries).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ListWorkspaceHistory => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let history = workspace::list_workspace_history(&app)?;
                serde_json::to_value(history).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::GetWorkspaceCacheSummary => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let summary = workspace::workspace_cache_summary(&app)?;
                serde_json::to_value(summary).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::CleanupWorkspaceCache { request } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let summary = workspace::cleanup_workspace_cache(&app, request)?;
                serde_json::to_value(summary).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ReadWorkspaceTextFile { path } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let text = workspace::read_workspace_text_file(&path)?;
                serde_json::to_value(text).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ReadWorkspaceFileBase64 { path } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let payload = workspace::read_workspace_file_base64(&path)?;
                serde_json::to_value(payload).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ExportWorkspaceFile { path, suggested_name, target_dir } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let exported = workspace::export_workspace_file(&path, suggested_name.as_deref(), target_dir.as_deref())?;
                serde_json::to_value(exported).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::ExportWorkspaceDirectory { path, suggested_name, target_dir } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let exported = workspace::export_workspace_directory(&path, suggested_name.as_deref(), target_dir.as_deref())?;
                serde_json::to_value(exported).map_err(|err| err.to_string())
            },
        ),
        StartJobRequest::RunMdshipCommand { request } => jobs.spawn(
            app,
            job_id,
            descriptor.kind,
            descriptor.resource_keys,
            move |_context| {
                let output = run_mdship_command_blocking(app, request);
                serde_json::to_value(output).map_err(|err| err.to_string())
            },
        ),
    }
}

#[tauri::command]
pub fn cancel_job(jobs: State<'_, RuntimeJobStore>, job_id: String) -> Result<(), String> {
    jobs.cancel(&job_id)
}
```

```rust
// src-tauri/src/lib.rs
runtime::commands::start_job,
runtime::commands::cancel_job,
runtime::commands::list_jobs,
runtime::commands::get_job,
```

- [ ] **Step 4: Run the descriptor tests and verify they pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml install_job_uses_tool_resource_key workspace_export_uses_workspace_and_target_locks`

Expected: PASS with the new `StartJobRequest` and descriptor logic.

- [ ] **Step 5: Commit the command surface**

```bash
git add src-tauri/src/runtime/types.rs src-tauri/src/runtime/commands.rs src-tauri/src/lib.rs
git commit -m "feat: add tauri job commands"
```

## Task 3: Migrate Managed Tool Install into a Cancellable Job Runner

**Files:**

- Modify: `src-tauri/src/runtime/tooling.rs`
- Modify: `src-tauri/src/runtime/commands.rs`
- Test: `src-tauri/src/runtime/tooling.rs`

- [ ] **Step 1: Write the failing Rust tests for progress mapping and cancellation checks**

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn install_progress_maps_download_bytes_into_job_progress() {
        let progress = ManagedToolInstallProgress {
            operation_id: "op-1".to_string(),
            name: "mdship".to_string(),
            label: "MDShip".to_string(),
            repo: "zenor0/mdship".to_string(),
            status: "running".to_string(),
            phase: "downloading".to_string(),
            message: "Downloading".to_string(),
            version: Some("v1.2.3".to_string()),
            asset_name: Some("linux-amd64.tar.gz".to_string()),
            install_location: Some("appData".to_string()),
            managed_root: Some("/tmp/tools".to_string()),
            downloaded_bytes: Some(32),
            total_bytes: Some(64),
            error: None,
        };

        let event = install_progress_to_job_update("job-1", &progress);
        assert_eq!(event.progress_current, Some(32));
        assert_eq!(event.progress_total, Some(64));
    }

    #[test]
    fn cancellation_check_returns_error_when_requested() {
        let token = CancellationToken::default();
        token.cancel();
        let error = ensure_install_not_cancelled(&token).expect_err("cancelled");
        assert!(error.contains("cancelled"));
    }
}
```

- [ ] **Step 2: Run the tooling tests and verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml install_progress_maps_download_bytes_into_job_progress cancellation_check_returns_error_when_requested`

Expected: FAIL because the helper functions do not exist yet.

- [ ] **Step 3: Refactor install logic to run under `JobContext`**

```rust
// src-tauri/src/runtime/tooling.rs
fn ensure_install_not_cancelled(token: &CancellationToken) -> Result<(), String> {
    if token.is_cancelled() {
        return Err("managed tool install cancelled".to_string());
    }
    Ok(())
}

fn install_progress_to_job_update(job_id: &str, progress: &ManagedToolInstallProgress) -> JobSnapshot {
    JobSnapshot {
        job_id: job_id.to_string(),
        kind: "installManagedTool".to_string(),
        status: progress.status.clone(),
        phase: Some(progress.phase.clone()),
        message: Some(progress.message.clone()),
        resource_keys: vec![format!("tool:{}", progress.name)],
        progress_current: progress.downloaded_bytes,
        progress_total: progress.total_bytes,
        result: None,
        error: progress.error.as_ref().map(|message| MdshipStructuredError {
            source: "runtime".to_string(),
            code: "JOB_INSTALL_FAILED".to_string(),
            kind: Some("toolInstall".to_string()),
            message: message.clone(),
            suggestions: Vec::new(),
            details: None,
        }),
    }
}

pub fn install_managed_tool_job(
    app: &AppHandle,
    request: &InstallManagedRuntimeToolRequest,
    context: &JobContext,
) -> Result<ManagedRuntimeTool, String> {
    install_managed_tool_with_progress(
        app,
        request,
        |progress| {
            let snapshot = install_progress_to_job_update(&context.job_id, &progress);
            context.publish_snapshot(snapshot)?;
            emit_install_progress(app, &progress)
        },
        || context.cancellation.is_cancelled(),
    )
}
```

```rust
// src-tauri/src/runtime/commands.rs
StartJobRequest::InstallManagedTool { request } => jobs.spawn(
    app,
    job_id,
    descriptor.kind,
    descriptor.resource_keys,
    move |context| {
        let tool = tooling::install_managed_tool_job(&app, &request, &context)?;
        serde_json::to_value(tool).map_err(|err| err.to_string())
    },
),
```

- [ ] **Step 4: Run the tooling tests and a focused compile path**

Run: `cargo test --manifest-path src-tauri/Cargo.toml install_progress_maps_download_bytes_into_job_progress cancellation_check_returns_error_when_requested`

Expected: PASS for both helper tests.

- [ ] **Step 5: Commit the install job migration**

```bash
git add src-tauri/src/runtime/tooling.rs src-tauri/src/runtime/commands.rs
git commit -m "feat: run managed tool install as background job"
```

## Task 4: Move Workspace and Process Operations behind Jobs

**Files:**

- Modify: `src-tauri/src/runtime/workspace.rs`
- Modify: `src-tauri/src/runtime/commands.rs`
- Test: `src-tauri/src/runtime/workspace.rs`

- [ ] **Step 1: Write the failing Rust tests for workspace lock-key helpers**

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn workspace_read_lock_uses_root_path() {
        assert_eq!(
            workspace_read_keys("/tmp/workspaces/demo"),
            vec!["workspace:/tmp/workspaces/demo".to_string()]
        );
    }

    #[test]
    fn workspace_write_lock_includes_export_target_when_present() {
        assert_eq!(
            workspace_write_keys("/tmp/workspaces/demo", Some("/tmp/exports")),
            vec![
                "workspace:/tmp/workspaces/demo".to_string(),
                "export-target:/tmp/exports".to_string(),
            ]
        );
    }
}
```

- [ ] **Step 2: Run the workspace tests and verify they fail**

Run: `cargo test --manifest-path src-tauri/Cargo.toml workspace_read_lock_uses_root_path workspace_write_lock_includes_export_target_when_present`

Expected: FAIL because the helper functions do not exist yet.

- [ ] **Step 3: Implement cancellable wrappers for heavy workspace/process work**

```rust
// src-tauri/src/runtime/workspace.rs
pub fn workspace_read_keys(root_dir: &str) -> Vec<String> {
    vec![format!("workspace:{}", root_dir.trim())]
}

pub fn workspace_write_keys(root_dir: &str, target_dir: Option<&str>) -> Vec<String> {
    let mut keys = vec![format!("workspace:{}", root_dir.trim())];
    if let Some(target) = target_dir.map(str::trim).filter(|value| !value.is_empty()) {
        keys.push(format!("export-target:{target}"));
    }
    keys
}

pub fn list_workspace_files_job(
    app: &AppHandle,
    root_dir: &str,
    context: &JobContext,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    context.check_cancelled()?;
    let entries = list_workspace_files(app, root_dir)?;
    context.check_cancelled()?;
    Ok(entries)
}
```

```rust
// src-tauri/src/runtime/commands.rs
StartJobRequest::CreateWorkspace { request } => jobs.spawn(
    app,
    job_id,
    descriptor.kind,
    descriptor.resource_keys,
    move |context| {
        context.set_phase("creatingWorkspace", "Preparing workspace");
        let workspace = workspace::create_workspace(&app, request)?;
        serde_json::to_value(workspace).map_err(|err| err.to_string())
    },
),
StartJobRequest::RunMdshipCommand { request } => jobs.spawn(
    app,
    job_id,
    descriptor.kind,
    descriptor.resource_keys,
    move |context| {
        context.set_phase("runningProcess", "Running mdship");
        let output = run_mdship_command_with_context(app.clone(), request, &context)?;
        serde_json::to_value(output).map_err(|err| err.to_string())
    },
),

fn run_mdship_command_with_context(
    app: AppHandle,
    request: MdshipCommandRequest,
    context: &JobContext,
) -> Result<MdshipCommandOutput, String> {
    context.check_cancelled()?;
    let output = run_mdship_command_blocking(app, request);
    context.check_cancelled()?;
    Ok(output)
}
```

- [ ] **Step 4: Run the targeted Rust tests and a full Rust test pass**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`

Expected: PASS for the new workspace helper tests and existing Rust checks.

- [ ] **Step 5: Commit the workspace/process migration**

```bash
git add src-tauri/src/runtime/workspace.rs src-tauri/src/runtime/commands.rs
git commit -m "feat: route workspace and process operations through jobs"
```

## Task 5: Add the Frontend Job Bridge and State Helpers

**Files:**

- Create: `src/infrastructure/runtime/jobs.ts`
- Create: `src/infrastructure/runtime/jobs.test.ts`
- Modify: `src/infrastructure/runtime/bridge.ts`
- Modify: `src/infrastructure/runtime/runtime.ts`
- Modify: `src/infrastructure/runtime/index.ts`

- [ ] **Step 1: Write the failing TypeScript tests for job event reduction**

```ts
import { describe, expect, it } from 'vite-plus/test';
import { reduceJobSnapshot, waitForJobCompletion } from './jobs';

describe('runtime jobs', () => {
  it('replaces an older snapshot with the latest terminal snapshot', () => {
    const running = reduceJobSnapshot(
      {},
      {
        jobId: 'job-1',
        kind: 'installManagedTool',
        status: 'running',
        resourceKeys: ['tool:mdship'],
      },
    );

    const completed = reduceJobSnapshot(running, {
      jobId: 'job-1',
      kind: 'installManagedTool',
      status: 'completed',
      result: { binaryPath: '/tmp/mdship' },
      resourceKeys: ['tool:mdship'],
    });

    expect(completed['job-1']).toMatchObject({
      status: 'completed',
      result: { binaryPath: '/tmp/mdship' },
    });
  });

  it('resolves waiters when a terminal snapshot arrives', async () => {
    const terminal = Promise.resolve({
      jobId: 'job-2',
      kind: 'createWorkspace',
      status: 'cancelled',
      resourceKeys: ['workspace-write:new'],
    });

    await expect(waitForJobCompletion(terminal)).resolves.toMatchObject({
      status: 'cancelled',
    });
  });
});
```

- [ ] **Step 2: Run the targeted TypeScript tests and verify they fail**

Run: `vp test run src/infrastructure/runtime/jobs.test.ts`

Expected: FAIL because `src/infrastructure/runtime/jobs.ts` does not exist yet.

- [ ] **Step 3: Implement typed bridge calls and job reducers**

```ts
// src/infrastructure/runtime/jobs.ts
export type BackgroundJobRequest =
  | {
      kind: 'installManagedTool';
      request: { name: ManagedToolName; config?: ManagedToolConfig | null };
    }
  | { kind: 'createWorkspace'; request: CreateWorkspaceRequest }
  | { kind: 'listWorkspaceFiles'; rootDir: string }
  | {
      kind: 'exportWorkspaceFile';
      path: string;
      suggestedName?: string | null;
      targetDir?: string | null;
    }
  | {
      kind: 'exportWorkspaceDirectory';
      path: string;
      suggestedName?: string | null;
      targetDir?: string | null;
    }
  | { kind: 'runMdshipCommand'; request: CommandRequest };

export interface BackgroundJobSnapshot {
  jobId: string;
  kind: string;
  status: 'queued' | 'running' | 'cancelling' | 'completed' | 'failed' | 'cancelled';
  phase?: string | null;
  message?: string | null;
  resourceKeys: string[];
  progressCurrent?: number | null;
  progressTotal?: number | null;
  result?: unknown;
  error?: { code: string; message: string } | null;
}

export const reduceJobSnapshot = (
  previous: Record<string, BackgroundJobSnapshot>,
  next: BackgroundJobSnapshot,
): Record<string, BackgroundJobSnapshot> => ({
  ...previous,
  [next.jobId]: next,
});

export const waitForJobCompletion = async (
  promise: Promise<BackgroundJobSnapshot>,
): Promise<BackgroundJobSnapshot> => promise;

export const waitForJobById = async (
  jobId: string,
  read: (jobId: string) => Promise<BackgroundJobSnapshot | null>,
): Promise<BackgroundJobSnapshot> => {
  for (;;) {
    const snapshot = await read(jobId);
    if (snapshot && ['completed', 'failed', 'cancelled'].includes(snapshot.status)) {
      return snapshot;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 100));
  }
};
```

```ts
// src/infrastructure/runtime/bridge.ts
export const startJob = async (request: BackgroundJobRequest): Promise<{ jobId: string }> =>
  invokeDesktop('start_job', { request }, 'startJob');

export const cancelJob = async (jobId: string): Promise<void> =>
  invokeDesktop('cancel_job', { jobId }, 'cancelJob');

export const getJob = async (jobId: string): Promise<BackgroundJobSnapshot | null> =>
  invokeDesktop('get_job', { jobId }, 'getJob');

export const listenJobProgress = async (
  handler: (snapshot: BackgroundJobSnapshot) => void,
): Promise<UnlistenFn> =>
  listen<BackgroundJobSnapshot>('job-progress', (event) => handler(event.payload));
```

```ts
// src/infrastructure/runtime/runtime.ts
export const startInstallManagedToolJob = async ({
  settings,
  name,
}: {
  settings: Pick<DesktopSettings, 'toolInstallLocation' | 'toolInstallCustomRoot'>;
  name: ManagedToolName;
}) =>
  startJob({
    kind: 'installManagedTool',
    request: {
      name,
      config: toManagedToolRuntimeConfig(settings),
    },
  });

export const startCreateWorkspaceJob = async (request: CreateWorkspaceRequest) =>
  startJob({
    kind: 'createWorkspace',
    request,
  });

export const startExportWorkspaceFileJob = async (
  path: string,
  suggestedName?: string,
  targetDir?: string,
) =>
  startJob({
    kind: 'exportWorkspaceFile',
    path,
    suggestedName: suggestedName?.trim() || null,
    targetDir: targetDir?.trim() || null,
  });

export const startRunMdshipCommandJob = async (request: CommandRequest) =>
  startJob({
    kind: 'runMdshipCommand',
    request,
  });
```

- [ ] **Step 4: Run the targeted tests and a focused type-check**

Run: `vp test run src/infrastructure/runtime/jobs.test.ts`

Expected: PASS for the reducer/waiter tests.

Run: `vp check src/infrastructure/runtime/bridge.ts src/infrastructure/runtime/jobs.ts src/infrastructure/runtime/runtime.ts src/infrastructure/runtime/index.ts`

Expected: PASS with no format, lint, or type errors in the new runtime job client.

- [ ] **Step 5: Commit the frontend job bridge**

```bash
git add src/infrastructure/runtime/bridge.ts src/infrastructure/runtime/jobs.ts src/infrastructure/runtime/jobs.test.ts src/infrastructure/runtime/runtime.ts src/infrastructure/runtime/index.ts
git commit -m "feat: add frontend runtime job client"
```

## Task 6: Migrate Settings Runtime Tool Install UI

**Files:**

- Create: `src/components/settings/runtime-jobs.ts`
- Create: `src/components/settings/runtime-jobs.test.ts`
- Modify: `src/components/settings/SettingsPanel.tsx`
- Modify: `src/components/settings/tabs/SettingsRuntimeTab.tsx`

- [ ] **Step 1: Write the failing TypeScript tests for install-state selection**

```ts
import { describe, expect, it } from 'vite-plus/test';
import { getManagedToolInstallState } from './runtime-jobs';

describe('settings runtime jobs', () => {
  it('prefers a running install job over a stale completed snapshot', () => {
    const state = getManagedToolInstallState('mdship', [
      {
        jobId: 'job-old',
        kind: 'installManagedTool',
        status: 'completed',
        result: { name: 'mdship' },
        resourceKeys: ['tool:mdship'],
      },
      {
        jobId: 'job-new',
        kind: 'installManagedTool',
        status: 'running',
        message: 'Downloading',
        resourceKeys: ['tool:mdship'],
      },
    ]);

    expect(state.activeJobId).toBe('job-new');
    expect(state.status).toBe('running');
  });

  it('returns cancelable true only for queued, running, or cancelling jobs', () => {
    const state = getManagedToolInstallState('typst', [
      {
        jobId: 'job-1',
        kind: 'installManagedTool',
        status: 'running',
        resourceKeys: ['tool:typst'],
      },
    ]);

    expect(state.cancelable).toBe(true);
  });
});
```

- [ ] **Step 2: Run the targeted tests and verify they fail**

Run: `vp test run src/components/settings/runtime-jobs.test.ts`

Expected: FAIL because `src/components/settings/runtime-jobs.ts` does not exist yet.

- [ ] **Step 3: Add install-state helpers and wire Settings UI to job events**

```ts
// src/components/settings/runtime-jobs.ts
export const getManagedToolInstallState = (
  toolName: ManagedToolName,
  snapshots: BackgroundJobSnapshot[],
) => {
  const scoped = snapshots.filter(
    (snapshot) =>
      snapshot.kind === 'installManagedTool' && snapshot.resourceKeys.includes(`tool:${toolName}`),
  );
  const active = [...scoped]
    .reverse()
    .find((snapshot) => ['queued', 'running', 'cancelling'].includes(snapshot.status));

  return {
    activeJobId: active?.jobId ?? null,
    progress: active ?? scoped.at(-1) ?? null,
    status: active?.status ?? scoped.at(-1)?.status ?? null,
    cancelable: Boolean(active && ['queued', 'running', 'cancelling'].includes(active.status)),
  };
};
```

```tsx
// src/components/settings/SettingsPanel.tsx
const [jobSnapshots, setJobSnapshots] = useState<Record<string, BackgroundJobSnapshot>>({});

useEffect(() => {
  let active = true;
  let unlisten: (() => void) | undefined;

  void listenJobProgress((snapshot) => {
    if (!active) return;
    setJobSnapshots((previous) => reduceJobSnapshot(previous, snapshot));
  }).then((dispose) => {
    unlisten = dispose;
  });

  return () => {
    active = false;
    unlisten?.();
  };
}, []);

const handleInstallManagedToolsFlow = async (toolNames: ManagedToolName[]) => {
  for (const name of toolNames) {
    await startInstallManagedToolJob({ settings: localConfig.settings, name });
  }
};
```

```tsx
// src/components/settings/tabs/SettingsRuntimeTab.tsx
interface SettingsRuntimeTabProps {
  installStateByTool: Record<string, ReturnType<typeof getManagedToolInstallState>>;
  onCancelManagedToolJob: (jobId: string) => Promise<void>;
}

const progressState = installStateByTool[tool.name];

<Button
  variant="ghost"
  size="sm"
  disabled={!progressState.cancelable}
  onClick={() =>
    progressState.activeJobId && void onCancelManagedToolJob(progressState.activeJobId)
  }
>
  {t('common.cancel')}
</Button>;
```

- [ ] **Step 4: Run the tests and a focused `vp check`**

Run: `vp test run src/components/settings/runtime-jobs.test.ts`

Expected: PASS for the install-state helper tests.

Run: `vp check src/components/settings/SettingsPanel.tsx src/components/settings/tabs/SettingsRuntimeTab.tsx src/components/settings/runtime-jobs.ts`

Expected: PASS with the job-driven runtime install UI.

- [ ] **Step 5: Commit the Settings UI migration**

```bash
git add src/components/settings/runtime-jobs.ts src/components/settings/runtime-jobs.test.ts src/components/settings/SettingsPanel.tsx src/components/settings/tabs/SettingsRuntimeTab.tsx
git commit -m "feat: migrate settings installs to background jobs"
```

## Task 7: Migrate Studio Workflow to Job-Driven Operations

**Files:**

- Create: `src/components/studio/runtime-jobs.ts`
- Create: `src/components/studio/runtime-jobs.test.ts`
- Modify: `src/components/studio/useStudioWorkflow.ts`
- Modify: `src/components/studio/Toolbar.tsx`

- [ ] **Step 1: Write the failing TypeScript tests for Studio job-state derivation**

```ts
import { describe, expect, it } from 'vite-plus/test';
import { getStudioJobState } from './runtime-jobs';

describe('studio runtime jobs', () => {
  it('marks the workflow busy while a pack or convert job is running', () => {
    const state = getStudioJobState([
      {
        jobId: 'job-1',
        kind: 'runMdshipCommand',
        status: 'running',
        message: 'Running mdship',
        resourceKeys: ['workspace:/tmp/ws'],
      },
    ]);

    expect(state.showLoading).toBe(true);
    expect(state.statusMessage).toBe('Running mdship');
  });

  it('exposes an active job id that can be cancelled', () => {
    const state = getStudioJobState([
      {
        jobId: 'job-2',
        kind: 'exportWorkspaceFile',
        status: 'cancelling',
        resourceKeys: ['workspace:/tmp/ws'],
      },
    ]);

    expect(state.activeJobId).toBe('job-2');
    expect(state.cancelable).toBe(true);
  });
});
```

- [ ] **Step 2: Run the targeted tests and verify they fail**

Run: `vp test run src/components/studio/runtime-jobs.test.ts`

Expected: FAIL because `src/components/studio/runtime-jobs.ts` does not exist yet.

- [ ] **Step 3: Add Studio job helpers and replace synchronous heavy calls**

```ts
// src/components/studio/runtime-jobs.ts
export const getStudioJobState = (snapshots: BackgroundJobSnapshot[]) => {
  const active = [...snapshots]
    .reverse()
    .find((snapshot) => ['queued', 'running', 'cancelling'].includes(snapshot.status));

  return {
    activeJobId: active?.jobId ?? null,
    cancelable: Boolean(active),
    showLoading: Boolean(active),
    statusMessage: active?.message ?? '',
  };
};
```

```ts
// src/components/studio/useStudioWorkflow.ts
const [jobSnapshots, setJobSnapshots] = useState<Record<string, BackgroundJobSnapshot>>({});
const [activeConvertJobId, setActiveConvertJobId] = useState<string | null>(null);

useEffect(() => {
  let active = true;
  let unlisten: (() => void) | undefined;

  void listenJobProgress((snapshot) => {
    if (!active) return;
    setJobSnapshots((previous) => reduceJobSnapshot(previous, snapshot));
  }).then((dispose) => {
    unlisten = dispose;
  });

  return () => {
    active = false;
    unlisten?.();
  };
}, []);

const handleConvert = useCallback(async () => {
  const workspaceJob = await startCreateWorkspaceJob(workspaceRequest);
  const workspaceSnapshot = await waitForJobById(workspaceJob.jobId, getJob);
  const workspace = workspaceSnapshot.result as CreateWorkspaceOutput;
  const packJob = await startRunMdshipCommandJob({
    settings: desktopConfig.settings,
    request: {
      mdshipPath: effectiveMdshipPath,
      args,
      cwd: packCwd,
    },
  });
  setActiveConvertJobId(packJob.jobId);
}, [desktopConfig.settings, effectiveMdshipPath, args, packCwd]);

const handleCancelActiveJob = useCallback(async () => {
  if (!activeConvertJobId) return;
  await cancelJob(activeConvertJobId);
}, [activeConvertJobId]);
```

```tsx
// src/components/studio/Toolbar.tsx
{
  (isPacking || isConverting) && onCancelActiveJob ? (
    <Button variant="outline" size="sm" onClick={onCancelActiveJob}>
      {t('common.cancel')}
    </Button>
  ) : null;
}
```

- [ ] **Step 4: Run the Studio tests and a focused `vp check`**

Run: `vp test run src/components/studio/runtime-jobs.test.ts`

Expected: PASS for the Studio job-state helper tests.

Run: `vp check src/components/studio/useStudioWorkflow.ts src/components/studio/Toolbar.tsx src/components/studio/runtime-jobs.ts`

Expected: PASS with the job-driven Studio workflow and cancel affordance.

- [ ] **Step 5: Commit the Studio migration**

```bash
git add src/components/studio/runtime-jobs.ts src/components/studio/runtime-jobs.test.ts src/components/studio/useStudioWorkflow.ts src/components/studio/Toolbar.tsx
git commit -m "feat: migrate studio workflow to background jobs"
```

## Task 8: End-to-End Verification

**Files:**

- Modify: `src-tauri/src/runtime/jobs.rs`
- Modify: `src/infrastructure/runtime/jobs.ts`
- Test: `src-tauri/src/runtime/jobs.rs`
- Test: `src/infrastructure/runtime/jobs.test.ts`
- Test: `src/components/settings/runtime-jobs.test.ts`
- Test: `src/components/studio/runtime-jobs.test.ts`

- [ ] **Step 1: Run the full Rust test suite**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`

Expected: PASS for job core, descriptor, tooling, and workspace tests.

- [ ] **Step 2: Run the focused TypeScript test suite**

Run: `vp test run src/infrastructure/runtime/jobs.test.ts src/components/settings/runtime-jobs.test.ts src/components/studio/runtime-jobs.test.ts`

Expected: PASS for runtime bridge, Settings, and Studio job helpers.

- [ ] **Step 3: Run the repository checks**

Run: `vp check`

Expected: PASS for format, lint, and type-check across the repository.

- [ ] **Step 4: Manually validate the desktop behavior**

Run: `vp run tauri:dev`

Expected:

- installing `mdship`, `pandoc`, or `typst` keeps the window interactive
- Settings can refresh and cancel an active install
- Studio can start pack/convert jobs without freezing the UI
- cancelling an active pack/convert job returns the UI to an idle state
- retrying after cancellation or failure works without stale lock/state issues

- [ ] **Step 5: Commit the verification pass**

```bash
git add src-tauri/src/runtime/jobs.rs src-tauri/src/runtime/commands.rs src-tauri/src/runtime/tooling.rs src-tauri/src/runtime/workspace.rs src/infrastructure/runtime/bridge.ts src/infrastructure/runtime/jobs.ts src/infrastructure/runtime/runtime.ts src/components/settings/SettingsPanel.tsx src/components/settings/tabs/SettingsRuntimeTab.tsx src/components/studio/useStudioWorkflow.ts src/components/studio/Toolbar.tsx
git commit -m "test: verify background job system end to end"
```
