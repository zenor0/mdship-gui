import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import { DesktopSettings, LanguageOption } from './types';

export const DESKTOP_SETTINGS_STORAGE_KEY = 'mdship.desktop-settings';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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

export const normalizeDesktopSettings = (value: unknown): DesktopSettings => {
  const parsed = isRecord(value) ? value : {};
  return {
    ...DEFAULT_DESKTOP_SETTINGS,
    ...parsed,
    language: normalizeLanguageSetting(parsed.language),
  };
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
