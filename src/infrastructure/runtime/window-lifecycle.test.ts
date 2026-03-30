import { describe, expect, it } from 'vite-plus/test';
import { getAuxiliaryWindows } from './window-lifecycle';

describe('window-lifecycle', () => {
  it('treats every non-primary window as auxiliary', () => {
    const windows = [{ label: 'main' }, { label: 'settings' }, { label: 'preview' }];

    expect(getAuxiliaryWindows(windows, 'main')).toEqual([
      { label: 'settings' },
      { label: 'preview' },
    ]);
  });

  it('returns an empty list when only the primary window exists', () => {
    const windows = [{ label: 'main' }];

    expect(getAuxiliaryWindows(windows, 'main')).toEqual([]);
  });
});
