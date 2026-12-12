// Prints every line the bot and the app say, English beside Persian, as a Markdown table (for the copy sheet).
// Usage: node scripts/copy-sheet.mjs > copy.md
import { build } from 'esbuild';

const out = await build({ entryPoints: ['shared/i18n.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
const { MESSAGES } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
console.log('| key | English | فارسی |\n|---|---|---|');
for (const key of Object.keys(MESSAGES.en)) console.log(`| ${key} | ${cell(MESSAGES.en[key])} | ${cell(MESSAGES.fa[key])} |`);
