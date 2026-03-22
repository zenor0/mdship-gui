import {
  DesktopSettings,
  LanguageOption,
  LogLevelOption,
  ManagedToolInstallLocation,
  ThemeOption,
} from './types';

export type SettingsTab = 'general' | 'storage' | 'runtime' | 'cli' | 'about';
export type DesktopSettingsTab = Exclude<SettingsTab, 'about'>;
export type SettingsSectionId =
  | 'general.appearance'
  | 'general.developer'
  | 'general.danger'
  | 'storage.workspace'
  | 'storage.history'
  | 'storage.limit'
  | 'runtime.environment'
  | 'runtime.managedTools'
  | 'cli.global'
  | 'cli.pack'
  | 'cli.convert'
  | 'cli.defaults'
  | 'about.info';

type SettingsValueType = 'string' | 'boolean' | 'integer' | 'enum';

export interface SettingsTabSchema {
  id: SettingsTab;
  labelKey: string;
  searchable: boolean;
}

export interface SettingsSectionSchema {
  id: SettingsSectionId;
  tab: SettingsTab;
  titleKey?: string;
  descriptionKey?: string;
  tone?: 'default' | 'danger';
}

export interface DesktopSettingFieldSchema<
  K extends keyof DesktopSettings = keyof DesktopSettings,
> {
  key: K;
  tab: DesktopSettingsTab;
  section: SettingsSectionId;
  labelKey: string;
  descriptionKey?: string;
  valueType: SettingsValueType;
  control: 'radio' | 'select' | 'switch' | 'path' | 'text' | 'number' | 'slider';
  defaultValue: DesktopSettings[K];
  min?: number;
  max?: number;
  enumValues?: readonly string[];
  aliases?: Record<string, string>;
  visible?: boolean;
  searchable?: boolean;
  searchTerms?: readonly string[];
}

export interface DesktopSettingsSearchEntry {
  key: keyof DesktopSettings;
  anchorId: string;
  tab: DesktopSettingsTab;
  tabLabelKey: string;
  section: SettingsSectionId;
  sectionTitleKey?: string;
  labelKey: string;
  descriptionKey?: string;
  searchTerms: readonly string[];
}

export const SETTINGS_TAB_SCHEMA = [
  { id: 'general', labelKey: 'settings.tabs.general', searchable: true },
  { id: 'storage', labelKey: 'settings.tabs.storage', searchable: true },
  { id: 'runtime', labelKey: 'settings.tabs.runtime', searchable: true },
  { id: 'cli', labelKey: 'settings.tabs.cli', searchable: true },
  { id: 'about', labelKey: 'settings.tabs.about', searchable: false },
] as const satisfies readonly SettingsTabSchema[];

export const SETTINGS_SECTION_SCHEMA = [
  {
    id: 'general.appearance',
    tab: 'general',
    titleKey: 'settings.general.appearance',
  },
  {
    id: 'general.developer',
    tab: 'general',
    titleKey: 'settings.general.developerOptions',
    descriptionKey: 'settings.general.developerDescription',
  },
  {
    id: 'general.danger',
    tab: 'general',
    titleKey: 'settings.general.dangerZone',
    descriptionKey: 'settings.general.dangerZoneDescription',
    tone: 'danger',
  },
  {
    id: 'storage.workspace',
    tab: 'storage',
    titleKey: 'settings.storage.workspaceTitle',
    descriptionKey: 'settings.storage.workspaceDescription',
  },
  {
    id: 'storage.history',
    tab: 'storage',
    titleKey: 'settings.storage.historyRetention',
  },
  {
    id: 'storage.limit',
    tab: 'storage',
    titleKey: 'settings.storage.storageLimit',
    descriptionKey: 'settings.storage.storageLimitDescription',
  },
  {
    id: 'runtime.environment',
    tab: 'runtime',
    titleKey: 'settings.runtime.environment',
  },
  {
    id: 'runtime.managedTools',
    tab: 'runtime',
    titleKey: 'settings.runtime.managedToolsTitle',
    descriptionKey: 'settings.runtime.managedToolsDescription',
  },
  {
    id: 'cli.global',
    tab: 'cli',
    titleKey: 'settings.cli.globalOptionsTitle',
  },
  {
    id: 'cli.pack',
    tab: 'cli',
    titleKey: 'settings.cli.packOptionsTitle',
  },
  {
    id: 'cli.convert',
    tab: 'cli',
    titleKey: 'settings.cli.convertOptionsTitle',
  },
  {
    id: 'cli.defaults',
    tab: 'cli',
    titleKey: 'settings.cli.title',
  },
  {
    id: 'about.info',
    tab: 'about',
    titleKey: 'settings.about.product',
    descriptionKey: 'settings.about.version',
  },
] as const satisfies readonly SettingsSectionSchema[];

const THEME_VALUES = ['light', 'dark', 'system'] as const satisfies readonly ThemeOption[];
const LANGUAGE_VALUES = ['system', 'en', 'zh', 'ja'] as const satisfies readonly LanguageOption[];
const LOG_LEVEL_VALUES = [
  'debug',
  'info',
  'warn',
  'error',
  'silent',
] as const satisfies readonly LogLevelOption[];
const TOOL_INSTALL_LOCATION_VALUES = [
  'appData',
  'userHome',
  'custom',
] as const satisfies readonly ManagedToolInstallLocation[];

export const DESKTOP_SETTINGS_FIELD_SCHEMA = {
  theme: {
    key: 'theme',
    tab: 'general',
    section: 'general.appearance',
    labelKey: 'settings.general.theme',
    descriptionKey: 'settings.general.themeDescription',
    valueType: 'enum',
    control: 'radio',
    defaultValue: 'system',
    enumValues: THEME_VALUES,
    searchTerms: ['appearance', 'theme', 'light', 'dark', 'system'],
  },
  language: {
    key: 'language',
    tab: 'general',
    section: 'general.appearance',
    labelKey: 'settings.general.language',
    descriptionKey: 'settings.general.languageDescription',
    valueType: 'enum',
    control: 'select',
    defaultValue: 'system',
    enumValues: LANGUAGE_VALUES,
    aliases: {
      jp: 'ja',
    },
    searchTerms: ['language', 'locale', 'i18n', 'english', 'chinese', 'japanese'],
  },
  enableDebugPanel: {
    key: 'enableDebugPanel',
    tab: 'general',
    section: 'general.developer',
    labelKey: 'settings.general.debugPanel',
    descriptionKey: 'settings.general.debugPanelDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: false,
    searchTerms: ['debug', 'panel', 'developer'],
  },
  enableRuntimeCommandLogs: {
    key: 'enableRuntimeCommandLogs',
    tab: 'general',
    section: 'general.developer',
    labelKey: 'settings.general.runtimeCommandLogs',
    descriptionKey: 'settings.general.runtimeCommandLogsDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: false,
    searchTerms: ['runtime', 'command', 'logs', 'debug', 'mdship'],
  },
  workspacePath: {
    key: 'workspacePath',
    tab: 'storage',
    section: 'storage.workspace',
    labelKey: 'settings.storage.workspaceTitle',
    descriptionKey: 'settings.storage.workspaceDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '~/Documents/MDShip/Workspace',
    searchTerms: ['workspace', 'directory', 'path', 'artifacts'],
  },
  keepHistory: {
    key: 'keepHistory',
    tab: 'storage',
    section: 'storage.history',
    labelKey: 'settings.storage.historyRetention',
    descriptionKey: 'settings.storage.historyRetentionDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: true,
    searchTerms: ['history', 'retention', 'cache', 'builds'],
  },
  historyRetentionCount: {
    key: 'historyRetentionCount',
    tab: 'storage',
    section: 'storage.history',
    labelKey: 'settings.storage.historyRetentionCount',
    descriptionKey: 'settings.storage.historyRetentionCountDescription',
    valueType: 'integer',
    control: 'select',
    defaultValue: 10,
    min: 1,
    max: 50,
    searchTerms: ['history', 'retention', 'last 5', 'last 10', 'last 20', 'last 50'],
  },
  storageLimitGB: {
    key: 'storageLimitGB',
    tab: 'storage',
    section: 'storage.limit',
    labelKey: 'settings.storage.storageLimit',
    descriptionKey: 'settings.storage.storageLimitDescription',
    valueType: 'integer',
    control: 'slider',
    defaultValue: 5,
    min: 1,
    max: 20,
    searchTerms: ['storage', 'cache', 'limit', 'disk', 'gb'],
  },
  mdshipPath: {
    key: 'mdshipPath',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.mdship',
    descriptionKey: 'settings.runtime.mdshipDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['mdship', 'runtime', 'binary', 'path'],
  },
  latexPath: {
    key: 'latexPath',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.latex',
    descriptionKey: 'settings.runtime.latexDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['latex', 'texlive', 'miktex', 'path'],
  },
  typstPath: {
    key: 'typstPath',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.typst',
    descriptionKey: 'settings.runtime.typstDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['typst', 'binary', 'path'],
  },
  mermaidPath: {
    key: 'mermaidPath',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.mermaid',
    descriptionKey: 'settings.runtime.mermaidDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['mermaid', 'mmdc', 'cli', 'path'],
  },
  pandocPath: {
    key: 'pandocPath',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.pandoc',
    descriptionKey: 'settings.runtime.pandocDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['pandoc', 'binary', 'path'],
  },
  toolInstallLocation: {
    key: 'toolInstallLocation',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.installLocation',
    descriptionKey: 'settings.runtime.installLocationHint',
    valueType: 'enum',
    control: 'select',
    defaultValue: 'appData',
    enumValues: TOOL_INSTALL_LOCATION_VALUES,
    searchTerms: ['managed tools', 'install location', 'app data', 'user home', 'custom'],
  },
  toolInstallCustomRoot: {
    key: 'toolInstallCustomRoot',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.customInstallRoot',
    descriptionKey: 'settings.runtime.customInstallRootDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['managed tools', 'custom root', 'install path'],
  },
  enableGpuAcceleration: {
    key: 'enableGpuAcceleration',
    tab: 'runtime',
    section: 'runtime.environment',
    labelKey: 'settings.runtime.gpuAcceleration',
    descriptionKey: 'settings.runtime.gpuAccelerationDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: true,
    visible: false,
    searchable: false,
    searchTerms: ['gpu', 'hardware acceleration'],
  },
  cliConfigPath: {
    key: 'cliConfigPath',
    tab: 'cli',
    section: 'cli.global',
    labelKey: 'settings.cli.configPath',
    descriptionKey: 'settings.cli.configPathHint',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['cli', 'config', 'yaml', '--config'],
  },
  cliLogLevel: {
    key: 'cliLogLevel',
    tab: 'cli',
    section: 'cli.global',
    labelKey: 'settings.cli.logLevel',
    descriptionKey: 'settings.cli.logLevelDescription',
    valueType: 'enum',
    control: 'select',
    defaultValue: 'info',
    enumValues: LOG_LEVEL_VALUES,
    searchTerms: ['cli', 'log level', 'debug', 'info', 'warn', 'error', 'silent'],
  },
  cliDebugMode: {
    key: 'cliDebugMode',
    tab: 'cli',
    section: 'cli.global',
    labelKey: 'settings.cli.debugMode',
    descriptionKey: 'settings.cli.debugModeHint',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: false,
    searchTerms: ['cli', 'debug', '--debug'],
  },
  cliPackStrict: {
    key: 'cliPackStrict',
    tab: 'cli',
    section: 'cli.pack',
    labelKey: 'settings.cli.packStrict',
    descriptionKey: 'settings.cli.packStrictDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: true,
    searchTerms: ['pack', 'strict'],
  },
  cliPackParentDepth: {
    key: 'cliPackParentDepth',
    tab: 'cli',
    section: 'cli.pack',
    labelKey: 'settings.cli.packParentDepth',
    descriptionKey: 'settings.cli.packParentDepthDescription',
    valueType: 'integer',
    control: 'number',
    defaultValue: 2,
    min: 0,
    max: 10,
    searchTerms: ['pack', 'parent depth', 'resource search'],
  },
  cliPackAllowMissing: {
    key: 'cliPackAllowMissing',
    tab: 'cli',
    section: 'cli.pack',
    labelKey: 'settings.cli.packAllowMissing',
    descriptionKey: 'settings.cli.packAllowMissingDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: true,
    searchTerms: ['pack', 'allow missing', 'resources'],
  },
  cliConvertPipeline: {
    key: 'cliConvertPipeline',
    tab: 'cli',
    section: 'cli.convert',
    labelKey: 'settings.cli.convertPipeline',
    descriptionKey: 'settings.cli.convertPipelineHint',
    valueType: 'string',
    control: 'text',
    defaultValue: '',
    searchTerms: ['convert', 'pipeline', '--pipeline'],
  },
  cliKeepIntermediateTypst: {
    key: 'cliKeepIntermediateTypst',
    tab: 'cli',
    section: 'cli.convert',
    labelKey: 'settings.cli.keepTypstIntermediate',
    descriptionKey: 'settings.cli.keepTypstIntermediateDescription',
    valueType: 'boolean',
    control: 'switch',
    defaultValue: true,
    searchTerms: ['convert', 'typst', 'intermediate'],
  },
  defaultBibliographyPath: {
    key: 'defaultBibliographyPath',
    tab: 'cli',
    section: 'cli.defaults',
    labelKey: 'settings.cli.defaultBibliography',
    descriptionKey: 'settings.cli.defaultBibliographyDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['bibliography', 'references', 'bib'],
  },
  defaultTemplatePath: {
    key: 'defaultTemplatePath',
    tab: 'cli',
    section: 'cli.defaults',
    labelKey: 'settings.cli.defaultTemplate',
    descriptionKey: 'settings.cli.defaultTemplateDescription',
    valueType: 'string',
    control: 'path',
    defaultValue: '',
    searchTerms: ['template', 'default template'],
  },
} as const satisfies { [K in keyof DesktopSettings]: DesktopSettingFieldSchema<K> };

export const getSettingsTabSchema = (tab: SettingsTab): SettingsTabSchema =>
  SETTINGS_TAB_SCHEMA.find((item) => item.id === tab) || SETTINGS_TAB_SCHEMA[0];

export const getSettingsSectionSchema = (sectionId: SettingsSectionId): SettingsSectionSchema =>
  SETTINGS_SECTION_SCHEMA.find((item) => item.id === sectionId) || SETTINGS_SECTION_SCHEMA[0];

export const getDesktopSettingSchema = <K extends keyof DesktopSettings>(
  key: K,
): DesktopSettingFieldSchema<K> => DESKTOP_SETTINGS_FIELD_SCHEMA[key];

export const getDesktopSettingAnchorId = (key: keyof DesktopSettings): string =>
  `settings-field-${key}`;

export const listDesktopSettingSchemas = (
  options: {
    includeHidden?: boolean;
  } = {},
): DesktopSettingFieldSchema[] =>
  (Object.values(DESKTOP_SETTINGS_FIELD_SCHEMA) as DesktopSettingFieldSchema[]).filter(
    (item) => options.includeHidden || item.visible !== false,
  );

export const createDefaultDesktopSettings = (): DesktopSettings => ({
  theme: DESKTOP_SETTINGS_FIELD_SCHEMA.theme.defaultValue,
  language: DESKTOP_SETTINGS_FIELD_SCHEMA.language.defaultValue,
  enableDebugPanel: DESKTOP_SETTINGS_FIELD_SCHEMA.enableDebugPanel.defaultValue,
  enableRuntimeCommandLogs: DESKTOP_SETTINGS_FIELD_SCHEMA.enableRuntimeCommandLogs.defaultValue,
  workspacePath: DESKTOP_SETTINGS_FIELD_SCHEMA.workspacePath.defaultValue,
  keepHistory: DESKTOP_SETTINGS_FIELD_SCHEMA.keepHistory.defaultValue,
  historyRetentionCount: DESKTOP_SETTINGS_FIELD_SCHEMA.historyRetentionCount.defaultValue,
  storageLimitGB: DESKTOP_SETTINGS_FIELD_SCHEMA.storageLimitGB.defaultValue,
  mdshipPath: DESKTOP_SETTINGS_FIELD_SCHEMA.mdshipPath.defaultValue,
  latexPath: DESKTOP_SETTINGS_FIELD_SCHEMA.latexPath.defaultValue,
  typstPath: DESKTOP_SETTINGS_FIELD_SCHEMA.typstPath.defaultValue,
  mermaidPath: DESKTOP_SETTINGS_FIELD_SCHEMA.mermaidPath.defaultValue,
  pandocPath: DESKTOP_SETTINGS_FIELD_SCHEMA.pandocPath.defaultValue,
  toolInstallLocation: DESKTOP_SETTINGS_FIELD_SCHEMA.toolInstallLocation.defaultValue,
  toolInstallCustomRoot: DESKTOP_SETTINGS_FIELD_SCHEMA.toolInstallCustomRoot.defaultValue,
  enableGpuAcceleration: DESKTOP_SETTINGS_FIELD_SCHEMA.enableGpuAcceleration.defaultValue,
  cliConfigPath: DESKTOP_SETTINGS_FIELD_SCHEMA.cliConfigPath.defaultValue,
  cliLogLevel: DESKTOP_SETTINGS_FIELD_SCHEMA.cliLogLevel.defaultValue,
  cliDebugMode: DESKTOP_SETTINGS_FIELD_SCHEMA.cliDebugMode.defaultValue,
  cliPackStrict: DESKTOP_SETTINGS_FIELD_SCHEMA.cliPackStrict.defaultValue,
  cliPackParentDepth: DESKTOP_SETTINGS_FIELD_SCHEMA.cliPackParentDepth.defaultValue,
  cliPackAllowMissing: DESKTOP_SETTINGS_FIELD_SCHEMA.cliPackAllowMissing.defaultValue,
  cliConvertPipeline: DESKTOP_SETTINGS_FIELD_SCHEMA.cliConvertPipeline.defaultValue,
  cliKeepIntermediateTypst: DESKTOP_SETTINGS_FIELD_SCHEMA.cliKeepIntermediateTypst.defaultValue,
  defaultBibliographyPath: DESKTOP_SETTINGS_FIELD_SCHEMA.defaultBibliographyPath.defaultValue,
  defaultTemplatePath: DESKTOP_SETTINGS_FIELD_SCHEMA.defaultTemplatePath.defaultValue,
});

export const createDesktopSettingsSearchIndex = (): DesktopSettingsSearchEntry[] =>
  listDesktopSettingSchemas()
    .filter((item) => item.searchable !== false)
    .map((item) => {
      const tab = getSettingsTabSchema(item.tab);
      const section = getSettingsSectionSchema(item.section);

      return {
        key: item.key,
        anchorId: getDesktopSettingAnchorId(item.key),
        tab: item.tab,
        tabLabelKey: tab.labelKey,
        section: item.section,
        sectionTitleKey: section.titleKey,
        labelKey: item.labelKey,
        descriptionKey: item.descriptionKey,
        searchTerms: item.searchTerms || [],
      };
    });
