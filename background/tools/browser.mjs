// Launches Chromium for screenshots/smoke tests. Falls back to any locally
// installed Playwright Chromium when the pinned revision is not installed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

export function mockVoiceOutage(page) {
  return page.route('**/api/speech/*', route => route.fulfill({ status: 503, contentType: 'application/json',
    body: JSON.stringify({ error: 'Use browser speech for this line.' }) }));
}

function findLocalChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), 'AppData/Local/ms-playwright');
  if (!fs.existsSync(root)) return undefined;
  const dirs = fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().reverse();
  for (const d of dirs) {
    for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const p = path.join(root, d, rel);
      if (fs.existsSync(p)) return p;
    }
  }
}

export async function launch() {
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try { return await chromium.launch({ args }); }
  catch { return chromium.launch({ args, executablePath: process.env.CHROME_PATH || findLocalChromium() }); }
}
