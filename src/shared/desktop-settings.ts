import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import {
  DesktopSettingFieldSchema,
  getDesktopSettingSchema,
  listDesktopSettingSchemas,
} from './settings-schema';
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

const normalizeEnumSetting = <T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
  aliases?: Record<string, string>,
): T => {
  if (typeof value !== 'string') {
    return fallback;
  }

  const candidate = value.trim();
  if (!candidate) {
    return fallback;
  }

  const resolved = aliases?.[candidate] ?? candidate;
  return options.includes(resolved as T) ? (resolved as T) : fallback;
};

export const normalizeLanguageSetting = (value: unknown): LanguageOption => {
  const schema = getDesktopSettingSchema('language');
  return normalizeEnumSetting(
    value,
    schema.enumValues as readonly LanguageOption[],
    schema.defaultValue as LanguageOption,
    schema.aliases,
  );
};

const normalizeDesktopSettingValue = (
  schema: DesktopSettingFieldSchema,
  value: unknown,
): DesktopSettings[keyof DesktopSettings] => {
  switch (schema.valueType) {
    case 'boolean':
      return normalizeBooleanSetting(value, schema.defaultValue as boolean);
    case 'integer':
      return normalizeIntegerSetting(value, schema.defaultValue as number, {
        min: schema.min,
        max: schema.max,
      });
    case 'enum':
      return normalizeEnumSetting(
        value,
        (schema.enumValues || []) as readonly string[],
        schema.defaultValue as string,
        schema.aliases,
      );
    case 'string':
    default:
      return normalizeStringSetting(value, schema.defaultValue as string);
  }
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
  return Object.fromEntries(
    listDesktopSettingSchemas({ includeHidden: true }).map((schema) => [
      schema.key,
      normalizeDesktopSettingValue(schema, parsed[schema.key]),
    ]),
  ) as DesktopSettings;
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
