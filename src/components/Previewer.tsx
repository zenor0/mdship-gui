import React from 'react';
import { ProjectFile } from '../shared/types';
import { useTranslation } from 'react-i18next';
import { FilePreview } from './FilePreview';

interface PreviewerProps {
  file: ProjectFile | null;
}

export const Previewer: React.FC<PreviewerProps> = ({ file }) => {
  const { t } = useTranslation();

  return <FilePreview file={file} emptyMessage={t('previewer.selectFromExplorer')} />;
};
