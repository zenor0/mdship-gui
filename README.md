# MDship GUI Prototype

A lightweight React + Vite frontend prototype, now bootstrapped as a Tauri v2 desktop app.

## Stack

- Frontend: React 19 + TypeScript + Vite
- Desktop shell: Tauri v2 (Rust)
- Package manager: pnpm

## Prerequisites

- Node.js 20+
- pnpm 10+
- Rust toolchain
- `mdship` CLI (optional for now, required for real conversion)
- Linux desktop build: install `webkit2gtk-4.1` development packages (for Ubuntu: `libwebkit2gtk-4.1-dev libjavascriptcoregtk-4.1-dev`)

## Install

```bash
pnpm install
```

## Run

### Web-only prototype

```bash
pnpm dev
```

### Desktop app (Tauri)

```bash
pnpm tauri:dev
```

## Build

```bash
pnpm build
pnpm tauri:build
```

## mdship CLI bridge (initial)

Initial Tauri commands are wired to run `mdship` from Rust:

- Rust commands: `src-tauri/src/mdship.rs`
- Frontend helper: `services/mdshipTauri.ts`

Supported subcommands in this stage:

- `check`
- `profiles`
- `pack`
- `convert`
- `ship`

By default, the bridge resolves `mdship` in this order:

1. Path passed from frontend (`mdshipPath`)
2. `../mdship/bin/mdship` (dev sibling repo convention)
3. `mdship` from `PATH`
