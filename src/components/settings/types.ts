import { DesktopSettings } from '../../shared/types';

export type SettingsTab = 'general' | 'storage' | 'runtime' | 'cli' | 'about';

export type RuntimePathSettingKey =
  | 'mdshipPath'
  | 'latexPath'
  | 'typstPath'
  | 'pandocPath'
  | 'mermaidPath';

export type SettingsChangeHandler = (key: keyof DesktopSettings, value: unknown) => void;
