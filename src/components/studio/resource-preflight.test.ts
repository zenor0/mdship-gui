import { describe, expect, it } from 'vite-plus/test';
import {
  buildMarkdownResourceHints,
  collectEncodedMarkdownResourceCandidates,
  findBestMarkdownResourceHint,
  mergeResourcesFromPreflight,
} from './resource-preflight';

describe('resource-preflight', () => {
  it('maps reference-style resources back to the usage line instead of the definition line', () => {
    const markdown = [
      '# Demo',
      '',
      '![System architecture][ Architecture Diagram ]',
      '',
      '[architecture   diagram]: ./images/architecture.png "Primary diagram"',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('/tmp/workspace/images/architecture.png', hints);

    expect(hint).toMatchObject({
      path: 'images/architecture.png',
      lineIndex: 2,
      matchText: '![System architecture][ Architecture Diagram ]',
    });
  });

  it('resolves shortcut reference images through their definitions', () => {
    const markdown = [
      '# Demo',
      '',
      '![Architecture]',
      '',
      '[architecture]: ./images/architecture.png',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('images/architecture.png', hints);

    expect(hint).toMatchObject({
      path: 'images/architecture.png',
      lineIndex: 2,
      matchText: '![Architecture]',
    });
  });

  it('preserves replacement state while remapping CLI paths back to markdown resources', () => {
    const markdown = [
      '# Demo',
      '',
      '![System architecture][arch]',
      '',
      '[arch]: ./images/architecture.png',
    ].join('\n');

    const nextResources = mergeResourcesFromPreflight({
      markdownContent: markdown,
      report: {
        resources: [
          {
            original: '/tmp/preflight/workspace/images/architecture.png',
            status: 'missing',
          },
        ],
      },
      previousResources: [
        {
          path: 'images/architecture.png',
          isMissing: false,
          ignored: false,
          lineIndex: -1,
          matchText: 'images/architecture.png',
          replacementAssetId: 'asset-1',
        },
      ],
    });

    expect(nextResources).toEqual([
      {
        path: 'images/architecture.png',
        isMissing: false,
        ignored: false,
        lineIndex: 2,
        matchText: '![System architecture][arch]',
        occurrences: [
          {
            lineIndex: 2,
            matchText: '![System architecture][arch]',
          },
        ],
        replacementAssetId: 'asset-1',
      },
    ]);
  });

  it('matches a windows absolute path from preflight to a relative markdown path', () => {
    const markdown = [
      '# Demo',
      '',
      '![System architecture](./images/architecture diagram.png)',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint(
      'C:\\Users\\demo\\project\\images\\architecture%20diagram.png',
      hints,
    );

    expect(hint).toMatchObject({
      path: 'images/architecture diagram.png',
      lineIndex: 2,
      matchText: '![System architecture](./images/architecture diagram.png)',
    });
  });

  it('collects encoded markdown resource paths for filesystem fallback matching', () => {
    const markdown = [
      '# Demo',
      '',
      '![Encoded](./images/architecture%20diagram.png)',
      '![Plain](./images/normal-diagram.png)',
      '![Encoded Again](./images/architecture%20diagram.png)',
    ].join('\n');

    expect(collectEncodedMarkdownResourceCandidates(markdown)).toEqual([
      {
        requestedPath: 'images/architecture%20diagram.png',
        decodedPath: 'images/architecture diagram.png',
      },
    ]);
  });

  it('generates encoded lookup candidates for markdown resources that contain spaces', () => {
    const markdown = ['# Demo', '', '![Space](./images/architecture diagram.png)'].join('\n');

    expect(collectEncodedMarkdownResourceCandidates(markdown)).toEqual([
      {
        requestedPath: 'images/architecture%20diagram.png',
        decodedPath: 'images/architecture diagram.png',
      },
    ]);
  });

  it('matches a unique basename-only markdown resource to an absolute preflight path', () => {
    const markdown = ['# Demo', '', '![Logo](logo.png)'].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('/tmp/preflight/assets/nested/logo.png', hints);

    expect(hint).toMatchObject({
      path: 'logo.png',
      lineIndex: 2,
      matchText: '![Logo](logo.png)',
    });
  });

  it('does not guess when basename-only matches are ambiguous', () => {
    const markdown = ['# Demo', '', '![Logo A](images/logo.png)', '![Logo B](other/logo.png)'].join(
      '\n',
    );

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('/tmp/preflight/assets/logo.png', hints);

    expect(hint).toBeUndefined();
  });

  it('prefers the most specific trailing path match when it is unique', () => {
    const markdown = [
      '# Demo',
      '',
      '![Specific](assets/icons/logo.png)',
      '![Fallback](logo.png)',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('/tmp/preflight/nested/icons/logo.png', hints);

    expect(hint).toMatchObject({
      path: 'assets/icons/logo.png',
      lineIndex: 2,
      matchText: '![Specific](assets/icons/logo.png)',
    });
  });

  it('does not guess when multiple candidates share the same trailing path specificity', () => {
    const markdown = [
      '# Demo',
      '',
      '![Icon A](images/icons/logo.png)',
      '![Icon B](other/icons/logo.png)',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint('/tmp/preflight/icons/logo.png', hints);

    expect(hint).toBeUndefined();
  });

  it('tracks repeated markdown occurrences for the same resource', () => {
    const diagnostics: Array<Record<string, unknown>> = [];
    const markdown = [
      '# Demo',
      '',
      '![Logo A](images/logo.png)',
      'Some text',
      '![Logo B](images/logo.png)',
    ].join('\n');

    const nextResources = mergeResourcesFromPreflight({
      markdownContent: markdown,
      report: {
        resources: [
          {
            original: '/tmp/preflight/images/logo.png',
            status: 'ok',
          },
        ],
      },
      onDiagnostic: (diagnostic) => {
        diagnostics.push(diagnostic as unknown as Record<string, unknown>);
      },
    });

    expect(nextResources).toEqual([
      {
        path: 'images/logo.png',
        isMissing: false,
        ignored: false,
        lineIndex: 2,
        matchText: '![Logo A](images/logo.png)',
        occurrences: [
          {
            lineIndex: 2,
            matchText: '![Logo A](images/logo.png)',
          },
          {
            lineIndex: 4,
            matchText: '![Logo B](images/logo.png)',
          },
        ],
        replacementAssetId: undefined,
      },
    ]);
    expect(diagnostics).toContainEqual({
      type: 'multiple-occurrences',
      originalPath: '/tmp/preflight/images/logo.png',
      normalizedPath: '/tmp/preflight/images/logo.png',
      comparablePath: 'tmp/preflight/images/logo.png',
      resolvedPath: 'images/logo.png',
      occurrenceCount: 2,
      lineIndexes: [2, 4],
    });
  });

  it('reports why a resource could not be mapped back to markdown', () => {
    const diagnostics: Array<Record<string, unknown>> = [];
    const markdown = ['# Demo', '', '![Logo A](images/logo.png)', '![Logo B](other/logo.png)'].join(
      '\n',
    );

    const nextResources = mergeResourcesFromPreflight({
      markdownContent: markdown,
      report: {
        resources: [
          {
            original: '/tmp/preflight/assets/logo.png',
            status: 'missing',
          },
        ],
      },
      onDiagnostic: (diagnostic) => {
        diagnostics.push(diagnostic as unknown as Record<string, unknown>);
      },
    });

    expect(nextResources).toEqual([
      {
        path: '/tmp/preflight/assets/logo.png',
        isMissing: true,
        ignored: false,
        lineIndex: -1,
        matchText: '/tmp/preflight/assets/logo.png',
        occurrences: undefined,
        replacementAssetId: undefined,
      },
    ]);
    expect(diagnostics).toContainEqual({
      type: 'unmatched',
      originalPath: '/tmp/preflight/assets/logo.png',
      normalizedPath: '/tmp/preflight/assets/logo.png',
      comparablePath: 'tmp/preflight/assets/logo.png',
      resolvedPath: '/tmp/preflight/assets/logo.png',
      reason: 'ambiguous_markdown_match',
      candidatePaths: ['images/logo.png', 'other/logo.png'],
    });
  });

  it('matches obsidian embeds from absolute preflight paths', () => {
    const markdown = [
      '# 总结',
      '',
      '## 联网搜索模式',
      '',
      '![[assets/case/file-20250715203936463.png]]',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);
    const hint = findBestMarkdownResourceHint(
      'D:\\Documents\\Obsidian\\zenor0-lib\\assets\\case\\file-20250715203936463.png',
      hints,
    );

    expect(hint).toMatchObject({
      path: 'assets/case/file-20250715203936463.png',
      lineIndex: 4,
      matchText: '![[assets/case/file-20250715203936463.png]]',
    });
  });

  it('supports obsidian embeds with alias or size metadata', () => {
    const markdown = [
      '# Demo',
      '',
      '![[assets/images/logo.png|640]]',
      '![[assets/docs/appendix.pdf|附录]]',
    ].join('\n');

    const hints = buildMarkdownResourceHints(markdown);

    expect(
      findBestMarkdownResourceHint('/tmp/preflight/assets/images/logo.png', hints),
    ).toMatchObject({
      path: 'assets/images/logo.png',
      lineIndex: 2,
      matchText: '![[assets/images/logo.png|640]]',
    });

    expect(
      findBestMarkdownResourceHint('/tmp/preflight/assets/docs/appendix.pdf', hints),
    ).toMatchObject({
      path: 'assets/docs/appendix.pdf',
      lineIndex: 3,
      matchText: '![[assets/docs/appendix.pdf|附录]]',
    });
  });
});
