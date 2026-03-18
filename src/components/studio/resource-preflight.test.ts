import { describe, expect, it } from 'vite-plus/test';
import {
  buildMarkdownResourceHints,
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
});
