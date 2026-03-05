import { DesktopSettings, ProjectFile } from '../types';

export const DEFAULT_DESKTOP_SETTINGS: DesktopSettings = {
  theme: 'system',
  language: 'system',
  enableDebugPanel: false,
  enableRuntimeCommandLogs: false,
  workspacePath: '~/Documents/MDShip/Workspace',
  keepHistory: true,
  historyRetentionCount: 10,
  maxCacheSizeMB: 512, // Current usage mock
  storageLimitGB: 5,
  mdshipPath: '/usr/local/bin/mdship',
  latexPath: '/usr/local/texlive/2023/bin/pdflatex',
  typstPath: '/usr/bin/typst',
  mermaidPath: '/usr/local/bin/mmdc',
  pandocPath: '/usr/bin/pandoc',
  enableGpuAcceleration: true,
  cliConfigPath: '',
  cliLogLevel: 'info',
  cliDebugMode: false,
  cliPackStrict: true,
  cliPackParentDepth: 2,
  cliPackAllowMissing: true,
  cliConvertPipeline: '',
  cliKeepIntermediateTypst: true,
  defaultBibliographyPath: '',
  defaultTemplatePath: ''
};

export const MOCK_MD_CONTENT = `
# Project Alpha Documentation

## Introduction
This is a demonstration of the **MDShip** rendering engine. 
It supports complex layouts and external asset references.

## Architecture
![Architecture Diagram](./images/architecture.png)

## Data Flow
The data flows from the CLI to the frontend interface.

![Data Flow Graph](./charts/flow-v2.png)

## Equation
$$
E = mc^2
$$

## Conclusion
Build with passion.
`;

export const MOCK_PROJECT_STRUCTURE: ProjectFile[] = [
  {
    id: 'root',
    name: 'project-alpha-pkg',
    type: 'folder',
    path: '/',
    children: [
      {
        id: '1',
        name: 'output.pdf',
        type: 'file',
        extension: 'pdf',
        path: '/output.pdf'
      },
      {
        id: '2',
        name: 'source.md',
        type: 'file',
        extension: 'md',
        content: MOCK_MD_CONTENT,
        path: '/source.md'
      },
      {
        id: '3',
        name: 'manifest.json',
        type: 'file',
        extension: 'json',
        path: '/manifest.json',
        content: `{\n  "version": "0.1.0",\n  "input": "/abs/source.md",\n  "document": "source.md",\n  "resources": [\n    {\n      "original": "./images/architecture.png",\n      "packaged": "assets/arch-hash.png",\n      "kind": "local",\n      "status": "ok"\n    }\n  ],\n  "citations": []\n}`
      },
      {
        id: '4',
        name: 'images',
        type: 'folder',
        path: '/images',
        children: [
          {
            id: '5',
            name: 'architecture.png',
            type: 'file',
            extension: 'png',
            path: '/images/architecture.png'
          },
          {
            id: '6',
            name: 'flow-v2.png',
            type: 'file',
            extension: 'png',
            path: '/images/flow-v2.png'
          }
        ]
      }
    ]
  }
];
