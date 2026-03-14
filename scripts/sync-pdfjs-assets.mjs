import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const sourceRoot = path.join(projectRoot, 'node_modules', 'pdfjs-dist');
const targetRoot = path.join(projectRoot, 'public', 'pdfjs-assets');
const directories = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

await fs.mkdir(targetRoot, { recursive: true });

await Promise.all(
  directories.map((directory) =>
    fs.cp(path.join(sourceRoot, directory), path.join(targetRoot, directory), {
      recursive: true,
      force: true,
    }),
  ),
);
