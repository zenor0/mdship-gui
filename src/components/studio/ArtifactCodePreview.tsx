import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compartment, EditorState, Extension } from '@codemirror/state';
import { StreamLanguage, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView, lineNumbers } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import './artifact-code-preview.css';

interface ArtifactCodePreviewProps {
  content: string;
  extension: string;
}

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
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorState.tabSize.of(2),
  EditorView.contentAttributes.of({
    spellcheck: 'false',
    autocorrect: 'off',
    autocapitalize: 'off',
    'data-artifact-code-preview': 'true',
  }),
];

interface TypstModeState {
  inBlockComment: boolean;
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

export const ArtifactCodePreview: React.FC<ArtifactCodePreviewProps> = ({ content, extension }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageCompartmentRef = useRef(new Compartment());
  const highlightCompartmentRef = useRef(new Compartment());
  const themeCompartmentRef = useRef(new Compartment());
  const isDarkMode = useIsDarkMode();

  const languageExtension = useMemo(() => getLanguageExtension(extension), [extension]);
  const highlightExtension = useMemo(() => getHighlightExtension(isDarkMode), [isDarkMode]);
  const themeExtension = useMemo(() => createEditorTheme(isDarkMode), [isDarkMode]);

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

  return (
    <div className="artifactCodePreview flex-1 min-h-0 overflow-hidden">
      <div ref={hostRef} className="artifactCodePreviewHost" />
    </div>
  );
};
