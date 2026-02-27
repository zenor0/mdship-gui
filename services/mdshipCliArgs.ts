import { DesktopSettings } from '../types';

type MdshipGlobalSettings = Pick<DesktopSettings, 'cliConfigPath' | 'cliDebugMode' | 'cliLogLevel'>;

export const buildMdshipGlobalArgs = (settings: MdshipGlobalSettings): string[] => {
  const args: string[] = [];
  const configPath = settings.cliConfigPath.trim();
  if (configPath) {
    args.push('--config', configPath);
  }

  if (settings.cliDebugMode) {
    args.push('--debug');
    return args;
  }

  if (settings.cliLogLevel !== 'info') {
    args.push('--log-level', settings.cliLogLevel);
  }

  return args;
};

