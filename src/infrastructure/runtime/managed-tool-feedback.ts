import type { TFunction } from 'i18next';
import { ManagedToolInstallProgress } from './bridge';

const formatBytes = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = value;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  const precision = unitIndex === 0 ? 0 : 1;
  return `${size.toFixed(precision)} ${units[unitIndex]}`;
};

export const formatManagedToolInstallPhase = (
  t: TFunction,
  phase: ManagedToolInstallProgress['phase'],
): string => t(`managedTools.phases.${phase}`);

export const formatManagedToolInstallProgressLine = (
  t: TFunction,
  progress: ManagedToolInstallProgress,
): string => {
  const phaseLabel = formatManagedToolInstallPhase(t, progress.phase);
  if (progress.status === 'failed') {
    return `${formatManagedToolInstallPhase(t, 'failed')}: ${phaseLabel}`;
  }
  if (progress.status === 'completed') {
    return formatManagedToolInstallPhase(t, 'completed');
  }
  if (
    progress.phase === 'downloading'
    && typeof progress.downloadedBytes === 'number'
    && progress.downloadedBytes >= 0
  ) {
    if (typeof progress.totalBytes === 'number' && progress.totalBytes > 0) {
      return `${phaseLabel}: ${formatBytes(progress.downloadedBytes)} / ${formatBytes(progress.totalBytes)}`;
    }
    return `${phaseLabel}: ${formatBytes(progress.downloadedBytes)}`;
  }
  return phaseLabel;
};

export const buildManagedToolInstallFailureMessage = ({
  t,
  progress,
  fallbackMessage,
}: {
  t: TFunction;
  progress?: ManagedToolInstallProgress | null;
  fallbackMessage: string;
}): string => {
  const effectiveMessage = progress?.error?.trim() || fallbackMessage.trim();
  const lines = [
    progress?.label
      ? t('managedTools.failure.toolLabel', { name: progress.label })
      : null,
    progress?.phase
      ? t('managedTools.failure.phaseLabel', {
          phase: formatManagedToolInstallPhase(t, progress.phase),
        })
      : null,
    progress?.repo
      ? t('managedTools.failure.repoLabel', { repo: progress.repo })
      : null,
    progress?.version
      ? t('managedTools.failure.versionLabel', { version: progress.version })
      : null,
    progress?.assetName
      ? t('managedTools.failure.assetLabel', { asset: progress.assetName })
      : null,
    progress?.managedRoot
      ? t('managedTools.failure.locationLabel', { path: progress.managedRoot })
      : null,
  ].filter((value): value is string => Boolean(value));

  const advice: string[] = [];
  const lowered = effectiveMessage.toLowerCase();

  if (/timed out|connection|network|tls|dns|download|github returned 4|github returned 5/.test(lowered)) {
    advice.push(t('managedTools.failureAdvice.network'));
  }
  if (/permission|access is denied|operation not permitted/.test(lowered)) {
    advice.push(t('managedTools.failureAdvice.permissions'));
  }
  if (/not available for|failed to find a .* download|unsupported archive format/.test(lowered)) {
    advice.push(t('managedTools.failureAdvice.platform'));
  }
  if (/no space|disk full|quota/.test(lowered)) {
    advice.push(t('managedTools.failureAdvice.space'));
  }

  const messageParts = [
    lines.join('\n'),
    effectiveMessage,
    advice.length > 0
      ? `${t('managedTools.failureAdvice.title')}\n${advice.map((item, index) => `${index + 1}. ${item}`).join('\n')}`
      : '',
  ].filter((value) => value.trim().length > 0);

  return messageParts.join('\n\n');
};
