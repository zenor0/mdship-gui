export enum ProcessStatus {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  MISSING_ASSETS = 'MISSING_ASSETS',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export type ViewState = 'GENERATOR' | 'HISTORY';

export interface FileAsset {
  id: string;
  name: string;
  size: number;
  type: string;
  kind: 'file' | 'folder';
  relativePath?: string;
  sourcePath?: string;
  file?: File;
}

export interface AssetSelectionInput {
  kind: 'file' | 'folder';
  file?: File;
  relativePath?: string;
  sourcePath?: string;
  displayName?: string;
}

export interface MissingAssetError {
  path: string;
  reason: 'not_found' | 'access_denied';
  contextLine?: number;
}

export type ThemeOption = 'light' | 'dark' | 'system';
export type LanguageOption = 'system' | 'en' | 'zh' | 'ja';
export type LogLevelOption = 'debug' | 'info' | 'warn' | 'error' | 'silent';
export type ManagedToolName = 'mdship' | 'pandoc' | 'typst';
export type ManagedToolInstallLocation = 'appData' | 'userHome' | 'custom';

export interface DesktopSettings {
  // General
  theme: ThemeOption;
  language: LanguageOption;
  enableDebugPanel: boolean;
  enableRuntimeCommandLogs: boolean;

  // Storage
  workspacePath: string;
  keepHistory: boolean;
  historyRetentionCount: number;
  storageLimitGB: number;

  // Runtime (External Tools)
  mdshipPath: string;
  latexPath: string;
  typstPath: string;
  mermaidPath: string;
  pandocPath: string;
  toolInstallLocation: ManagedToolInstallLocation;
  toolInstallCustomRoot: string;
  enableGpuAcceleration: boolean;

  // CLI Preferences
  cliConfigPath: string;
  cliLogLevel: LogLevelOption;
  cliDebugMode: boolean;
  cliPackStrict: boolean;
  cliPackParentDepth: number;
  cliPackAllowMissing: boolean;
  cliConvertPipeline: string;
  cliKeepIntermediateTypst: boolean;
  defaultBibliographyPath: string;
  defaultTemplatePath: string;
}

export interface CliResponse {
  success: boolean;
  missingAssets: MissingAssetError[];
  logs: string[];
}

export interface ProjectFile {
  id: string;
  name: string;
  type: 'file' | 'folder';
  extension?: string;
  content?: string;
  children?: ProjectFile[];
  path: string;
  size?: number;
}

export interface ResourceItemOccurrence {
  lineIndex: number;
  matchText: string;
}

export interface ResourceItem {
  path: string;
  isMissing: boolean;
  ignored: boolean;
  lineIndex: number;
  matchText: string;
  occurrences?: ResourceItemOccurrence[];
  replacementAssetId?: string;
}

export type ViewMode = 'edit' | 'preview';
export type ConvertTarget = 'pdf' | 'docx' | 'html' | 'epub' | 'packaged-folder';
