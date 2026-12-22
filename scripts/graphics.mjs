// Renders the README's graphics, drawn in assets/readme/readme.html, to
// assets/readme/<name>-<light|dark>.png. Needs a Chromium browser:
// CHROME_PATH, or an installed Chrome

import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { ROOT } from "./lib/catalog.mjs";

const DIR = path.join(ROOT, "assets", "readme");

// Sizes in CSS pixels, drawn at 2x but for the cover, which is already
// bigger than it's shown. Corners are transparent, for GitHub's light and
// dark pages
const GRAPHICS = [
  { name: "cover", width: 1280, height: 640, scale: 1 },
  { name: "browse", width: 200, height: 48, scale: 2 },
  { name: "json", width: 184, height: 48, scale: 2 },
  { name: "explained", width: 880, height: 488, scale: 2 },
];

const executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
try {
  await Promise.all(GRAPHICS.flatMap(({ name, width, height, scale }) => ["light", "dark"].map(async (theme) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await page.goto(`${pathToFileURL(path.join(DIR, "readme.html")).href}#${name}-${theme}`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(DIR, `${name}-${theme}.png`), omitBackground: true });
    console.log(`assets/readme/${name}-${theme}.png`);
  })));
} finally {
  await browser.close();
}
