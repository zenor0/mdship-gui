import { DesktopSettings } from '../../shared/types';

type PackCliSettings = Pick<
  DesktopSettings,
  'cliPackStrict' | 'cliPackParentDepth' | 'cliPackAllowMissing' | 'pandocPath' | 'mermaidPath'
>;

type ConvertCliSettings = Pick<
  DesktopSettings,
  | 'cliKeepIntermediateTypst'
  | 'cliConvertPipeline'
  | 'pandocPath'
  | 'typstPath'
  | 'mermaidPath'
  | 'defaultTemplatePath'
>;

interface ResourceMapEntry {
  from: string;
  to: string;
}

export interface BuildPackArgsOptions {
  settings: PackCliSettings;
  inputMarkdownPath: string;
  outDir: string;
  reportOut: string;
  bibliographyPath?: string | null;
  resourcePaths?: string[];
  resourceMaps?: ResourceMapEntry[];
}

export interface BuildConvertArgsOptions {
  settings: ConvertCliSettings;
  inputPath: string;
  format: 'pdf' | 'docx' | 'html' | 'epub';
  profile?: string | null;
  outputPath: string;
  typOutputPath?: string;
  resourcePaths?: string[];
}

const trimValue = (value?: string | null): string => (value || '').trim();

const resolveTemplateExtraArgs = (templatePath?: string | null): string[] => {
  const next = trimValue(templatePath);
  if (!next) {
    return [];
  }

  return /\.docx$/i.test(next) ? ['--reference-doc', next] : ['--template', next];
};

const pushOptionalPathFlag = (args: string[], flag: string, value?: string | null) => {
  const next = trimValue(value);
  if (!next) return;
  args.push(flag, next);
};

const pushUniquePairFlags = (args: string[], flag: string, values: string[] = []) => {
  const seen = new Set<string>();
  for (const value of values) {
    const next = trimValue(value);
    if (!next || seen.has(next)) continue;
    seen.add(next);
    args.push(flag, next);
  }
};

export const buildPackArgs = ({
  settings,
  inputMarkdownPath,
  outDir,
  reportOut,
  bibliographyPath,
  resourcePaths = [],
  resourceMaps = [],
}: BuildPackArgsOptions): string[] => {
  const args: string[] = ['pack', inputMarkdownPath, '--out-dir', outDir, '--preflight'];

  if (settings.cliPackStrict) {
    args.push('--strict');
  }

  args.push(
    '--parent-depth',
    String(Math.max(0, settings.cliPackParentDepth)),
    `--allow-missing=${settings.cliPackAllowMissing ? 'true' : 'false'}`,
    '--report-out',
    reportOut,
  );

  pushOptionalPathFlag(args, '--bibliography', bibliographyPath);
  pushUniquePairFlags(args, '--resource-path', resourcePaths);

  for (const map of resourceMaps) {
    const from = trimValue(map.from);
    const to = trimValue(map.to);
    if (!from || !to) continue;
    args.push('--resource-map', `${from}=${to}`);
  }

  pushOptionalPathFlag(args, '--pandoc', settings.pandocPath);
  pushOptionalPathFlag(args, '--mermaid-mmdc', settings.mermaidPath);

  return args;
};

export const buildConvertArgs = ({
  settings,
  inputPath,
  format,
  profile,
  outputPath,
  typOutputPath,
  resourcePaths = [],
}: BuildConvertArgsOptions): string[] => {
  const args: string[] = ['convert', '--input', inputPath];

  if (format === 'pdf') {
    args.push(
      '--to',
      'typst',
      '--out',
      trimValue(typOutputPath) || `${outputPath}.typ`,
      '--typst-compile',
      '--typst-compile-format',
      'pdf',
      '--typst-compile-out',
      outputPath,
    );
  } else {
    args.push('--to', format, '--out', outputPath);
  }

  const profileValue = trimValue(profile);
  if (profileValue) {
    args.push('--profile', profileValue);
  }

  pushUniquePairFlags(args, '--resource-path', resourcePaths);

  if (format === 'pdf' && settings.cliKeepIntermediateTypst) {
    args.push('--typst-compile-keep');
  }

  pushOptionalPathFlag(args, '--pandoc', settings.pandocPath);
  if (format === 'pdf') {
    pushOptionalPathFlag(args, '--typst', settings.typstPath);
  }
  pushOptionalPathFlag(args, '--mermaid-mmdc', settings.mermaidPath);
  pushOptionalPathFlag(args, '--pipeline', settings.cliConvertPipeline);

  const extraPandocArgs = resolveTemplateExtraArgs(settings.defaultTemplatePath);
  if (extraPandocArgs.length > 0) {
    args.push('--', ...extraPandocArgs);
  }

  return args;
};
