# Background Job Architecture Design

- Date: 2026-04-03
- Project: `mdship-gui`
- Status: Approved in conversation, awaiting user review of written spec

## Summary

The GUI currently risks becoming unresponsive when long-running desktop operations execute on a synchronous command path. The immediate symptom reported is runtime tool download and installation, but the design goal is broader: **all potentially blocking operations must be moved out of the UI response path**.

This design does **not** introduce a special “UI thread” concept. The React/Tauri WebView already serves as the interactive UI thread. Instead, the design introduces a **unified background job system** on the Rust side and a **job-oriented API** on the frontend so that the UI only starts jobs, subscribes to progress, and reacts to completion, failure, or cancellation.

## Goals

- Keep the GUI responsive during runtime tool download and installation.
- Move every potentially blocking operation behind a unified background job layer.
- Support cancellation for long-running jobs.
- Allow the UI to remain broadly usable while jobs run.
- Use classified concurrency:
  - downloads may run in parallel
  - reads may run in parallel with limits
  - writes must serialize on the same resource
  - installs/activations must be conservative
- Keep behavior correct after failure or cancellation so retries work cleanly.
- Let jobs continue while the application process remains alive, even if views change.

## Non-Goals

- Surviving full process termination and resuming jobs after restart.
- Allowing arbitrary unbounded concurrency.
- Rewriting unrelated UI workflows.
- Building a distributed scheduler or persistent job database.

## Current State

The current codebase already contains pieces of the desired model:

- `src-tauri/src/runtime/commands.rs` uses `spawn_blocking` for `run_mdship_command`.
- `src-tauri/src/runtime/tooling.rs` emits installation progress for managed tool install.
- `src/infrastructure/runtime/bridge.ts` and frontend hooks already subscribe to install progress events.

However, many desktop operations still present synchronous command surfaces, especially:

- runtime tool install
- workspace creation
- workspace export
- workspace listing and history scans
- workspace file reads
- cache cleanup

These operations can involve blocking disk I/O, network I/O, archive extraction, recursive traversal, or child process waiting.

## Requirements

### Product Requirements

- The app remains interactive during background work.
- Users can continue navigating, opening settings, scrolling, and performing unrelated actions.
- Actions that conflict with currently running jobs are blocked locally with clear feedback.
- Long-running jobs expose visible progress and support user cancellation.

### Technical Requirements

- All blocking operations must execute outside the UI response path.
- Jobs must expose a stable lifecycle:
  - `queued`
  - `running`
  - `cancelling`
  - `completed`
  - `failed`
  - `cancelled`
- Jobs must emit structured progress and structured errors.
- Resource conflicts must be handled centrally rather than ad hoc in individual commands.
- Failed or cancelled jobs must leave the filesystem in a retry-safe state.

## Architecture

### High-Level Model

Introduce a Rust-side `JobManager` responsible for:

- starting jobs
- queueing jobs
- applying concurrency policy
- enforcing resource locks
- propagating progress events
- tracking cancellation
- finalizing completion, failure, or cancellation

The UI must treat heavy operations as asynchronous jobs rather than direct synchronous commands.

### Responsibility Split

#### Frontend

- Start jobs.
- Subscribe to job progress events.
- Render running, cancelling, failed, and completed states.
- Offer cancel actions when supported.
- Keep the rest of the UI interactive.

#### Rust/Tauri

- Own all heavy execution.
- Classify jobs and enforce scheduling policy.
- Convert blocking work into background execution.
- Perform cleanup on failure or cancellation.
- Emit structured events for UI consumption.

## Job Types

At minimum, the system should support these job kinds:

- `download`
- `install`
- `workspace_read`
- `workspace_write`
- `process`

### `download`

Examples:

- downloading managed runtime tool archives
- future remote resource fetching

Policy:

- parallel allowed
- bounded concurrency recommended

### `install`

Examples:

- extracting archives
- validating tool contents
- activating a new tool version
- swapping the `current` installation directory

Policy:

- serialize on the same tool
- keep global concurrency conservative

### `workspace_read`

Examples:

- listing workspace files
- reading workspace history
- reading text or binary files
- computing cache summaries

Policy:

- parallel allowed with concurrency limits

### `workspace_write`

Examples:

- creating workspaces
- exporting files
- exporting directories
- cleaning up workspace cache

Policy:

- serialize on the same workspace or target path

### `process`

Examples:

- running `mdship` commands

Policy:

- serialize on the same workspace by default
- allow broader concurrency later if isolation becomes explicit

## Resource Locking

Each job must declare one or more resource keys. Example keys:

- `tool:mdship`
- `tool:pandoc`
- `workspace:/abs/path/to/workspace`
- `export-target:/abs/path/to/output`
- `process-workspace:/abs/path/to/workspace`

The `JobManager` decides:

- start immediately if no conflicting lock exists
- queue if a conflicting lock is held
- run in parallel if the job type and resource set permit it

This avoids:

- two installs mutating the same tool directory
- two writes targeting the same workspace
- concurrent export collisions
- multiple `mdship` processes writing to the same workspace

## Cancellation Model

Cancellation support is required, but the implementation differs by workload.

### Cooperative Cancellation

For chunked or iterative work:

- downloads
- directory traversal
- chunked copy
- archive extraction loops

The worker checks a cancellation token at safe points and exits quickly when cancellation is requested.

### Process Cancellation

For external command execution:

- keep a handle to the child process
- terminate the child on cancel
- transition job state to `cancelling`, then `cancelled`

### Safe-Point Cancellation

For work that cannot stop instantly inside a library call:

- mark the job as `cancelling`
- stop at the next safe boundary
- surface this clearly in the UI so “cancel” appears responsive

## Failure and Consistency Model

The design favors retry-safe state rather than persistence across restart.

### Managed Tool Install

Install must use staging and activation boundaries:

- download to temporary archive
- extract into staging
- validate staging
- atomically replace `current` only after validation succeeds

On failure or cancellation:

- remove temporary archive when possible
- remove staging directory
- release install lock
- preserve the previously active `current`

### Workspace Operations

Workspace write jobs must avoid partial corruption:

- create parent directories before writing
- prefer temp targets and rename when practical
- avoid concurrent writes to the same workspace
- ensure cleanup leaves a valid retry path

## Frontend API Design

Heavy operations should move to a unified job API.

### Commands

- `start_job(request) -> { jobId }`
- `cancel_job(jobId) -> void`
- `list_jobs() -> JobSnapshot[]`
- `get_job(jobId) -> JobSnapshot | null`

### Event

Use one general event channel:

- `job-progress`

Suggested event payload fields:

- `jobId`
- `kind`
- `resourceKeys`
- `status`
- `phase`
- `message`
- `progress`
- `createdAt`
- `startedAt`
- `finishedAt`
- `result`
- `error`

## Frontend Integration

### `src/infrastructure/runtime/bridge.ts`

Add:

- typed job request and response models
- `startJob`
- `cancelJob`
- `listenJobProgress`
- `listJobs`
- `getJob`

Keep existing command-specific helpers temporarily as compatibility wrappers during migration.

### `src/infrastructure/runtime/runtime.ts`

Refactor heavy operations into job-oriented service helpers so business code depends on job state rather than synchronous invoke completion.

### `src/components/settings/SettingsPanel.tsx`

Managed tool install should become:

- start install job
- subscribe to the job by `jobId`
- render progress
- support cancel
- handle completion or failure cleanly

### `src/components/studio/useStudioWorkflow.ts`

Current booleans such as `isPacking` and `isConverting` should evolve toward job-derived state. This avoids flattening all background work into a few broad booleans and prepares the UI for multiple simultaneous jobs.

## Migration Plan

Migrate in phases to reduce risk.

### Phase 1: Establish Job Infrastructure

- add `JobManager`
- add common job state types
- add unified job event emission
- add cancellation token support
- add resource lock handling

### Phase 2: Migrate Highest-Risk Operations

Migrate these first:

- `install_managed_runtime_tool`
- `create_mdship_workspace`
- `export_workspace_file`
- `export_workspace_directory`

These are most likely to involve long-running blocking work or large writes.

### Phase 3: Migrate Workspace Read and Cleanup Operations

- `list_workspace_files`
- `list_workspace_history`
- `get_workspace_cache_summary`
- `cleanup_workspace_cache`
- `read_workspace_text_file`
- `read_workspace_file_base64`

### Phase 4: Fold Existing Process Execution into the Same Job Model

- migrate `run_mdship_command` to use the same lifecycle, event shape, cancellation rules, and resource locking model

## Validation Strategy

### Responsiveness

While a runtime tool is downloading or installing, verify:

- the window remains draggable
- settings remain navigable
- unrelated lists remain scrollable
- non-conflicting actions still work

### Concurrency

Verify:

- two downloads can run concurrently
- two installs of the same tool cannot activate concurrently
- two writes to the same workspace do not run concurrently
- read jobs can run concurrently within configured limits

### Cancellation

Verify:

- cancelling a download transitions quickly to `cancelled`
- cancelling a running process terminates the child
- cancellation leaves the filesystem in a retry-safe state

### Consistency

Verify:

- failed installs do not corrupt the previous `current` tool version
- staging and lock files are cleaned up
- repeated execution after failure behaves correctly

### Regression

Verify:

- existing runtime settings flows continue to work
- existing progress UI remains accurate after migration to unified job events

## Testing Guidance

Add focused tests where adjacent patterns already exist:

- job state transitions
- lock conflict behavior
- cancellation token behavior
- install cleanup behavior
- workspace serialization rules

Prefer narrow Rust tests around the scheduler and cleanup code before broader UI integration tests.

## Trade-Offs Considered

### Option 1: Patch Each Command with `spawn_blocking`

Pros:

- fast to ship
- minimal initial code movement

Cons:

- progress, cancellation, and scheduling remain fragmented
- easy to miss future blocking paths
- hard to reason about global responsiveness guarantees

### Option 2: Unified Background Job System

Pros:

- fixes the architectural cause
- centralizes cancellation and concurrency policy
- scales to future heavy operations

Cons:

- higher first-pass refactor cost

### Option 3: Frontend Worker Plus Rust Background Execution

Pros:

- useful for future frontend-heavy parsing or transformation tasks

Cons:

- does not directly solve the main current issue by itself
- adds complexity before the Rust-side execution model is cleaned up

## Recommended Decision

Adopt **Option 2: Unified Background Job System**.

Use it as the default rule for every potentially blocking desktop operation. Continue using background execution primitives internally, including `async` tasks and `spawn_blocking`, but hide those details behind the `JobManager` so the frontend sees a single consistent contract.

## Open Design Decisions Resolved in This Spec

- UI should remain broadly interactive while jobs run.
- Cancellation is required.
- Concurrency policy should be classified rather than globally serial or fully parallel.
- Jobs continue while the application process remains alive.
- Jobs do not need restart recovery; correctness after failure and safe retry are sufficient.

## Implementation Boundary

This spec only defines the architecture and migration strategy. It does not implement the job system. The next step, after user review of this spec, is to produce a detailed implementation plan scoped to the current repository structure.
