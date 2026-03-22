import { describe, expect, it } from 'vite-plus/test';
import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import { createDesktopSettingsSearchIndex } from './settings-schema';
import {
  createDesktopConfig,
  normalizeDesktopSettings,
  normalizeLanguageSetting,
  parseDesktopSettingsJson,
  resolveRuntimeMdshipPath,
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

  it('normalizes persisted scalar values before use', () => {
    expect(
      normalizeDesktopSettings({
        storageLimitGB: '7',
        cliPackParentDepth: '4',
        keepHistory: 'false',
        mdshipPath: ' /usr/local/bin/mdship ',
      }),
    ).toMatchObject({
      storageLimitGB: 7,
      cliPackParentDepth: 4,
      keepHistory: false,
      mdshipPath: '/usr/local/bin/mdship',
    });
  });

  it('resolves blank workspace paths back to the default workspace root', () => {
    expect(
      createDesktopConfig({
        workspacePath: '   ',
      }).storage.workspacePath,
    ).toBe(DEFAULT_DESKTOP_SETTINGS.workspacePath);
  });

  it('prefers runtime-discovered mdship paths over the persisted setting', () => {
    expect(
      resolveRuntimeMdshipPath(
        {
          mdshipPath: '/usr/bin/mdship',
        },
        ' /managed/tools/mdship ',
      ),
    ).toBe('/managed/tools/mdship');
  });

  it('builds a searchable settings index from schema metadata', () => {
    const entries = createDesktopSettingsSearchIndex();

    expect(entries.find((entry) => entry.key === 'mdshipPath')).toMatchObject({
      anchorId: 'settings-field-mdshipPath',
      tab: 'runtime',
      section: 'runtime.environment',
      labelKey: 'settings.runtime.mdship',
    });
    expect(entries.some((entry) => entry.key === 'enableGpuAcceleration')).toBe(false);
  });
});
