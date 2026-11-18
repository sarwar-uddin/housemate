// Renders scripts/icon.svg to the PNG icons the PWA needs, using Playwright's
// Chromium (already installed for tests), so no image library is required.
// Run: pnpm icons
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const svg = readFileSync("scripts/icon.svg", "utf8");
// Maskable icons get cropped to a circle by Android: keep the mark inside the
// central 80% "safe zone" on a full-bleed background.
const maskable = svg
  .replace('rx="112"', 'rx="0"')
  .replace("<g ", '<g transform="translate(51.2 51.2) scale(0.8)" ');

const outputs: [string, string, number][] = [
  ["public/icons/icon-192.png", svg, 192],
  ["public/icons/icon-512.png", svg, 512],
  ["public/icons/maskable-512.png", maskable, 512],
  ["src/app/apple-icon.png", maskable, 180],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [path, source, size] of outputs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${source.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  writeFileSync(
    path,
    await page.locator("svg").screenshot({ omitBackground: true }),
  );
  console.log(`wrote ${path}`);
}
writeFileSync("src/app/icon.svg", svg);
console.log("wrote src/app/icon.svg");
await browser.close();
