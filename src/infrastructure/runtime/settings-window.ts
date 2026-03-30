import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import i18n from '../../shared/i18n';
import { buildSettingsWindowUrl, SETTINGS_WINDOW_LABEL } from '../../shared/settings-window';
import { isDesktopRuntime } from './bridge';

const SETTINGS_WINDOW_WIDTH = 1120;
const SETTINGS_WINDOW_HEIGHT = 760;
const SETTINGS_WINDOW_MIN_WIDTH = 960;
const SETTINGS_WINDOW_MIN_HEIGHT = 640;

const getSettingsWindowTitle = (): string =>
  `${i18n.t('common.appName')} ${i18n.t('settings.title')}`;

export const openSettingsWindow = async (): Promise<void> => {
  if (!isDesktopRuntime()) {
    return;
  }

  const existingWindow = await WebviewWindow.getByLabel(SETTINGS_WINDOW_LABEL);
  if (existingWindow) {
    try {
      await existingWindow.setFocus();
    } catch {
      // Ignore focus errors when the window is already going away.
    }
    return;
  }

  const settingsWindow = new WebviewWindow(SETTINGS_WINDOW_LABEL, {
    url: buildSettingsWindowUrl(),
    title: getSettingsWindowTitle(),
    width: SETTINGS_WINDOW_WIDTH,
    height: SETTINGS_WINDOW_HEIGHT,
    minWidth: SETTINGS_WINDOW_MIN_WIDTH,
    minHeight: SETTINGS_WINDOW_MIN_HEIGHT,
    center: true,
    focus: true,
    resizable: true,
    decorations: false,
    dragDropEnabled: false,
  });

  void settingsWindow.once('tauri://error', (event) => {
    console.error('[mdship] failed to create settings window', event);
  });
};
