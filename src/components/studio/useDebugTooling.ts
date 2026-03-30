import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getAppLogDir,
  isDesktopRuntime,
  openMainDevtools,
  revealAppLogDir,
} from '../../infrastructure/runtime';

export const useDebugTooling = (active: boolean) => {
  const { t } = useTranslation();
  const desktopRuntime = isDesktopRuntime();
  const [appLogDir, setAppLogDir] = useState('');
  const [toolingMessage, setToolingMessage] = useState<string | null>(null);
  const [toolingError, setToolingError] = useState<string | null>(null);
  const [isOpeningDevtools, setIsOpeningDevtools] = useState(false);
  const [isOpeningLogDir, setIsOpeningLogDir] = useState(false);

  useEffect(() => {
    if (!desktopRuntime || !active) {
      return;
    }

    let mounted = true;

    void getAppLogDir()
      .then((path) => {
        if (!mounted) {
          return;
        }
        setAppLogDir(path);
      })
      .catch((error) => {
        if (!mounted) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        setToolingError(message || t('debug.logPathLoadFailed'));
      });

    return () => {
      mounted = false;
    };
  }, [active, desktopRuntime, t]);

  const handleOpenDevtools = async () => {
    setIsOpeningDevtools(true);
    setToolingMessage(null);
    setToolingError(null);

    try {
      await openMainDevtools();
      setToolingMessage(t('debug.devtoolsOpened'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setToolingError(message || t('debug.devtoolsUnavailable'));
    } finally {
      setIsOpeningDevtools(false);
    }
  };

  const handleOpenLogDir = async () => {
    setIsOpeningLogDir(true);
    setToolingMessage(null);
    setToolingError(null);

    try {
      const path = await revealAppLogDir();
      setAppLogDir(path);
      setToolingMessage(t('debug.logsOpened'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setToolingError(message || t('debug.logPathLoadFailed'));
    } finally {
      setIsOpeningLogDir(false);
    }
  };

  return {
    desktopRuntime,
    appLogDir,
    toolingMessage,
    toolingError,
    isOpeningDevtools,
    isOpeningLogDir,
    handleOpenDevtools,
    handleOpenLogDir,
  };
};
