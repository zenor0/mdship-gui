import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compartment,
  EditorState,
  Extension,
  RangeSetBuilder,
  StateField,
} from '@codemirror/state';
import { StreamLanguage, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { Decoration, DecorationSet, EditorView, lineNumbers } from '@codemirror/view';
import './code-preview.css';

interface CodePreviewProps {
  content: string;
  extension: string;
  highlightedLineNumbers?: number[];
  activeLineNumber?: number | null;
  scrollToLineNumber?: number | null;
}

const EMPTY_LINE_NUMBERS: number[] = [];

const MONO_FONT_STACK = [
  'ui-monospace',
  'SFMono-Regular',
  'Menlo',
  'Monaco',
  'Consolas',
  '"Liberation Mono"',
  '"Courier New"',
  'monospace',
].join(', ');

const BASE_EDITOR_EXTENSIONS: Extension[] = [
  lineNumbers(),
  EditorView.lineWrapping,
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorState.tabSize.of(2),
  EditorView.contentAttributes.of({
    spellcheck: 'false',
    autocorrect: 'off',
    autocapitalize: 'off',
    'data-code-preview': 'true',
  }),
];

interface TypstModeState {
  inBlockComment: boolean;
}

interface LineHighlightConfig {
  activeLineNumber: number | null;
  highlightedLineNumbers: number[];
}

const typstLanguage = StreamLanguage.define<TypstModeState>({
  startState: () => ({
    inBlockComment: false,
  }),
  token: (stream, state) => {
    if (state.inBlockComment) {
      while (!stream.eol()) {
        if (stream.match('*/')) {
          state.inBlockComment = false;
          break;
        }
        stream.next();
      }
      return 'comment';
    }

    if (stream.eatSpace()) return null;

    if (stream.match('//')) {
      stream.skipToEnd();
      return 'comment';
    }

    if (stream.match('/*')) {
      state.inBlockComment = true;
      while (!stream.eol()) {
        if (stream.match('*/')) {
          state.inBlockComment = false;
          break;
        }
        stream.next();
      }
      return 'comment';
    }

    if (stream.peek() === '"') {
      stream.next();
      while (!stream.eol()) {
        const nextChar = stream.next();
        if (nextChar === '\\') {
          stream.next();
          continue;
        }
        if (nextChar === '"') {
          break;
        }
      }
      return 'string';
    }

    if (
      stream.match(
        /^#(?:let|set|show|if|else|for|while|context|import|include|break|continue|return)\b/,
      )
    ) {
      return 'keyword';
    }

    if (stream.match(/^#[A-Za-z_][\w-]*/)) {
      return 'def';
    }

    if (stream.match(/^@[\w-]+/)) {
      return 'tag';
    }

    if (stream.match(/^<[\w-]+>/)) {
      return 'tag';
    }

    if (stream.match(/^\d+(?:\.\d+)?(?:pt|mm|cm|in|em|fr|%)?\b/)) {
      return 'number';
    }

    if (stream.match(/^[A-Za-z_][\w-]*(?=\s*\()/)) {
      return 'variableName.special';
    }

    if (stream.match(/^[()[\]{}.,:;=+\-*/]/)) {
      return 'punctuation';
    }

    stream.next();
    return null;
  },
  languageData: {
    commentTokens: {
      line: '//',
      block: {
        open: '/*',
        close: '*/',
      },
    },
  },
});

const normalizeLineNumber = (value: number | null | undefined): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.trunc(value);
  return rounded >= 1 ? rounded : null;
};

const normalizeLineNumberList = (values: number[] | undefined): number[] =>
  Array.from(
    new Set(
      (values || [])
        .map((value) => normalizeLineNumber(value))
        .filter((value): value is number => value !== null),
    ),
  ).sort((left, right) => left - right);

const buildLineDecorations = (state: EditorState, config: LineHighlightConfig): DecorationSet => {
  const builder = new RangeSetBuilder<Decoration>();
  const highlightedLineNumbers = normalizeLineNumberList(config.highlightedLineNumbers);
  const highlightedLines = new Set(highlightedLineNumbers);
  const activeLineNumber = normalizeLineNumber(config.activeLineNumber);
  const lineNumbersToDecorate = Array.from(
    new Set(
      activeLineNumber ? [...highlightedLineNumbers, activeLineNumber] : highlightedLineNumbers,
    ),
  ).sort((left, right) => left - right);

  for (const lineNumber of lineNumbersToDecorate) {
    if (lineNumber > state.doc.lines) {
      continue;
    }

    const classes = [
      highlightedLines.has(lineNumber) ? 'cm-previewLine--highlighted' : '',
      activeLineNumber === lineNumber ? 'cm-previewLine--active' : '',
    ]
      .filter(Boolean)
      .join(' ');

    if (!classes) {
      continue;
    }

    const line = state.doc.line(lineNumber);
    builder.add(line.from, line.from, Decoration.line({ class: classes }));
  }

  return builder.finish();
};

const createLineHighlightExtension = (config: LineHighlightConfig): Extension => {
  const activeLineNumber = normalizeLineNumber(config.activeLineNumber);
  const highlightedLineNumbers = normalizeLineNumberList(config.highlightedLineNumbers);

  if (!activeLineNumber && highlightedLineNumbers.length === 0) {
    return [];
  }

  const normalizedConfig: LineHighlightConfig = {
    activeLineNumber,
    highlightedLineNumbers,
  };

  return StateField.define<DecorationSet>({
    create: (state) => buildLineDecorations(state, normalizedConfig),
    update: (decorations, transaction) => {
      if (!transaction.docChanged) {
        return decorations;
      }
      return buildLineDecorations(transaction.state, normalizedConfig);
    },
    provide: (field) => EditorView.decorations.from(field),
  });
};

const getLanguageExtension = (extension: string): Extension => {
  switch (extension.toLowerCase()) {
    case 'md':
    case 'markdown':
      return markdown();
    case 'json':
      return json();
    case 'yaml':
    case 'yml':
      return yaml();
    case 'typ':
    case 'typst':
      return typstLanguage;
    case 'tex':
    case 'bib':
      return StreamLanguage.define(stex);
    case 'toml':
      return StreamLanguage.define(toml);
    default:
      return [];
  }
};

const getHighlightExtension = (isDark: boolean): Extension =>
  syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle, { fallback: true });

const createEditorTheme = (isDark: boolean): Extension =>
  EditorView.theme(
    {
      '&': {
        height: '100%',
        color: isDark ? '#e4e4e7' : '#3f3f46',
        backgroundColor: isDark ? '#18181b' : '#ffffff',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        height: '100%',
        overflow: 'auto',
        fontFamily: MONO_FONT_STACK,
        lineHeight: '1.65',
      },
      '.cm-content': {
        minHeight: '100%',
        padding: '1rem 0',
        caretColor: isDark ? '#e4e4e7' : '#18181b',
      },
      '.cm-line': {
        padding: '0 1.25rem',
      },
      '.cm-line.cm-previewLine--highlighted': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.1)' : 'rgba(79, 70, 229, 0.08)',
      },
      '.cm-line.cm-previewLine--active': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(79, 70, 229, 0.12)',
        boxShadow: `inset 3px 0 0 0 ${isDark ? '#818cf8' : '#4f46e5'}`,
        color: isDark ? '#eef2ff' : '#312e81',
      },
      '.cm-line.cm-previewLine--highlighted.cm-previewLine--active': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.18)' : 'rgba(79, 70, 229, 0.14)',
      },
      '.cm-selectionBackground': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.26)' : 'rgba(79, 70, 229, 0.14)',
      },
      '.cm-selectionLayer .cm-selectionBackground': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.26)' : 'rgba(79, 70, 229, 0.14)',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: isDark ? '#e4e4e7' : '#18181b',
      },
      '.cm-activeLine': {
        backgroundColor: 'transparent',
      },
      '.cm-gutters': {
        minHeight: '100%',
        border: 'none',
        borderRight: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        backgroundColor: isDark ? 'rgba(24, 24, 27, 0.96)' : 'rgba(244, 244, 245, 0.96)',
        color: isDark ? '#71717a' : '#a1a1aa',
      },
      '.cm-gutter': {
        backgroundColor: 'transparent',
      },
      '.cm-gutterElement': {
        minWidth: '4rem',
        padding: '0 1rem',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'transparent',
      },
      '.cm-panels': {
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        color: isDark ? '#e4e4e7' : '#3f3f46',
      },
      '.cm-searchMatch': {
        backgroundColor: isDark ? 'rgba(234, 179, 8, 0.18)' : 'rgba(250, 204, 21, 0.22)',
        outline: 'none',
      },
      '.cm-tooltip': {
        border: `1px solid ${isDark ? '#3f3f46' : '#e4e4e7'}`,
        backgroundColor: isDark ? '#18181b' : '#ffffff',
      },
    },
    { dark: isDark },
  );

const useIsDarkMode = (): boolean => {
  const [isDarkMode, setIsDarkMode] = useState(() =>
    document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    const root = document.documentElement;
    const updateTheme = () => {
      setIsDarkMode(root.classList.contains('dark'));
    };

    updateTheme();

    const observer = new MutationObserver(updateTheme);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  return isDarkMode;
};

export const CodePreview: React.FC<CodePreviewProps> = ({
  content,
  extension,
  highlightedLineNumbers = EMPTY_LINE_NUMBERS,
  activeLineNumber = null,
  scrollToLineNumber = null,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageCompartmentRef = useRef(new Compartment());
  const highlightCompartmentRef = useRef(new Compartment());
  const themeCompartmentRef = useRef(new Compartment());
  const lineHighlightsCompartmentRef = useRef(new Compartment());
  const isDarkMode = useIsDarkMode();

  const languageExtension = useMemo(() => getLanguageExtension(extension), [extension]);
  const highlightExtension = useMemo(() => getHighlightExtension(isDarkMode), [isDarkMode]);
  const themeExtension = useMemo(() => createEditorTheme(isDarkMode), [isDarkMode]);
  const lineHighlightExtension = useMemo(
    () =>
      createLineHighlightExtension({
        activeLineNumber,
        highlightedLineNumbers,
      }),
    [activeLineNumber, highlightedLineNumbers],
  );

  useEffect(() => {
    if (!hostRef.current) return;

    const view = new EditorView({
      state: EditorState.create({
        doc: content,
        extensions: [
          BASE_EDITOR_EXTENSIONS,
          languageCompartmentRef.current.of(languageExtension),
          highlightCompartmentRef.current.of(highlightExtension),
          themeCompartmentRef.current.of(themeExtension),
          lineHighlightsCompartmentRef.current.of(lineHighlightExtension),
        ],
      }),
      parent: hostRef.current,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const currentValue = view.state.doc.toString();
    if (currentValue === content) return;

    view.dispatch({
      changes: {
        from: 0,
        to: currentValue.length,
        insert: content,
      },
    });
  }, [content]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: languageCompartmentRef.current.reconfigure(languageExtension),
    });
  }, [languageExtension]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: [
        highlightCompartmentRef.current.reconfigure(highlightExtension),
        themeCompartmentRef.current.reconfigure(themeExtension),
      ],
    });
  }, [highlightExtension, themeExtension]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: lineHighlightsCompartmentRef.current.reconfigure(lineHighlightExtension),
    });
  }, [lineHighlightExtension]);

  useEffect(() => {
    const view = viewRef.current;
    const targetLineNumber = normalizeLineNumber(scrollToLineNumber);
    if (!view || !targetLineNumber || targetLineNumber > view.state.doc.lines) {
      return;
    }

    const line = view.state.doc.line(targetLineNumber);
    view.dispatch({
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
  }, [content, scrollToLineNumber]);

  return (
    <div className="codePreview flex-1 min-h-0 overflow-hidden">
      <div ref={hostRef} className="codePreviewHost" />
    </div>
  );
};
