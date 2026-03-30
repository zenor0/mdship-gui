import React from 'react';
import { DesktopSettings } from '../../shared/types';
import { SettingsPanel } from './SettingsPanel';

interface SettingsWindowAppProps {
  settings: DesktopSettings;
  onSave: (settings: DesktopSettings) => void | Promise<void>;
  onClose: () => void;
  activeWorkspaceDir?: string | null;
}

export const SettingsWindowApp: React.FC<SettingsWindowAppProps> = ({
  settings,
  onSave,
  onClose,
  activeWorkspaceDir = null,
}) => (
  <SettingsPanel
    mode="page"
    isOpen
    onClose={onClose}
    settings={settings}
    onSave={onSave}
    activeWorkspaceDir={activeWorkspaceDir}
  />
);
