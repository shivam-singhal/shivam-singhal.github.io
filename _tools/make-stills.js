#!/usr/bin/env node
/*
 * Regenerates assets/scenes/boat-{night,twilight,day}.png: the homepage scene
 * at its default weather for each time of day, shown before the scene script
 * loads (the twilight one also to visitors without JavaScript). Run it after
 * changing assets/scenes/scenes.js.
 *
 *   bundle exec jekyll build        # builds the site into _site/
 *   node _tools/make-stills.js      # needs Playwright: npm i -g playwright
 *
 * It serves _site/ locally and opens the homepage in headless Chromium at
 * 1440 x 900, where the scene is 240 x 150 pixels, then asks the scene code to
 * draw its first frame. (Folders starting with "_" are not published by Jekyll.)
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..'), site = path.join(repo, '_site');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

if (!fs.existsSync(path.join(site, 'index.html'))) { console.error('No _site/ found. Run `bundle exec jekyll build` first.'); process.exit(1); }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(site, p);
  if (!f.startsWith(site) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

server.listen(0, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.__seaStill);
    for (const [name, time] of [['night', 0], ['twilight', 0.5], ['day', 1]]) {
      const data = await page.evaluate(t => window.__seaStill(t), time);
      const out = path.join(repo, `assets/scenes/boat-${name}.png`);
      fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
      console.log(`wrote ${path.relative(repo, out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
    server.close();
  }
});
