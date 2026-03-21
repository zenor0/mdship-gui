import { describe, expect, it } from 'vite-plus/test';
import { findMarkdownFile, isMarkdownFile } from './upload-files';

describe('upload-files', () => {
  it('matches markdown file extensions case-insensitively', () => {
    expect(isMarkdownFile({ name: 'README.md' })).toBe(true);
    expect(isMarkdownFile({ name: 'chapter.MARKDOWN' })).toBe(true);
    expect(isMarkdownFile({ name: 'cover.png' })).toBe(false);
  });

  it('returns the first markdown file from a mixed drop selection', () => {
    const files = [{ name: 'cover.png' }, { name: 'entry.md' }, { name: 'notes.markdown' }];

    expect(findMarkdownFile(files)).toEqual({ name: 'entry.md' });
  });

  it('returns undefined when no markdown file is present', () => {
    expect(findMarkdownFile([{ name: 'cover.png' }, { name: 'diagram.svg' }])).toBeUndefined();
  });
});
