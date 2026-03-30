import { getAllWindows, getCurrentWindow, type Window } from '@tauri-apps/api/window';
import { MAIN_WINDOW_LABEL } from '../../shared/settings-window';
import { isDesktopRuntime } from './bridge';

export const getAuxiliaryWindows = (
  windows: readonly Pick<Window, 'label'>[],
  primaryWindowLabel: string,
): readonly Pick<Window, 'label'>[] =>
  windows.filter((window) => window.label !== primaryWindowLabel);

const destroyWindowSafely = async (window: Window): Promise<void> => {
  try {
    await window.destroy();
  } catch {
    // Ignore windows that are already closing or already gone.
  }
};

export const closeAuxiliaryWindows = async (primaryWindowLabel: string): Promise<void> => {
  if (!isDesktopRuntime()) {
    return;
  }

  const windows = await getAllWindows();
  const auxiliaryWindows = getAuxiliaryWindows(windows, primaryWindowLabel);
  await Promise.all(auxiliaryWindows.map((window) => destroyWindowSafely(window)));
};

export const registerMainWindowCloseCascade = async (): Promise<() => void> => {
  if (!isDesktopRuntime()) {
    return () => undefined;
  }

  const currentWindow = getCurrentWindow();
  if (currentWindow.label !== MAIN_WINDOW_LABEL) {
    return () => undefined;
  }

  let isClosingAuxiliaryWindows = false;

  return currentWindow.onCloseRequested(async () => {
    if (isClosingAuxiliaryWindows) {
      return;
    }

    isClosingAuxiliaryWindows = true;
    try {
      await closeAuxiliaryWindows(currentWindow.label);
    } finally {
      isClosingAuxiliaryWindows = false;
    }
  });
};
