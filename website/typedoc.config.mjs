// typedoc.json plus the library's version. TypeDoc would read it from website/package.json, which has none.
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export default {
  extends: ['./typedoc.json'],
  name: `duedates - v${version}`,
};
