import { DesktopSettings } from '../../shared/types';
import { getGlobalCliConfig } from '../../shared/desktop-settings';

type GlobalCliSettings = Pick<DesktopSettings, 'cliConfigPath' | 'cliDebugMode' | 'cliLogLevel'>;

export const buildGlobalArgs = (settings: GlobalCliSettings): string[] => {
  const cliConfig = getGlobalCliConfig(settings);
  const args: string[] = [];
  const configPath = cliConfig.configPath;
  if (configPath) {
    args.push('--config', configPath);
  }

  if (cliConfig.debugMode) {
    args.push('--debug');
    return args;
  }

  if (cliConfig.logLevel !== 'info') {
    args.push('--log-level', cliConfig.logLevel);
  }

  return args;
};
