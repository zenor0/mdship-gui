import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { defineConfig, loadEnv, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PDFJS_ASSET_PREFIX = '/pdfjs-assets';
const PDFJS_DIST_ROOT = path.resolve(__dirname, 'node_modules/pdfjs-dist');
const PDFJS_ASSET_DIRECTORIES = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;
const PDFJS_MIME_TYPES: Record<string, string> = {
  '.bcmap': 'application/octet-stream',
  '.icc': 'application/octet-stream',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

const isWithinRoot = (candidate: string, root: string): boolean =>
  candidate === root || candidate.startsWith(`${root}${path.sep}`);

const resolvePdfJsAssetPath = (requestPath: string): string | null => {
  const normalized = decodeURIComponent(requestPath).replace(/\\/g, '/');
  if (!normalized.startsWith(`${PDFJS_ASSET_PREFIX}/`)) {
    return null;
  }

  const relativePath = normalized.slice(PDFJS_ASSET_PREFIX.length + 1);
  const [directory, ...segments] = relativePath.split('/').filter(Boolean);
  if (!directory || segments.length === 0) {
    return null;
  }

  if (!PDFJS_ASSET_DIRECTORIES.includes(directory as (typeof PDFJS_ASSET_DIRECTORIES)[number])) {
    return null;
  }

  const sourceRoot = path.join(PDFJS_DIST_ROOT, directory);
  const candidate = path.resolve(sourceRoot, ...segments);
  if (!isWithinRoot(candidate, sourceRoot)) {
    return null;
  }

  return candidate;
};

const pdfJsAssetsPlugin = (): Plugin => {
  let resolvedConfig: ResolvedConfig | null = null;

  return {
    name: 'pdfjs-assets',
    configResolved(config) {
      resolvedConfig = config;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestPath = (req.url || '').split('?')[0];
        if (!requestPath.startsWith(PDFJS_ASSET_PREFIX)) {
          next();
          return;
        }

        const absolutePath = resolvePdfJsAssetPath(requestPath);
        if (!absolutePath) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        try {
          const stats = await fsPromises.stat(absolutePath);
          if (!stats.isFile()) {
            res.statusCode = 404;
            res.end('Not found');
            return;
          }

          const extension = path.extname(absolutePath).toLowerCase();
          res.setHeader('Content-Type', PDFJS_MIME_TYPES[extension] || 'application/octet-stream');
          fs.createReadStream(absolutePath).pipe(res);
        } catch {
          res.statusCode = 404;
          res.end('Not found');
        }
      });
    },
    async closeBundle() {
      if (!resolvedConfig || resolvedConfig.command !== 'build') {
        return;
      }

      const outputRoot = path.resolve(
        resolvedConfig.root,
        resolvedConfig.build.outDir,
        PDFJS_ASSET_PREFIX.replace(/^\/+/, ''),
      );

      await Promise.all(
        PDFJS_ASSET_DIRECTORIES.map((directory) =>
          fsPromises.cp(
            path.join(PDFJS_DIST_ROOT, directory),
            path.join(outputRoot, directory),
            { recursive: true, force: true },
          ),
        ),
      );
    },
  };
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), pdfJsAssetsPlugin()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, 'src'),
        }
      }
    };
});
