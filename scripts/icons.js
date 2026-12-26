import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

/** Renders icon.svg to the PNG sizes that phones use. */
const icons = new URL('../assets/icons/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', icons), 'utf8');
const browser = await chromium.launch();
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg}`);
  await page.screenshot({ path: fileURLToPath(new URL(`icon-${size}.png`, icons)) });
}
await browser.close();
