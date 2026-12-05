// Builds the Mini App: bundles the TypeScript into one app.js and copies the page and styles into web/dist.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('web/dist', { recursive: true });
await build({
  entryPoints: ['web/src/entry.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  outfile: 'web/dist/app.js',
  logLevel: 'warning',
});
copyFileSync('web/index.html', 'web/dist/index.html');
copyFileSync('web/styles.css', 'web/dist/styles.css');
console.log('web/dist ready');
