#!/usr/bin/env node
/*
 * Regenerates assets/scenes/<scene>.png: the first frame of each homepage
 * scene, shown before the animation script loads (and to visitors without
 * JavaScript). Run it after changing anything in assets/scenes/scenes.js.
 *
 *   bundle exec jekyll build        # builds the site into _site/
 *   node _tools/make-stills.js      # needs Playwright: npm i -g playwright
 *
 * It serves _site/ locally, opens the homepage in headless Chromium, and asks
 * the scene code itself to draw each first frame, so the stills always match.
 * (Folders starting with "_" are not published by Jekyll.)
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..'), site = path.join(repo, '_site');
const SCENES = ['swell', 'boat', 'squall', 'light', 'tempest'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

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
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__sceneStill && document.fonts.status === 'loaded');
    await page.evaluate(() => document.fonts.load('8px Silkscreen'));
    await page.waitForTimeout(300);
    for (const id of SCENES) {
      const data = await page.evaluate(id => window.__sceneStill(id), id);
      const out = path.join(repo, 'assets/scenes', id + '.png');
      fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
      console.log(`wrote ${path.relative(repo, out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
    }
  } finally {
    await browser.close();
    server.close();
  }
});
