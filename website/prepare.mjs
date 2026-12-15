// Writes home.md, the site's home page, from the README, so there is only one text to maintain.
// It drops what the site already shows elsewhere and shortens the API headings.
import { readFile, writeFile } from 'node:fs/promises';

const readme = (await readFile(new URL('../README.md', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');

const SKIP = new Set(['Releases', 'Contributing', 'License']);
const home = readme
  .split(/^(?=## )/m)
  .filter((section) => !SKIP.has(section.match(/^## (.+)/)?.[1]))
  .join('')
  // Badges and the links line: the toolbar has them.
  .replace(/^(\[!\[|!\[).*\n/gm, '')
  .replace(/^\*\*\[Documentation\].*\n/m, '')
  // "### nextDue(rule, { … })" → a short heading, with the signature below it.
  .replace(/^### (\w+)(\(.*\))$/gm, '### $1\n\n```ts\n$1$2\n```')
  .replace(/\n{3,}/g, '\n\n');

await writeFile(new URL('home.md', import.meta.url), home);
