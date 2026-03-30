import React from 'react';
import { Settings2 } from 'lucide-react';
import { ViewMode } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import { createMockDebugFile, createMockDebugResources } from '../../shared/debug-panel';
import { Button } from '../Button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { DebugPanelContent } from './DebugPanelContent';
import { useDebugTooling } from './useDebugTooling';

interface DebugPanelProps {
  isDebugOpen: boolean;
  setIsDebugOpen: (open: boolean) => void;
  viewMode: ViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ViewMode>>;
  isPacking: boolean;
  setIsPacking: React.Dispatch<React.SetStateAction<boolean>>;
  simulateSlow: boolean;
  setSimulateSlow: React.Dispatch<React.SetStateAction<boolean>>;
  setResources: (resources: any[]) => void;
  setMainFile: (file: File | null) => void;
}

export const DebugPanel: React.FC<DebugPanelProps> = ({
  isDebugOpen,
  setIsDebugOpen,
  viewMode,
  setViewMode,
  isPacking,
  setIsPacking,
  simulateSlow,
  setSimulateSlow,
  setResources,
  setMainFile,
}) => {
  const { t } = useTranslation();
  const {
    desktopRuntime,
    appLogDir,
    toolingMessage,
    toolingError,
    isOpeningDevtools,
    isOpeningLogDir,
    handleOpenDevtools,
    handleOpenLogDir,
  } = useDebugTooling(isDebugOpen);

  return (
    <Popover open={isDebugOpen} onOpenChange={setIsDebugOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          className="fixed bottom-4 right-4 z-50 rounded-full shadow-lg"
          title={t('debug.openPanel')}
        >
          <Settings2 className="w-4 h-4" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" side="top" sideOffset={12} className="w-72 p-4">
        <DebugPanelContent
          desktopRuntime={desktopRuntime}
          appLogDir={appLogDir}
          toolingMessage={toolingMessage}
          toolingError={toolingError}
          isOpeningDevtools={isOpeningDevtools}
          isOpeningLogDir={isOpeningLogDir}
          onOpenDevtools={() => {
            void handleOpenDevtools();
          }}
          onOpenLogDir={() => {
            void handleOpenLogDir();
          }}
          viewMode={viewMode}
          isPacking={isPacking}
          simulateSlow={simulateSlow}
          onToggleViewMode={() => setViewMode((prev) => (prev === 'edit' ? 'preview' : 'edit'))}
          onSetPacking={setIsPacking}
          onSetSimulateSlow={setSimulateSlow}
          onLoadMockResources={() => {
            setResources(createMockDebugResources());
          }}
          onSetMockFile={() => {
            setMainFile(createMockDebugFile());
          }}
          onClose={() => setIsDebugOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
};
