import { DesktopSettings } from './types';

export const MAIN_WINDOW_LABEL = 'main';
export const SETTINGS_WINDOW_LABEL = 'settings';
export const WINDOW_MODE_QUERY_KEY = 'window';
export const SETTINGS_WINDOW_QUERY_VALUE = SETTINGS_WINDOW_LABEL;

export const SETTINGS_WINDOW_STATE_EVENT = 'settings-window-state';
export const SETTINGS_WINDOW_REQUEST_STATE_EVENT = 'settings-window-request-state';
export const SETTINGS_WINDOW_SAVE_EVENT = 'settings-window-save';

export interface SettingsWindowSnapshot {
  settings: DesktopSettings;
  activeWorkspaceDir?: string | null;
}

export const buildSettingsWindowUrl = (): string => {
  const params = new URLSearchParams({
    [WINDOW_MODE_QUERY_KEY]: SETTINGS_WINDOW_QUERY_VALUE,
  });
  return `/?${params.toString()}`;
};

export const isSettingsWindowMode = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }

  const params = new URLSearchParams(window.location.search);
  return params.get(WINDOW_MODE_QUERY_KEY) === SETTINGS_WINDOW_QUERY_VALUE;
};
