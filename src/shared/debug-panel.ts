import { ResourceItem } from './types';

export const createMockDebugResources = (): ResourceItem[] => [
  {
    path: 'images/logo.png',
    isMissing: true,
    ignored: false,
    lineIndex: 0,
    matchText: '![logo](images/logo.png)',
  },
  {
    path: 'styles/main.css',
    isMissing: false,
    ignored: false,
    lineIndex: 5,
    matchText: '<link href="styles/main.css">',
  },
];

export const createMockDebugFile = (): File =>
  new File(['# Hello World'], 'README.md', { type: 'text/markdown' });
