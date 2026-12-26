import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

/** Sets the asset version in the page's HTML to a hash of the styles and scripts. */
export function stamp(html) {
  const files = ['style.css', ...readdirSync(new URL('src/', root)).sort().map((name) => `src/${name}`)];
  const hash = createHash('sha256');
  for (const file of files) hash.update(readFileSync(new URL(file, root)));
  return html.replaceAll(/\?v=\w+/g, `?v=${hash.digest('hex').slice(0, 10)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = new URL('index.html', root);
  writeFileSync(page, stamp(readFileSync(page, 'utf8')));
}
