import { describe, expect, it } from 'vite-plus/test';
import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import {
  normalizeDesktopSettings,
  normalizeLanguageSetting,
  parseDesktopSettingsJson,
} from './desktop-settings';

describe('desktop-settings', () => {
  it('normalizes legacy jp language values to ja', () => {
    expect(normalizeLanguageSetting('jp')).toBe('ja');
  });

  it('merges persisted settings with defaults', () => {
    expect(
      normalizeDesktopSettings({
        theme: 'dark',
        language: 'jp',
        mdshipPath: '/usr/bin/mdship',
      }),
    ).toEqual({
      ...DEFAULT_DESKTOP_SETTINGS,
      theme: 'dark',
      language: 'ja',
      mdshipPath: '/usr/bin/mdship',
    });
  });

  it('returns null when persisted json is invalid', () => {
    expect(parseDesktopSettingsJson('{invalid-json')).toBeNull();
  });
});
