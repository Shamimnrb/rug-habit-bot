// Builds the Mini App into ONE page (web/dist/app.html): the TypeScript is bundled into plain JavaScript
// and placed, with the styles, inside the HTML. The Worker carries this page with it and serves it itself.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('web/dist', { recursive: true });
const out = await build({
  entryPoints: ['web/src/entry.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  logLevel: 'warning',
});
// "</" inside a script or style would end the tag early, so it is escaped.
const js = out.outputFiles[0].text.replace(/<\//g, '<\\/');
const css = readFileSync('web/styles.css', 'utf8').replace(/<\//g, '<\\/');
const html = readFileSync('web/index.html', 'utf8')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${css}</style>`)
  .replace('<script src="app.js"></script>', () => `<script>${js}</script>`);
if (html.includes('src="app.js"') || html.includes('href="styles.css"')) throw new Error('index.html placeholders not found');
writeFileSync('web/dist/app.html', html);
console.log(`web/dist/app.html ready (${Math.round(html.length / 1024)} KB)`);
