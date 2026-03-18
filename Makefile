SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

VP ?= vp
RUSTUP ?= rustup

# Pass extra flags to Tauri CLI, e.g. TAURI_ARGS="--debug --verbose".
TAURI_ARGS ?=
# Optional bundle list for cross builds, e.g. CROSS_BUNDLES=deb or CROSS_BUNDLES="deb appimage".
# Empty by default and uses --no-bundle.
CROSS_BUNDLES ?=
WINDOWS_TARGET ?= x86_64-pc-windows-msvc

.PHONY: help install dev lint web-build release release-cross prepare-target check-target-toolchain \
	release-linux-x64 release-windows-x64 release-macos-x64 release-macos-arm64 \
	release-all

help:
	@echo "MDship GUI build helpers"
	@echo
	@echo "Setup & dev:"
	@echo "  make install                Install JS dependencies"
	@echo "  make dev                    Run Tauri dev mode"
	@echo "  make lint                   Type-check frontend"
	@echo "  make web-build              Build web assets only"
	@echo
	@echo "Release:"
	@echo "  make release                Build release for the current host (bundles enabled)"
	@echo "  make release-cross TARGET=<rust-target>"
	@echo "                              Cross build release for a target triple"
	@echo "                              (default: --no-bundle)"
	@echo "  make release-linux-x64      Cross build for x86_64-unknown-linux-gnu"
	@echo "  make release-windows-x64    Cross build for $(WINDOWS_TARGET)"
	@echo "  make release-macos-x64      Cross build for x86_64-apple-darwin"
	@echo "  make release-macos-arm64    Cross build for aarch64-apple-darwin"
	@echo "  make release-all            Build all presets above"
	@echo
	@echo "Overrides:"
	@echo "  TAURI_ARGS='...'            Extra args forwarded to 'tauri build'"
	@echo "  CROSS_BUNDLES='deb ...'     Optional bundles for cross builds (default: no bundle)"
	@echo
	@echo "Windows MSVC note:"
	@echo "  Linux/WSL cross builds automatically use cargo-xwin and system pkg-config."

install:
	$(VP) install

dev:
	$(VP) run tauri:dev

lint:
	$(VP) check

web-build:
	$(VP) build

release:
	$(VP) run tauri:build -- $(TAURI_ARGS)

prepare-target:
	@if [ -z "$(TARGET)" ]; then \
		echo "TARGET is required. Example: make release-cross TARGET=x86_64-pc-windows-msvc"; \
		exit 1; \
	fi
	$(RUSTUP) target add $(TARGET)

check-target-toolchain:
	@case "$(TARGET)" in \
		x86_64-pc-windows-gnu) \
			if ! command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1 || ! command -v x86_64-w64-mingw32-dlltool >/dev/null 2>&1; then \
				echo "Missing MinGW toolchain for $(TARGET)."; \
				echo "Install on Ubuntu/WSL:"; \
				echo "  sudo apt update && sudo apt install -y gcc-mingw-w64-x86-64 binutils-mingw-w64-x86-64"; \
				exit 1; \
			fi ;; \
		*) ;; \
	esac

release-cross: prepare-target check-target-toolchain
	@if [ -n "$(CROSS_BUNDLES)" ]; then \
		$(VP) run tauri:build -- --target $(TARGET) --bundles $(CROSS_BUNDLES) $(TAURI_ARGS); \
	else \
		$(VP) run tauri:build -- --target $(TARGET) --no-bundle $(TAURI_ARGS); \
	fi

release-linux-x64:
	$(MAKE) release-cross TARGET=x86_64-unknown-linux-gnu

release-windows-x64:
	$(MAKE) release-cross TARGET=$(WINDOWS_TARGET)

release-macos-x64:
	$(MAKE) release-cross TARGET=x86_64-apple-darwin

release-macos-arm64:
	$(MAKE) release-cross TARGET=aarch64-apple-darwin

release-all: release-linux-x64 release-windows-x64 release-macos-x64 release-macos-arm64
