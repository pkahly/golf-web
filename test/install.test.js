import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = '/golf-web/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

/** Serves the project under a subdirectory, as GitHub Pages does. */
async function serve(t) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = pathname.slice(BASE.length) || 'index.html';
    try {
      if (!pathname.startsWith(BASE)) throw new Error('outside the site');
      const body = read(file);
      response.writeHead(200, { 'Content-Type': TYPES[file.split('.').at(-1)] }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://localhost:${server.address().port}${BASE}`;
}

test('Chrome accepts the page as an installable standalone app', async (t) => {
  const url = await serve(t);
  // Installing needs a regular profile and the full browser, not the headless shell.
  const context = await chromium.launchPersistentContext('', { channel: 'chromium' });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(url);
  const session = await context.newCDPSession(page);
  const { url: manifestUrl, data, errors } = await session.send('Page.getAppManifest');
  assert.equal(manifestUrl, `${url}manifest.webmanifest`);
  assert.deepEqual(errors, []);
  const manifest = JSON.parse(data);
  assert.equal(manifest.display, 'standalone');
  assert.equal(new URL(manifest.start_url, manifestUrl).href, url);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
});

test('icons are PNGs of the declared sizes', () => {
  const { icons } = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(icons.map(({ sizes }) => sizes), ['192x192', '512x512']);
  const [, appleIcon] = read('index.html').toString().match(/rel="apple-touch-icon" href="([^"]+)"/);
  for (const { src, sizes } of [...icons, { src: appleIcon, sizes: '180x180' }]) {
    const png = read(src);
    assert.equal(png.toString('latin1', 1, 4), 'PNG');
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});
