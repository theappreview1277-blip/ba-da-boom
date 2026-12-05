// Writes build/icon.svg, a 512 px build/icon.png and build/icon.ico (every Windows size,
// each drawn at its own size so the small ones stay crisp) from the logo in
// src/ui/Logo.tsx. The app, the installer and the plugin all use these.
// Uses the Chromium that Playwright drives.
import { rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];

const out = await build({ entryPoints: ['src/ui/Logo.tsx'], bundle: true, format: 'esm', write: false, platform: 'node', jsx: 'automatic', external: ['react', 'react/jsx-runtime'] });
// Load the bundle from a file inside the project, so it can find react.
const tmp = 'build/.logo.mjs';
writeFileSync(tmp, out.outputFiles[0].text);
const mod = await import(`../${tmp}`);
rmSync(tmp);
writeFileSync('build/icon.svg', mod.logoSvg());

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
const render = async (size) => {
  await page.setContent(`<html><body style="margin:0;background:transparent">${mod.logoSvg(size)}</body></html>`);
  return page.locator('svg').screenshot({ omitBackground: true });
};
writeFileSync('build/icon.png', await render(512));
const pngs = [];
for (const size of ICO_SIZES) pngs.push(await render(size));
await browser.close();

// An .ico is a small directory followed by the images; PNG images are fine for every size.
const header = Buffer.alloc(6 + 16 * pngs.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach((png, i) => {
  const e = 6 + 16 * i;
  const size = ICO_SIZES[i];
  header.writeUInt8(size === 256 ? 0 : size, e);
  header.writeUInt8(size === 256 ? 0 : size, e + 1);
  header.writeUInt16LE(1, e + 4); // colour planes
  header.writeUInt16LE(32, e + 6); // bits per pixel
  header.writeUInt32LE(png.length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
writeFileSync('build/icon.ico', Buffer.concat([header, ...pngs]));
console.log(`build/icon.svg, build/icon.png (512 px) and build/icon.ico (${ICO_SIZES.join(', ')} px) written`);
