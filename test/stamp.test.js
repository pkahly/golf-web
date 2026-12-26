import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamp } from '../scripts/stamp.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('index.html references the current asset version', () => {
  assert.equal(html, stamp(html), 'Run: npm run stamp');
});

test('every stylesheet and script URL is versioned', () => {
  const urls = html.match(/(style\.css|src\/\w+\.js)\?v=\w+/g) ?? [];
  assert.deepEqual(urls.map((url) => url.split('?')[0]).sort(),
    ['src/ai.js', 'src/game.js', 'src/ui.js', 'style.css']);
});
