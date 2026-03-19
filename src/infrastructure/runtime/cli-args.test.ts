import { describe, expect, it } from 'vite-plus/test';
import { buildConvertArgs, buildPackArgs } from './cli-args';

describe('cli-args', () => {
  it('builds pack args with trimmed optional flags and deduped resource paths', () => {
    const args = buildPackArgs({
      settings: {
        cliPackStrict: true,
        cliPackParentDepth: 3,
        cliPackAllowMissing: false,
        pandocPath: ' /bin/pandoc ',
        mermaidPath: ' /bin/mmdc ',
      },
      inputMarkdownPath: 'input.md',
      outDir: 'out',
      reportOut: 'report.json',
      bibliographyPath: ' refs.bib ',
      resourcePaths: [' assets ', 'assets', 'images'],
      resourceMaps: [
        { from: 'logo.png', to: 'assets/logo.png' },
        { from: ' ', to: 'ignored.png' },
        { from: 'missing-target.png', to: ' ' },
      ],
    });

    expect(args).toEqual([
      'pack',
      'input.md',
      '--out-dir',
      'out',
      '--preflight',
      '--strict',
      '--parent-depth',
      '3',
      '--allow-missing=false',
      '--report-out',
      'report.json',
      '--bibliography',
      'refs.bib',
      '--resource-path',
      'assets',
      '--resource-path',
      'images',
      '--resource-map',
      'logo.png=assets/logo.png',
      '--pandoc',
      '/bin/pandoc',
      '--mermaid-mmdc',
      '/bin/mmdc',
    ]);
  });

  it('builds pdf convert args with typst compilation flags', () => {
    const args = buildConvertArgs({
      settings: {
        cliKeepIntermediateTypst: true,
        cliConvertPipeline: ' pipeline.yml ',
        pandocPath: ' /bin/pandoc ',
        typstPath: '/bin/typst',
        mermaidPath: '/bin/mmdc',
        defaultTemplatePath: ' templates/default.typst ',
      },
      inputPath: 'document.md',
      format: 'pdf',
      profile: ' typst/default ',
      outputPath: 'out/result.pdf',
      typOutputPath: 'out/result.typ',
      resourcePaths: ['packed', 'packed'],
    });

    expect(args).toEqual([
      'convert',
      '--input',
      'document.md',
      '--to',
      'typst',
      '--out',
      'out/result.typ',
      '--typst-compile',
      '--typst-compile-format',
      'pdf',
      '--typst-compile-out',
      'out/result.pdf',
      '--profile',
      'typst/default',
      '--resource-path',
      'packed',
      '--typst-compile-keep',
      '--pandoc',
      '/bin/pandoc',
      '--typst',
      '/bin/typst',
      '--mermaid-mmdc',
      '/bin/mmdc',
      '--pipeline',
      'pipeline.yml',
      '--',
      '--template',
      'templates/default.typst',
    ]);
  });

  it('omits typst-only flags for non-pdf conversions', () => {
    const args = buildConvertArgs({
      settings: {
        cliKeepIntermediateTypst: true,
        cliConvertPipeline: '',
        pandocPath: '',
        typstPath: '/bin/typst',
        mermaidPath: '',
        defaultTemplatePath: '',
      },
      inputPath: 'document.md',
      format: 'html',
      profile: '',
      outputPath: 'out/result.html',
      resourcePaths: ['packed'],
    });

    expect(args).toEqual([
      'convert',
      '--input',
      'document.md',
      '--to',
      'html',
      '--out',
      'out/result.html',
      '--resource-path',
      'packed',
    ]);
    expect(args).not.toContain('--typst-compile');
    expect(args).not.toContain('--typst');
  });

  it('uses reference-doc when the configured template path is a docx file', () => {
    const args = buildConvertArgs({
      settings: {
        cliKeepIntermediateTypst: false,
        cliConvertPipeline: '',
        pandocPath: '/bin/pandoc',
        typstPath: '',
        mermaidPath: '',
        defaultTemplatePath: ' templates/academic.docx ',
      },
      inputPath: 'document.md',
      format: 'docx',
      profile: 'word/academic',
      outputPath: 'out/result.docx',
      resourcePaths: ['packed'],
    });

    expect(args).toEqual([
      'convert',
      '--input',
      'document.md',
      '--to',
      'docx',
      '--out',
      'out/result.docx',
      '--profile',
      'word/academic',
      '--resource-path',
      'packed',
      '--pandoc',
      '/bin/pandoc',
      '--',
      '--reference-doc',
      'templates/academic.docx',
    ]);
  });
});
