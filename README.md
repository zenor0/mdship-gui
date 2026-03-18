# MDship GUI Prototype

A lightweight React + Vite frontend prototype, now bootstrapped as a Tauri v2 desktop app.

## Stack

- Frontend: React 19 + TypeScript + Vite+
- Desktop shell: Tauri v2 (Rust)
- Toolchain / package workflow: Vite+ (`vp`)

## Prerequisites

- Node.js 20+
- Vite+ (`vp`) installed globally
- pnpm 10+ (used under the hood by Vite+ in this repo)
- Rust toolchain
- Linux desktop build: install `webkit2gtk-4.1` development packages (for Ubuntu: `libwebkit2gtk-4.1-dev libjavascriptcoregtk-4.1-dev`)

Runtime note:

- The desktop app can now fall back to managed runtime tools for `mdship`, `pandoc`, and `typst`.
- If these binaries are missing, the GUI can prompt to download the latest supported release from GitHub and store it inside an app-managed tool directory.

## Install

```bash
vp install
```

## Run

### Web-only prototype

```bash
vp dev
```

### Desktop app (Tauri)

```bash
vp run tauri:dev
```

## Build

```bash
vp build
vp run tauri:build
vp run tauri:build:win:x64
```

### Makefile shortcuts

```bash
make release                    # host release bundle
make release-cross TARGET=x86_64-pc-windows-msvc
make release-linux-x64
make release-windows-x64
make release-macos-x64
make release-macos-arm64
```

Notes:

- Cross builds default to `--no-bundle` for portability.
- `vp run tauri:build:win:x64` and `make release-windows-x64` automatically switch Linux/WSL builds to `cargo-xwin` and prefer `/usr/bin/pkg-config` over Homebrew's `pkg-config`.
- To produce specific Linux bundles on cross builds, pass `CROSS_BUNDLES`, e.g. `make release-cross TARGET=x86_64-unknown-linux-gnu CROSS_BUNDLES=deb`.
- `make release-windows-x64` now targets `x86_64-pc-windows-msvc` by default.
- MSVC Windows builds generally require a Windows environment with Visual Studio C++ build tools installed.
- If you explicitly build `x86_64-pc-windows-gnu` from Linux/WSL, install MinGW (`gcc-mingw-w64-x86-64` and `binutils-mingw-w64-x86-64`).
- You still need the proper linker/SDK toolchain for each target platform.

## mdship CLI bridge

The desktop runtime now uses a 3-layer integration model:

- Rust command bridge: `src-tauri/src/runtime/commands.rs`
- Low-level Tauri invoke client: `src/infrastructure/runtime/bridge.ts`
- High-level runtime SDK (binary discovery + command orchestration): `src/infrastructure/runtime/runtime.ts`

Supported subcommands in this stage:

- `check`
- `profiles`
- `pack`
- `convert`
- `ship`

Binary discovery sources (in priority order) include:

1. Frontend-configured path (`mdshipPath`) when provided
2. Managed tool install directory selected in Settings
3. `MDSHIP_BIN` environment variable
4. Workspace-relative candidates such as `../mdship/bin/mdship`
5. Executable-relative / ancestor candidates
6. `PATH` entries and final `mdship` fallback

Managed tool install locations currently support:

- Application data directory
- User home directory
- Custom directory selected in Settings

### Structured error contract (CLI <-> GUI)

The desktop bridge now returns a stable error envelope for every command failure:

- `ok=false` on failure (instead of relying on thrown invoke strings)
- `error.source`: `bridge` | `cli`
- `error.code`: stable machine-readable code (for UI classification)
- `error.kind`: optional semantic kind (e.g. `dependencyMissing`, `configInvalid`)
- `error.message`: normalized human-readable message
- `error.suggestions`: optional fix suggestions from CLI
- `error.details`: optional structured payload

Current compatibility behavior:

1. Bridge-level failures (invalid args, unsupported subcommand, spawn failure) are generated in Tauri with structured codes.
2. CLI failures can optionally emit JSON error payloads in stdout/stderr:
   - full JSON object with `code`/`message` (or `{ "error": { ... } }`)
   - a line prefixed with `MDSHIP_ERROR_JSON:`
3. If no structured payload is present, bridge falls back to `CLI_NON_ZERO_EXIT`.

GUI consumes this envelope first, then falls back to legacy string matching for backwards compatibility.
