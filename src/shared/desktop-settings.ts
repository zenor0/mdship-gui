import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import {
  DesktopSettings,
  LanguageOption,
  LogLevelOption,
  ManagedToolInstallLocation,
  ThemeOption,
} from './types';

export const DESKTOP_SETTINGS_STORAGE_KEY = 'mdship.desktop-settings';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeStringSetting = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') {
    return fallback;
  }

  return value.trim();
};

const normalizeBooleanSetting = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false') {
      return false;
    }
  }

  return fallback;
};

const normalizeIntegerSetting = (
  value: unknown,
  fallback: number,
  options: {
    min?: number;
    max?: number;
  } = {},
): number => {
  const candidate =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(candidate)) {
    return fallback;
  }

  const min = typeof options.min === 'number' ? options.min : Number.NEGATIVE_INFINITY;
  const max = typeof options.max === 'number' ? options.max : Number.POSITIVE_INFINITY;
  return Math.max(min, Math.min(max, Math.round(candidate)));
};

const normalizeThemeSetting = (value: unknown): ThemeOption => {
  if (value === 'light' || value === 'dark' || value === 'system') {
    return value;
  }

  return DEFAULT_DESKTOP_SETTINGS.theme;
};

export const normalizeLanguageSetting = (value: unknown): LanguageOption => {
  if (typeof value !== 'string') {
    return DEFAULT_DESKTOP_SETTINGS.language;
  }

  if (value === 'system' || value === 'en' || value === 'zh' || value === 'ja') {
    return value;
  }

  if (value === 'jp') {
    return 'ja';
  }

  return DEFAULT_DESKTOP_SETTINGS.language;
};

const normalizeLogLevelSetting = (value: unknown): LogLevelOption => {
  if (
    value === 'debug' ||
    value === 'info' ||
    value === 'warn' ||
    value === 'error' ||
    value === 'silent'
  ) {
    return value;
  }

  return DEFAULT_DESKTOP_SETTINGS.cliLogLevel;
};

const normalizeToolInstallLocation = (value: unknown): ManagedToolInstallLocation => {
  if (value === 'appData' || value === 'userHome' || value === 'custom') {
    return value;
  }

  return DEFAULT_DESKTOP_SETTINGS.toolInstallLocation;
};

export interface ManagedToolRuntimeConfig {
  installLocation: ManagedToolInstallLocation;
  customRoot?: string;
}

export interface GlobalCliConfig {
  configPath: string;
  logLevel: LogLevelOption;
  debugMode: boolean;
}

export interface PackCliConfig {
  packStrict: boolean;
  packParentDepth: number;
  packAllowMissing: boolean;
  pandocPath: string;
  mermaidPath: string;
}

export interface ConvertCliConfig {
  keepIntermediateTypst: boolean;
  convertPipeline: string;
  pandocPath: string;
  typstPath: string;
  mermaidPath: string;
  defaultTemplatePath: string;
}

export interface DesktopConfig {
  settings: DesktopSettings;
  general: {
    theme: ThemeOption;
    language: LanguageOption;
    enableDebugPanel: boolean;
    enableRuntimeCommandLogs: boolean;
  };
  storage: {
    workspacePathInput: string;
    workspacePath: string;
    keepHistory: boolean;
    historyRetentionCount: number;
    storageLimitGB: number;
    workspaceCacheLimitBytes: number;
  };
  runtime: {
    mdshipPath: string;
    latexPath: string;
    typstPath: string;
    mermaidPath: string;
    pandocPath: string;
    toolInstallLocation: ManagedToolInstallLocation;
    toolInstallCustomRoot: string;
    managedToolConfig: ManagedToolRuntimeConfig;
    enableRuntimeCommandLogs: boolean;
    enableGpuAcceleration: boolean;
  };
  cli: {
    configPath: string;
    logLevel: LogLevelOption;
    debugMode: boolean;
    packStrict: boolean;
    packParentDepth: number;
    packAllowMissing: boolean;
    convertPipeline: string;
    keepIntermediateTypst: boolean;
    defaultBibliographyPath: string;
    defaultTemplatePath: string;
  };
}

export const normalizeDesktopSettings = (value: unknown): DesktopSettings => {
  const parsed = isRecord(value) ? value : {};

  const workspacePathInput = normalizeStringSetting(
    parsed.workspacePath,
    DEFAULT_DESKTOP_SETTINGS.workspacePath,
  );
  const toolInstallCustomRoot = normalizeStringSetting(
    parsed.toolInstallCustomRoot,
    DEFAULT_DESKTOP_SETTINGS.toolInstallCustomRoot,
  );

  return {
    theme: normalizeThemeSetting(parsed.theme),
    language: normalizeLanguageSetting(parsed.language),
    enableDebugPanel: normalizeBooleanSetting(
      parsed.enableDebugPanel,
      DEFAULT_DESKTOP_SETTINGS.enableDebugPanel,
    ),
    enableRuntimeCommandLogs: normalizeBooleanSetting(
      parsed.enableRuntimeCommandLogs,
      DEFAULT_DESKTOP_SETTINGS.enableRuntimeCommandLogs,
    ),
    workspacePath: workspacePathInput,
    keepHistory: normalizeBooleanSetting(parsed.keepHistory, DEFAULT_DESKTOP_SETTINGS.keepHistory),
    historyRetentionCount: normalizeIntegerSetting(
      parsed.historyRetentionCount,
      DEFAULT_DESKTOP_SETTINGS.historyRetentionCount,
      { min: 1, max: 50 },
    ),
    storageLimitGB: normalizeIntegerSetting(
      parsed.storageLimitGB,
      DEFAULT_DESKTOP_SETTINGS.storageLimitGB,
      { min: 1, max: 20 },
    ),
    mdshipPath: normalizeStringSetting(parsed.mdshipPath, DEFAULT_DESKTOP_SETTINGS.mdshipPath),
    latexPath: normalizeStringSetting(parsed.latexPath, DEFAULT_DESKTOP_SETTINGS.latexPath),
    typstPath: normalizeStringSetting(parsed.typstPath, DEFAULT_DESKTOP_SETTINGS.typstPath),
    mermaidPath: normalizeStringSetting(parsed.mermaidPath, DEFAULT_DESKTOP_SETTINGS.mermaidPath),
    pandocPath: normalizeStringSetting(parsed.pandocPath, DEFAULT_DESKTOP_SETTINGS.pandocPath),
    toolInstallLocation: normalizeToolInstallLocation(parsed.toolInstallLocation),
    toolInstallCustomRoot,
    enableGpuAcceleration: normalizeBooleanSetting(
      parsed.enableGpuAcceleration,
      DEFAULT_DESKTOP_SETTINGS.enableGpuAcceleration,
    ),
    cliConfigPath: normalizeStringSetting(
      parsed.cliConfigPath,
      DEFAULT_DESKTOP_SETTINGS.cliConfigPath,
    ),
    cliLogLevel: normalizeLogLevelSetting(parsed.cliLogLevel),
    cliDebugMode: normalizeBooleanSetting(
      parsed.cliDebugMode,
      DEFAULT_DESKTOP_SETTINGS.cliDebugMode,
    ),
    cliPackStrict: normalizeBooleanSetting(
      parsed.cliPackStrict,
      DEFAULT_DESKTOP_SETTINGS.cliPackStrict,
    ),
    cliPackParentDepth: normalizeIntegerSetting(
      parsed.cliPackParentDepth,
      DEFAULT_DESKTOP_SETTINGS.cliPackParentDepth,
      { min: 0, max: 10 },
    ),
    cliPackAllowMissing: normalizeBooleanSetting(
      parsed.cliPackAllowMissing,
      DEFAULT_DESKTOP_SETTINGS.cliPackAllowMissing,
    ),
    cliConvertPipeline: normalizeStringSetting(
      parsed.cliConvertPipeline,
      DEFAULT_DESKTOP_SETTINGS.cliConvertPipeline,
    ),
    cliKeepIntermediateTypst: normalizeBooleanSetting(
      parsed.cliKeepIntermediateTypst,
      DEFAULT_DESKTOP_SETTINGS.cliKeepIntermediateTypst,
    ),
    defaultBibliographyPath: normalizeStringSetting(
      parsed.defaultBibliographyPath,
      DEFAULT_DESKTOP_SETTINGS.defaultBibliographyPath,
    ),
    defaultTemplatePath: normalizeStringSetting(
      parsed.defaultTemplatePath,
      DEFAULT_DESKTOP_SETTINGS.defaultTemplatePath,
    ),
  };
};

export const createDesktopConfig = (value: unknown): DesktopConfig => {
  const settings = normalizeDesktopSettings(value);
  const workspacePathInput = settings.workspacePath.trim();
  const workspacePath = workspacePathInput || DEFAULT_DESKTOP_SETTINGS.workspacePath;
  const managedToolConfig: ManagedToolRuntimeConfig = {
    installLocation: settings.toolInstallLocation,
    ...(settings.toolInstallCustomRoot ? { customRoot: settings.toolInstallCustomRoot } : {}),
  };

  return {
    settings,
    general: {
      theme: settings.theme,
      language: settings.language,
      enableDebugPanel: settings.enableDebugPanel,
      enableRuntimeCommandLogs: settings.enableRuntimeCommandLogs,
    },
    storage: {
      workspacePathInput,
      workspacePath,
      keepHistory: settings.keepHistory,
      historyRetentionCount: settings.historyRetentionCount,
      storageLimitGB: settings.storageLimitGB,
      workspaceCacheLimitBytes: settings.storageLimitGB * 1024 ** 3,
    },
    runtime: {
      mdshipPath: settings.mdshipPath,
      latexPath: settings.latexPath,
      typstPath: settings.typstPath,
      mermaidPath: settings.mermaidPath,
      pandocPath: settings.pandocPath,
      toolInstallLocation: settings.toolInstallLocation,
      toolInstallCustomRoot: settings.toolInstallCustomRoot,
      managedToolConfig,
      enableRuntimeCommandLogs: settings.enableRuntimeCommandLogs,
      enableGpuAcceleration: settings.enableGpuAcceleration,
    },
    cli: {
      configPath: settings.cliConfigPath,
      logLevel: settings.cliLogLevel,
      debugMode: settings.cliDebugMode,
      packStrict: settings.cliPackStrict,
      packParentDepth: settings.cliPackParentDepth,
      packAllowMissing: settings.cliPackAllowMissing,
      convertPipeline: settings.cliConvertPipeline,
      keepIntermediateTypst: settings.cliKeepIntermediateTypst,
      defaultBibliographyPath: settings.defaultBibliographyPath,
      defaultTemplatePath: settings.defaultTemplatePath,
    },
  };
};

export const getManagedToolRuntimeConfig = (value: unknown): ManagedToolRuntimeConfig =>
  createDesktopConfig(value).runtime.managedToolConfig;

export const getRuntimeConfig = (value: unknown): DesktopConfig['runtime'] =>
  createDesktopConfig(value).runtime;

export const getGlobalCliConfig = (value: unknown): GlobalCliConfig => {
  const { cli } = createDesktopConfig(value);
  return {
    configPath: cli.configPath,
    logLevel: cli.logLevel,
    debugMode: cli.debugMode,
  };
};

export const getPackCliConfig = (value: unknown): PackCliConfig => {
  const { cli, runtime } = createDesktopConfig(value);
  return {
    packStrict: cli.packStrict,
    packParentDepth: cli.packParentDepth,
    packAllowMissing: cli.packAllowMissing,
    pandocPath: runtime.pandocPath,
    mermaidPath: runtime.mermaidPath,
  };
};

export const getConvertCliConfig = (value: unknown): ConvertCliConfig => {
  const { cli, runtime } = createDesktopConfig(value);
  return {
    keepIntermediateTypst: cli.keepIntermediateTypst,
    convertPipeline: cli.convertPipeline,
    pandocPath: runtime.pandocPath,
    typstPath: runtime.typstPath,
    mermaidPath: runtime.mermaidPath,
    defaultTemplatePath: cli.defaultTemplatePath,
  };
};

export const resolveWorkspacePath = (value: unknown): string =>
  createDesktopConfig(value).storage.workspacePath;

export const resolveWorkspaceCacheLimitBytes = (value: unknown): number =>
  createDesktopConfig(value).storage.workspaceCacheLimitBytes;

export const resolveRuntimeMdshipPath = (
  value: unknown,
  runtimeMdshipPath?: string | null,
): string => {
  const runtimePath = normalizeStringSetting(runtimeMdshipPath, '');
  return runtimePath || createDesktopConfig(value).runtime.mdshipPath;
};

export const parseDesktopSettingsJson = (raw: string | null): DesktopSettings | null => {
  if (!raw) {
    return null;
  }

  try {
    return normalizeDesktopSettings(JSON.parse(raw));
  } catch {
    return null;
  }
};
