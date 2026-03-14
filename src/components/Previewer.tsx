import React from 'react';
import { FileText, Image as ImageIcon, FileQuestion } from 'lucide-react';
import { ProjectFile } from '../shared/types';
import { useTranslation } from 'react-i18next';

interface PreviewerProps {
  file: ProjectFile | null;
}

export const Previewer: React.FC<PreviewerProps> = ({ file }) => {
  const { t } = useTranslation();

  if (!file) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-500 bg-zinc-50 dark:bg-zinc-950 transition-colors duration-200">
        <div className="w-16 h-16 bg-zinc-200 dark:bg-zinc-800 rounded-full flex items-center justify-center mb-4">
          <FileText className="w-8 h-8 opacity-50" />
        </div>
        <p className="text-sm">{t('previewer.selectFromExplorer')}</p>
      </div>
    );
  }

  const renderContent = () => {
    switch (file.extension) {
      case 'pdf':
        return (
          <div className="h-full flex flex-col items-center justify-center bg-zinc-200/50 dark:bg-zinc-900/50 p-8 transition-colors duration-200">
            <div className="bg-white dark:bg-zinc-800 shadow-xl border border-zinc-200 dark:border-zinc-700 w-full max-w-2xl h-full rounded-sm flex flex-col relative overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="h-full overflow-y-auto p-12">
                <div className="space-y-6">
                  <h1 className="text-3xl font-serif text-zinc-900 dark:text-zinc-100">
                    {t('previewer.mockTitle')}
                  </h1>
                  <div className="h-px bg-zinc-200 dark:bg-zinc-700 w-full"></div>
                  <p className="font-serif text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {t('previewer.simulatedDescription', { name: file.name })}
                  </p>
                  <div className="p-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-700 rounded text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {t('previewer.binaryContentMock')}
                    <br />
                    %PDF-1.4
                    <br />1 0 obj
                    <br />
                    ...
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'md':
      case 'json':
      case 'tex':
        return (
          <div className="h-full flex flex-col bg-white dark:bg-zinc-900 transition-colors duration-200">
            <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                {file.path}
              </span>
              <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                {t('previewer.readOnly')}
              </span>
            </div>
            <pre className="flex-1 p-6 font-mono text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap overflow-auto leading-relaxed">
              {file.content || t('previewer.noContent')}
            </pre>
          </div>
        );

      case 'png':
      case 'jpg':
      case 'jpeg':
        return (
          <div className="h-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-950 p-8 transition-colors duration-200">
            <div className="max-w-full max-h-full shadow-lg rounded-lg overflow-hidden bg-white dark:bg-zinc-800">
              <div className="flex items-center justify-center p-12 relative">
                {/* Placeholder for image - using CSS for grid pattern to show transparency */}
                <div
                  className="absolute inset-0 opacity-10"
                  style={{
                    backgroundImage: 'radial-gradient(#000 1px, transparent 1px)',
                    backgroundSize: '10px 10px',
                  }}
                ></div>
                <div className="flex flex-col items-center gap-3 relative z-10">
                  <ImageIcon className="w-16 h-16 text-zinc-300 dark:text-zinc-600" />
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 font-mono">
                    {file.name}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400">
            <FileQuestion className="w-12 h-12 mb-2 opacity-20" />
            <p className="text-sm">{t('previewer.unsupportedType')}</p>
          </div>
        );
    }
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-zinc-900 overflow-hidden transition-colors duration-200">
      {renderContent()}
    </div>
  );
};
