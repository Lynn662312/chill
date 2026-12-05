// Usage: node tools/shot.mjs <url> <out.png> [width] [height] [waitSelector] [script] [settleMs]
// `script` runs in the page after load (e.g. "office.setCameraMode('overview')").
import { launch } from './browser.mjs';
const [url, out, w = 1400, h = 900, wait = 'body[data-ready]', script = '', settle = 1500] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver|GPU stall|404/.test(m.text())) console.log('[console]', m.type(), m.text()); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(url);
await page.waitForSelector(wait, { timeout: 240000 });
if (script) { await page.evaluate(script); }
await page.waitForTimeout(+settle);
await page.screenshot({ path: out });
await browser.close();
console.log('saved', out);
