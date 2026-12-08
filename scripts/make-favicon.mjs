/**
 * Builds app/favicon.ico from app/icon.svg.
 *
 * Why this exists: /favicon.ico is the path browsers and crawlers ask for
 * without being told to, and Next.js only serves it if the file is there. The
 * SVG alone covers modern browsers, not everything else. Run this again if the
 * mark in app/icon.svg ever changes:
 *
 *   node scripts/make-favicon.mjs
 *
 * The sizes are the three a .ico is expected to carry. Each one is stored as a
 * PNG inside the container, which every reader since Vista understands.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const SIZES = [16, 32, 48];
const svg = readFileSync("app/icon.svg", "utf8");

const browser = await chromium.launch();
const page = await browser.newPage();
const pngs = [];
for (const size of SIZES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;padding:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  pngs.push(await page.locator("svg").screenshot({ omitBackground: true }));
}
await browser.close();

// ICO container: a 6 byte header, then one 16 byte entry per image, then the
// image data. A width or height byte of 0 would mean 256, which we never hit.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(SIZES.length, 4);

let offset = 6 + SIZES.length * 16;
const entries = SIZES.map((size, i) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size, 0);
  entry.writeUInt8(size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngs[i].length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += pngs[i].length;
  return entry;
});

writeFileSync("app/favicon.ico", Buffer.concat([header, ...entries, ...pngs]));
console.log(`app/favicon.ico written, ${SIZES.join(", ")}px, ${offset} bytes.`);
