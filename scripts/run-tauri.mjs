#!/usr/bin/env node

import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

function findOptionValue(args, optionName) {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];

    if (value === optionName) {
      return args[index + 1];
    }

    if (value.startsWith(`${optionName}=`)) {
      return value.slice(optionName.length + 1);
    }
  }

  return undefined;
}

function readSystemPcPath(pkgConfigPath) {
  const result = spawnSync(pkgConfigPath, ['--variable', 'pc_path', 'pkg-config'], {
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    return '';
  }

  return result.stdout.trim();
}

const cliArgs = process.argv.slice(2);
const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');

if (cliArgs.length === 0) {
  console.error('Usage: node scripts/run-tauri.mjs <tauri args...>');
  process.exit(1);
}

const target = findOptionValue(cliArgs, '--target');
const runner = findOptionValue(cliArgs, '--runner');
const isLinux = process.platform === 'linux';
const isWindowsMsvcTarget = typeof target === 'string' && target.endsWith('-pc-windows-msvc');

const tauriArgs = [...cliArgs];

if (isLinux && cliArgs[0] === 'build' && isWindowsMsvcTarget && !runner) {
  tauriArgs.splice(1, 0, '--runner', 'cargo-xwin');
}

const env = { ...process.env };

if (isLinux && isWindowsMsvcTarget) {
  const systemPkgConfig = '/usr/bin/pkg-config';

  if (existsSync(systemPkgConfig)) {
    if (!env.PKG_CONFIG) {
      env.PKG_CONFIG = systemPkgConfig;
    }

    if (!env.PKG_CONFIG_LIBDIR) {
      const systemPcPath = readSystemPcPath(systemPkgConfig);

      if (systemPcPath) {
        env.PKG_CONFIG_LIBDIR = systemPcPath;
      }
    }
  }
}

const localTauriBin = resolve(
  projectRoot,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tauri.cmd' : 'tauri',
);
const tauriBin = existsSync(localTauriBin)
  ? localTauriBin
  : process.platform === 'win32'
    ? 'tauri.cmd'
    : 'tauri';
const child = spawn(tauriBin, tauriArgs, {
  env,
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error(`Failed to start Tauri CLI: ${error.message}`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
