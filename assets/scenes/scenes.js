/*
 * Homepage art: four pixel-art sea scenes, each drawable as pixels or as
 * colored characters, shown either full page or framed under the text.
 *
 * The page HTML already shows a still image of a scene (a PNG in this folder).
 * In the framed layout that still is exactly frame one of the animation, so the
 * handoff is invisible. Full page, scenes re-compose for the screen's shape, so
 * the cropped still is shown first and the live scene fades in over it. If this
 * script never runs, the still and the text remain.
 *
 * Every scene draws into one pixel buffer. Framed it is 240 x 150; full page it
 * is sized to the screen with pixels around 140 to the shorter side, and every
 * scene places its horizon, land and text as fractions of that size. In
 * "characters" mode the buffer is read back in 3 x 5 pixel cells and each cell
 * becomes one colored character on a dark background.
 *
 * To regenerate the still images after changing a scene: see _tools/make-stills.js.
 */
(() => {
  'use strict';
  const root = document.getElementById('scene');
  if (!root) return;
  const html = document.documentElement, wrap = root.parentElement;

  const CW = 3, CH = 5;                 // character cell, in scene pixels
  let W = 240, H = 150, COLS = 80, ROWS = 30, S = 3; // scene size, grid size, CSS px per scene pixel

  // ---------- helpers ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgb = h => { const n = parseInt(h.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255)) >>> 0; };
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => B4[((y & 3) << 2) | (x & 3)];
  function ramp(a, v, x, y) { // ordered-dither a 0..1 value across a color ramp
    if (v <= 0) return a[0];
    if (v >= 1) return a[a.length - 1];
    const f = v * (a.length - 1); let i = f | 0;
    if (f - i > bay(x, y)) i++;
    return a[i];
  }
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const store = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v); } catch (e) { v = null; } return v; };
  const starCount = n => Math.round(n * (W * H) / 36000); // keep star density the same at any size

  // ---------- the homepage text, read from the page so index.md stays the one source ----------
  const intro = document.querySelector('.intro');
  const PARAS = intro ? [...intro.querySelectorAll('p')].map(p => {
    const text = p.textContent.replace(/\s+/g, ' ').trim(), em = p.querySelector('em');
    return { text, italic: !!em && em.textContent.trim() === text, links: [...p.querySelectorAll('a')].map(a => ({ word: a.textContent.trim(), href: a.getAttribute('href') })) };
  }).filter(p => p.text) : [];
  function linkify(p, text) {
    let out = esc(text);
    for (const l of p.links) out = out.replace(new RegExp('(^|[^\\w>])(' + l.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\w<])'), (m, pre, w) => `${pre}<a href="${esc(l.href)}">${w}</a>`);
    return out;
  }
  const showIntro = v => intro && intro.classList.toggle('sr-only', !v);

  // ---------- stage: an inner box exactly W*S x H*S holding both canvases and the text layers ----------
  const still = root.querySelector('.scene-still');
  const inner = document.createElement('div'); inner.className = 'scene-inner';
  const pix = document.createElement('canvas'); pix.className = 'scene-pixels';
  const chr = document.createElement('canvas'); chr.className = 'scene-chars'; chr.hidden = true;
  const flow = document.createElement('div'); flow.className = 'scene-flow'; flow.setAttribute('aria-hidden', 'true');
  const hot = document.createElement('div'); hot.className = 'scene-hot';
  inner.append(pix, chr, flow, hot);
  root.append(inner);
  const pctx = pix.getContext('2d'), cctx = chr.getContext('2d');
  let image, buf;
  function setResolution(w, h) {
    W = w; H = h; COLS = W / CW; ROWS = H / CH;
    pix.width = W; pix.height = H;
    image = pctx.createImageData(W, H); buf = new Uint32Array(image.data.buffer);
    for (const k in made) delete made[k]; // scenes are composed for a size, so rebuild them
  }

  // ---------- 1 · NIGHT SWELL ----------
  function makeSwell() {
    const HY = Math.round(H * 0.48);
    const SKY = ['#070b18', '#0b1225', '#121b34', '#1a2743', '#253753', '#364b66'].map(rgb);
    const SEA = ['#050a14', '#08111e', '#0d1a2b', '#132639', '#1c3549', '#2a495d', '#3e6275'].map(rgb);
    const MOON = rgb('#f2eed6'), MOONS = rgb('#c4c0a3'), STAR = rgb('#e4ecf1'), STARD = rgb('#677f9a');
    const GL = rgb('#f4f0d8'), GL2 = rgb('#a3b9b8'), FOAM = rgb('#6f909b'), HOR = rgb('#4a6476');
    const CR = [[-3, -2, 2], [2, 3, 1.6], [3, -4, 1.1], [-4, 3, 1]];
    const r = mulberry32(11);
    const stars = Array.from({ length: starCount(85) }, () => ({ x: (r() * W) | 0, y: (r() * (HY - 4)) | 0, p: r() * 6.283, s: 0.6 + r() * 2.2, b: r() }));
    const MX = Math.round(W * 0.74), MY = Math.round(HY * 0.36);
    let mx, my, tx, ty;
    const reset = () => { mx = tx = MX; my = ty = MY; };
    reset();
    function render(t) {
      mx += (tx - mx) * 0.07; my += (ty - my) * 0.07;
      for (let y = 0; y < HY; y++) {
        const base = 0.04 + 0.8 * Math.pow(y / HY, 1.7);
        for (let x = 0; x < W; x++) {
          const dx = x - mx, dy = (y - my) * 1.15, d = Math.sqrt(dx * dx + dy * dy);
          buf[y * W + x] = ramp(SKY, base + (d < 64 ? Math.pow(1 - d / 64, 2) * 0.5 : 0), x, y);
        }
      }
      for (const s of stars) {
        const dx = s.x - mx, dy = s.y - my;
        if (dx * dx + dy * dy < 400) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * s.s + s.p), i = s.y * W + s.x;
        if (s.b > 0.94 && tw > 0.8) {
          buf[i] = STAR;
          if (s.x > 0) buf[i - 1] = STARD; if (s.x < W - 1) buf[i + 1] = STARD;
          if (s.y > 0) buf[i - W] = STARD; if (s.y < HY - 1) buf[i + W] = STARD;
        } else if (tw > 0.72) buf[i] = s.b > 0.5 ? STAR : STARD;
        else if (tw > 0.35 && s.b > 0.3) buf[i] = STARD;
      }
      const cx = Math.round(mx), cy = Math.round(my);
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
        const q = dx * dx + dy * dy; if (q > 78) continue;
        const x = cx + dx, y = cy + dy; if (x < 0 || x >= W || y < 0 || y >= HY) continue;
        let c = MOON;
        if (q > 52 && (dx < 0 || dy > 0) && bay(x, y) > 0.4) c = MOONS;
        for (const k of CR) { const ex = dx - k[0], ey = dy - k[1]; if (ex * ex + ey * ey <= k[2] * k[2]) c = MOONS; }
        buf[y * W + x] = c;
      }
      for (let x = 0; x < W; x++) buf[HY * W + x] = Math.abs(x - mx) < 5 ? GL : HOR;
      for (let y = HY + 1; y < H; y++) {
        const dep = (y - HY) / (H - HY), z = 1 / (dep + 0.03), sp = dep * W * 0.45 + 6;
        const pw = 2 + dep * 40 * (0.7 + 0.6 * my / HY);
        for (let x = 0; x < W; x++) {
          const u = (x - W / 2) / sp;
          const h = 0.62 * Math.sin(z * 1.6 + t * 1.25 + 0.9 * Math.sin(u * 1.2 + t * 0.25))
                  + 0.34 * Math.sin(u * 4.2 + z * 0.8 - t * 0.6)
                  + 0.22 * Math.sin(u * 9.5 - z * 2.1 + t * 2.2) * Math.min(1, dep * 2.5);
          let c = ramp(SEA, 0.14 + 0.5 * Math.pow(1 - dep, 2.2) + 0.3 * h * (0.35 + 0.65 * dep), x, y);
          if (h > 1.02 && dep > 0.2 && dep < 0.7 && Math.sin(x * 1.3 + y * 2.1 - t) > 0.3) c = FOAM; // thin crest streaks, mid-distance only
          const a = Math.abs(x - mx) / pw;
          if (a < 1) { // moonlight path: short glittering dashes, wider near the viewer
            const n = Math.sin(x * (0.9 - dep * 0.45) + 1.8 * Math.sin(y * 1.3 + t * 1.4) + t * 1.9) * Math.sin(y * 2.3 - t * 1.2 + x * 0.12);
            const thr = 0.12 + a * a * 0.75 + (h < -0.3 ? 0.25 : 0);
            if (n > thr + 0.32) c = GL; else if (n > thr) c = GL2;
          }
          buf[y * W + x] = c;
        }
      }
    }
    return {
      T0: 0, render, reset, ink: '#04070e', charGain: 3.2, charFloor: 0.06,
      charRamp: r => (r * CH > HY ? ' .-~~=*#@' : " .':+*#@"), // waves below the horizon, stars above
      point(x, y) { tx = clamp(x, 14, W - 14); ty = clamp(y, 11, HY - 14); },
    };
  }

  // ---------- 2 · THE LITTLE BOAT ----------
  function makeBoat() {
    const HZ = Math.round(H * 0.44), BASE = H * 2 / 3, BX = Math.round(W * 0.49), DRIFT = W * 0.26;
    const SKY = ['#0b1124', '#111932', '#1a2642', '#263551', '#38485e', '#56636c', '#7a8172'].map(rgb);
    const FAR = ['#14243a', '#1b3046', '#243d52', '#304d60', '#426171'].map(rgb);
    const SEA = ['#050d18', '#0a1726', '#102336', '#173146', '#214359', '#2f586d', '#447384'].map(rgb);
    const FOAM = rgb('#bdd5d4'), CREST = rgb('#78a0a8'), STAR = rgb('#dfe7ee'), STARD = rgb('#5d7590');
    const HULL = rgb('#4f3224'), HULLD = rgb('#2e1c14'), TRIM = rgb('#cdb68b'), MAST = rgb('#2a1c15');
    const SAIL = rgb('#e6ddc4'), SAILS = rgb('#b1a990'), STAY = rgb('#56483c'), CABIN = rgb('#6d4c37');
    const WIN = rgb('#ffcf6a'), LAMP = rgb('#fff1c4'), WARM = rgb('#c99a50'), WARM2 = rgb('#7f6a4c');
    const T0 = 14.24;
    const surf = (x, t) => BASE + 11 * Math.sin(x * 0.03 - t * 0.8) + 3.5 * Math.sin(x * 0.09 + t * 1.4 + 1) + 1.2 * Math.sin(x * 0.27 - t * 2.3);
    const r = mulberry32(5);
    const stars = Array.from({ length: starCount(40) }, () => ({ x: (r() * W) | 0, y: (r() * H * 0.267) | 0, p: r() * 6.283, s: 0.5 + r() * 1.8, b: r() }));
    const ext0 = new Int16Array(H), ext1 = new Int16Array(H); // the boat's left/right edge on each pixel row
    const charSkip = new Uint8Array(COLS * ROWS);
    let bx, tx;
    const reset = () => { bx = BX; tx = null; };
    reset();

    function sprite(lx, ly) {
      if (lx === 0 && ly === -35) return LAMP;
      if (lx === 0 && ly >= -34 && ly <= -4) return MAST;
      if (ly === -8 && lx >= -12 && lx <= -1) return MAST;
      if (ly >= -6 && ly <= -4 && lx >= -7 && lx <= -2) return ly === -5 && (lx === -6 || lx === -4) ? WIN : CABIN;
      if (ly >= -32 && ly <= -9 && lx < 0) { const e = 1 + Math.round((ly + 32) / 23 * 11); if (lx >= -e) return lx < -e * 0.72 ? SAILS : SAIL; }
      if (ly >= -31 && ly <= -6 && lx > 0) { const e = Math.round((ly + 31) / 25 * 9); if (lx <= e) return lx > e * 0.6 ? SAILS : SAIL; }
      if (ly >= -33 && ly <= -5 && lx > 0 && lx === Math.round((ly + 34) / 30 * 11)) return STAY;
      if (ly === -4 && lx >= 9 && lx <= 11) return TRIM;
      if (ly >= -3 && ly <= 1) { const hw = [11, 10, 9, 8, 6][ly + 3]; if (lx >= -hw + (ly >= 0 ? 1 : 0) && lx <= hw) return ly === -3 ? TRIM : ly >= 0 ? HULLD : HULL; }
      return 0;
    }

    function render(t) {
      bx += ((tx != null ? tx : BX + DRIFT * Math.sin((t - T0) * 0.16)) - bx) * 0.015;
      for (let y = 0; y < HZ; y++) { const v = 0.05 + 0.95 * Math.pow(y / HZ, 1.6); for (let x = 0; x < W; x++) buf[y * W + x] = ramp(SKY, v, x, y); }
      for (const s of stars) { const tw = 0.5 + 0.5 * Math.sin(t * s.s + s.p); if (tw > 0.6) buf[s.y * W + s.x] = s.b > 0.6 && tw > 0.85 ? STAR : STARD; }
      for (let y = HZ; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0.78 - (y - HZ) / 40 * 0.6;
        if (Math.sin(x * 0.45 + y * 2.7 + t * 1.6) + Math.sin(x * 0.13 - t * 0.7) > 1.55) v += 0.25;
        buf[y * W + x] = ramp(FAR, v, x, y);
      }
      // the boat, sampled through an inverse rotation so a tilted sprite has no holes
      ext0.fill(9999); ext1.fill(-1);
      const by = surf(bx, t) + 0.5;
      const ang = Math.atan((surf(bx + 6, t) - surf(bx - 6, t)) / 12) * 0.9, cs = Math.cos(ang), sn = Math.sin(ang);
      for (let sy = Math.max(0, Math.floor(by - 42)); sy <= Math.min(H - 1, Math.ceil(by + 5)); sy++) {
        for (let sx = Math.max(0, Math.floor(bx - 30)); sx <= Math.min(W - 1, Math.ceil(bx + 30)); sx++) {
          const dx = sx - bx, dy = sy - by;
          const c = sprite(Math.round(dx * cs + dy * sn), Math.round(-dx * sn + dy * cs));
          if (c) { buf[sy * W + sx] = c; if (sx < ext0[sy]) ext0[sy] = sx; if (sx > ext1[sy]) ext1[sy] = sx; }
        }
      }
      // the swell in front, drawn over the hull's lower edge
      for (let x = 0; x < W; x++) {
        const s = surf(x, t), y0 = Math.ceil(s), ds = surf(x + 1, t) - surf(x - 1, t);
        for (let y = Math.max(y0, 0); y < H; y++) {
          let v = 0.9 - Math.min(1, (y - s) / 42) * 0.85;
          if (Math.sin(x * 0.21 + y * 0.8 - t * 1.1) + Math.sin(x * 0.07 - y * 0.3 + t * 0.5) > 1.6) v += 0.12;
          let c = ramp(SEA, v, x, y);
          if (y === y0) c = s < BASE - 4 && Math.abs(ds) < 0.5 ? FOAM : CREST;
          else if (y === y0 + 1 && s < BASE - 7 && bay(x, y) > 0.5) c = FOAM;
          buf[y * W + x] = c;
        }
      }
      const ft = Math.floor(t * 8);
      for (let k = 0; k < 7; k++) {
        if (hash(k, ft, 3) < 0.35) continue;
        const x = Math.round(bx - 5 + (hash(k, ft, 9) - 0.5) * 9), y = Math.round(surf(x, t) + 2 + k * 1.4);
        if (x >= 0 && x < W && y < H) buf[y * W + x] = k < 3 ? WARM : WARM2;
      }
      layoutText();
    }

    // ---- text that flows around the sail, laid out with Pretext ----
    let PT = null, loading = null, prepCache = {}, lastKey = '', textH = 0;
    const FONT = '"Times New Roman", Times, serif';
    function prepFor(px) {
      if (!prepCache[px]) prepCache[px] = PARAS.map(p => PT.prepareWithSegments(p.text, `${p.italic ? 'italic ' : ''}${px}px ${FONT}`));
      return prepCache[px];
    }
    function layoutText() {
      if (!PT) return;
      const sw = W * S, sh = H * S;
      const vw = Math.min(sw, wrap.clientWidth || sw);     // the visible width (full page crops a few pixels)
      const small = vw < 520, px = small ? 15 : 17, lh = Math.round(px * 1.45), gap = Math.round(lh * 0.4);
      const colW = small ? vw - 2 * Math.max(16, Math.round(vw * 0.07)) : Math.min(400, vw * 0.6);
      const L = Math.round((sw - colW) / 2), R = L + colW, pad = Math.round(px * 0.8);
      // Sit the text just above where the sail reaches on a crest, so the sail
      // pushes into its last lines each time the boat rides up.
      const crestTop = (BASE - 14.7 - 35) * S;
      if (!textH) textH = lh * 4.5;
      let y = Math.round(clamp(crestTop + lh * 2.8 - textH, sh * 0.07, sh * 0.6));
      const y0 = y, prep = prepFor(px), out = [];
      let pi = 0, cur, guard = 0;
      while (pi < PARAS.length && guard++ < 80) {
        const r0 = Math.max(0, Math.floor(y / S)), r1 = Math.min(H - 1, Math.floor((y + lh) / S));
        let o0 = 9999, o1 = -1;
        for (let rr = r0; rr <= r1; rr++) if (ext1[rr] >= 0) { if (ext0[rr] < o0) o0 = ext0[rr]; if (ext1[rr] > o1) o1 = ext1[rr]; }
        let segs = [[L, R]];
        if (o1 >= 0) { const a = o0 * S - pad, b = (o1 + 1) * S + pad; segs = []; if (a - L >= 48) segs.push([L, a]); if (R - b >= 48) segs.push([b, R]); }
        let placed = 0, ended = false;
        for (const [s0, s1] of segs) {
          const line = PT.layoutNextLine(prep[pi], s1 - s0, cur);
          if (!line) { ended = true; break; }
          out.push({ x: Math.round(s0), y, w: line.width, text: line.text, pi });
          cur = line.end; placed++;
        }
        if (ended) { pi++; cur = undefined; y += gap; if (!placed) continue; }
        y += lh;
      }
      if (!out.length) return;
      textH = 0.8 * textH + 0.2 * (y - y0); // smoothed, so the block doesn't jump as lines rewrap
      // in character mode, clear the cells behind each line so the words stay readable
      charSkip.fill(0);
      const cwPx = sw / COLS, chPx = sh / ROWS;
      for (const o of out) {
        const r0 = Math.floor(o.y / chPx), r1 = Math.min(ROWS - 1, Math.floor((o.y + lh) / chPx - 0.01));
        const c0 = Math.max(0, Math.floor(o.x / cwPx) - 1), c1 = Math.min(COLS - 1, Math.ceil((o.x + o.w) / cwPx));
        for (let rr = Math.max(0, r0); rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) charSkip[rr * COLS + cc] = 1;
      }
      const key = px + '|' + out.map(o => o.x + ',' + o.y + ',' + o.text).join('|');
      if (key === lastKey) return;
      lastKey = key;
      flow.innerHTML = out.map(o => {
        const p = PARAS[o.pi];
        return `<span class="ln${p.italic ? ' it' : ''}" style="left:${o.x}px;top:${o.y}px;font-size:${px}px;line-height:${lh}px">${linkify(p, o.text)}</span>`;
      }).join('');
    }
    const api = {
      T0, render, reset, ink: '#04080f', charGain: 1.5, charFloor: 0.07,
      get charSkip() { return PT ? charSkip : null; },
      point(x) { tx = clamp(x, 24, W - 24); }, leave() { tx = null; },
      relayout() { lastKey = ''; textH = 0; layoutText(); },
      // Until Pretext is ready (or if it fails) the text stays where it is on the page.
      activate() {
        if (PT) { showIntro(false); lastKey = ''; return; }
        showIntro(true);
        loading = loading || import('/assets/vendor/pretext/layout.js').then(m => { PT = m; }, e => { console.warn('Pretext did not load; the text stays as it is.', e); });
        return loading.then(() => { if (PT && active === api) { showIntro(false); lastKey = ''; layoutText(); } });
      },
      deactivate() { flow.innerHTML = ''; lastKey = ''; },
    };
    return api;
  }

  // ---------- 3 · LIGHTHOUSE ----------
  function makeLight() {
    const HY = Math.round(H * 0.573), YB = Math.round(H * 0.453);   // sea level, foot of the tower
    const P = [
      '#080c19', '#0d1427', '#151f37', '#1f2d4a', '#2b3d5d',             // 0-4 sky
      '#060b14', '#0a1424', '#112135', '#1b3147', '#29475f',             // 5-9 sea
      '#0a0c11', '#151920', '#212833', '#333d4a',                        // 10-13 rock
      '#cfd2cc', '#8c908b', '#9c3b36', '#692724', '#fff2c2', '#e8c46e', '#1c2025', // 14-20 tower
      '#dfe7ee', '#5d7390', '#6a7e98', '#fff3cc', '#7c99a5', '#c9d9dd',  // 21-26 stars, text, foam
      '#3c5175', '#516790', '#6c82a6', '#3a5f76', '#53778b',             // 27-31 lit sky / sea
    ];
    const PR = P.map(rgb);
    // what each color becomes when the beam falls on it
    const LIT = [2, 3, 4, 27, 28, 7, 8, 9, 30, 31, 11, 12, 13, 13, 14, 14, 16, 16, 18, 18, 20, 21, 21, 24, 24, 26, 26, 28, 29, 29, 31, 31];
    const idx = new Uint8Array(W * H), litMask = new Uint8Array(W * H), mask = new Uint8Array(W * H);
    const CX = Math.max(16, Math.round(W * 0.158)), TB = YB, TT = YB - 26, Lx = CX, Ly = TT - 5.5;
    const top = new Float32Array(W);
    for (let x = 0; x < W; x++) top[x] = YB + 0.0125 * (x - CX) * (x - CX) + Math.round(1.2 * Math.sin(x * 0.8) + 0.8 * Math.sin(x * 2.1 + 1));
    const edge = new Int16Array(H).fill(-1);
    for (let y = HY; y < H; y++) for (let x = CX; x < W; x++) if (top[x] <= y) edge[y] = x;
    const r = mulberry32(23);
    const stars = Array.from({ length: starCount(70) }, () => ({ x: (r() * W) | 0, y: (r() * (HY - 6)) | 0, p: r() * 6.283, s: 0.5 + r() * 2, b: r() }));
    // Words go to the right of the tower when there's room (wide screens), or in
    // the sky above it (tall, narrow screens). The beam sweeps through them either way.
    const right = W - (CX + 60) >= 120;
    const TX0 = right ? CX + 60 : 8, TMAXW = right ? W - TX0 - 6 : W - 16, TY0 = right ? 13 : 10;
    let textBox = { x: TX0, y: TY0, w: TMAXW, h: 50 };
    let aim = null, pixBoxes = [], charCells = [], charBoxes = [];
    const charSkip = new Uint8Array(COLS * ROWS);

    // pixel mode: words drawn in the 8px pixel font, thresholded to hard pixels
    function buildPixelText() {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.font = '8px Silkscreen'; g.textBaseline = 'top'; g.fillStyle = '#fff';
      const sp = g.measureText(' ').width;
      let y = TY0; pixBoxes = [];
      for (const p of PARAS) {
        let line = [], lw = 0;
        const flush = () => {
          let x = TX0;
          for (const w of line) {
            g.fillText(w, x, y);
            const ww = g.measureText(w).width, l = p.links.find(l => w.replace(/[^\w]/g, '') === l.word);
            if (l) pixBoxes.push({ x: x - 1, y: y - 2, w: ww + 2, h: 11, href: l.href, label: l.word });
            x += ww + sp;
          }
          y += 10; line = []; lw = 0;
        };
        for (const w of p.text.split(' ')) {
          const ww = g.measureText(w).width;
          if (line.length && lw + sp + ww > TMAXW) flush();
          lw += (line.length ? sp : 0) + ww; line.push(w);
        }
        if (line.length) flush();
        y += 4;
      }
      textBox = { x: TX0, y: TY0, w: TMAXW, h: y - TY0 };
      const d = g.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) mask[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    }
    // character mode: the words themselves sit in the grid, one letter per cell
    function buildCharText() {
      const C0 = Math.ceil(TX0 / CW), MAXC = COLS - C0 - 1;
      let row = Math.round(TY0 / CH) + (right ? 0 : 1); charCells = []; charBoxes = []; charSkip.fill(0);
      for (const p of PARAS) {
        const lines = []; let line = '';
        for (const w of p.text.split(' ')) { if (line && (line + ' ' + w).length > MAXC) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
        if (line) lines.push(line);
        for (const ln of lines) {
          for (let i = 0; i < ln.length; i++) { charSkip[row * COLS + C0 + i] = 1; if (ln[i] !== ' ') charCells.push({ c: C0 + i, r: row, ch: ln[i] }); }
          for (const l of p.links) { const at = ln.search(new RegExp('\\b' + l.word + '\\b')); if (at >= 0) charBoxes.push({ x: (C0 + at) * CW, y: row * CH, w: l.word.length * CW, h: CH, href: l.href, label: l.word }); }
          row += 2;
        }
        row += 1;
      }
    }
    function setHot() {
      const boxes = mode === 'chars' ? charBoxes : pixBoxes;
      hot.innerHTML = boxes.map(b => `<a href="${esc(b.href)}" aria-label="${esc(b.label)}" style="left:${b.x / W * 100}%;top:${b.y / H * 100}%;width:${b.w / W * 100}%;height:${b.h / H * 100}%"></a>`).join('');
    }

    function render(t) {
      for (let y = 0; y < HY; y++) { const v = 0.04 + 0.9 * Math.pow(y / HY, 1.8); for (let x = 0; x < W; x++) idx[y * W + x] = ramp([0, 1, 2, 3, 4], v, x, y); }
      for (const s of stars) { const tw = 0.5 + 0.5 * Math.sin(t * s.s + s.p); if (tw > 0.55) idx[s.y * W + s.x] = s.b > 0.55 && tw > 0.8 ? 21 : 22; }
      for (let y = HY; y < H; y++) {
        const dep = (y - HY) / (H - HY);
        for (let x = 0; x < W; x++) {
          let v = 0.55 - dep * 0.45;
          const w = Math.sin(x * (0.3 - dep * 0.18) + y * 1.9 - t * 1.3) + 0.6 * Math.sin(x * 0.11 + t * 0.6 + y * 0.4);
          if (w > 1.15) v += 0.28; else if (w < -1.2) v -= 0.12;
          idx[y * W + x] = ramp([5, 6, 7, 8, 9], v, x, y);
        }
      }
      if (mode !== 'chars') for (let i = 0; i < W * H; i++) if (mask[i]) idx[i] = 23;
      for (let x = 0; x < W; x++) {
        const tp = Math.round(top[x]); if (tp >= H) continue;
        for (let y = Math.max(0, tp); y < H; y++) {
          const e = y - tp;
          let c = e < 1 ? 13 : e < 3 ? 12 : hash(x >> 1, y >> 1, 1) > 0.62 ? 12 : 11;
          if (y > HY + 2 && e > 2) c = hash(x, y, 2) > 0.7 ? 11 : 10;
          idx[y * W + x] = c;
        }
      }
      const ft = Math.floor(t * 5);
      for (let y = HY; y < H; y++) { const ex = edge[y]; if (ex < 0) continue; for (let x = ex + 1; x <= ex + 3 && x < W; x++) if (hash(x, y, ft) > 0.42 + (x - ex) * 0.12) idx[y * W + x] = 25; }
      for (let y = TT; y <= TB; y++) {
        const hw = Math.round(2.5 + (y - TT) / (TB - TT) * 1.8), red = Math.floor((y - TT) / 5) % 2 === 0;
        for (let x = CX - hw; x <= CX + hw; x++) { const sh = x > CX + hw * 0.25; idx[y * W + x] = red ? (sh ? 17 : 16) : (sh ? 15 : 14); }
      }
      for (let y = TB - 4; y < TB; y++) { idx[y * W + CX - 1] = 20; idx[y * W + CX] = 20; }
      for (let x = CX - 5; x <= CX + 5; x++) idx[(TT - 1) * W + x] = 20;
      for (let x = CX - 5; x <= CX + 5; x += 2) idx[(TT - 2) * W + x] = 20;
      for (let y = TT - 8; y <= TT - 3; y++) for (let x = CX - 3; x <= CX + 3; x++) idx[y * W + x] = x === CX - 3 || x === CX + 3 || y === TT - 8 ? 20 : 18;
      [[TT - 9, 4], [TT - 10, 3], [TT - 11, 2], [TT - 12, 1]].forEach(([y, w]) => { for (let x = CX - w; x <= CX + w; x++) idx[y * W + x] = 16; });
      idx[(TT - 13) * W + CX] = 20;
      // the beam: sweeps on its own (tilted to pass through the words), or points where the visitor points
      let al, len, I, flash;
      if (aim) { al = Math.atan2(aim.y - Ly, aim.x - Lx); len = 2 * Math.hypot(W, H); I = 0.9; flash = 0.15; }
      else {
        const th = t * 0.75, c = Math.cos(th), s = Math.sin(th);
        const tilt = right ? 0.035 : Math.atan2(textBox.y + textBox.h * 0.55 - Ly, textBox.x + textBox.w * 0.6 - Lx);
        al = c >= 0 ? tilt : Math.PI - tilt; len = 18 + (W - 25) * Math.abs(c) * (right ? 1 : 1.3);
        I = 0.5 + 0.55 * Math.sqrt(Math.abs(c)); flash = Math.pow(Math.max(0, s), 10);
      }
      litMask.fill(0);
      const ca = Math.cos(al), sa = Math.sin(al);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const vx = x - Lx, vy = y - Ly, along = vx * ca + vy * sa;
        if (along < 1.5 || along > len) continue;
        const perp = Math.abs(-vx * sa + vy * ca), hw = 1.3 + along * 0.075;
        if (perp > hw) continue;
        const e = perp / hw, k = I * (1 - e * e) * (1 - Math.pow(along / len, 1.6)), b = bay(x, y), i = y * W + x;
        if (k > 0.12) litMask[i] = 1;
        let c = idx[i];
        if (k > b * 0.8 + 0.04) { c = LIT[c]; if (k > 0.45 + b * 0.35) c = LIT[c]; }
        idx[i] = c;
      }
      const hr = 2.5 + flash * 10;
      for (let y = Math.floor(Ly - hr); y <= Math.ceil(Ly + hr); y++) for (let x = Math.floor(Lx - hr); x <= Math.ceil(Lx + hr); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = Math.hypot(x - Lx, y - Ly) / hr; if (d > 1) continue;
        const i = y * W + x; let c = LIT[idx[i]]; if (d < 0.5 && bay(x, y) < 0.7) c = LIT[c]; idx[i] = c;
      }
      for (let i = 0; i < W * H; i++) buf[i] = PR[idx[i]];
    }
    buildCharText();
    // The words need the pixel font; until it arrives the page keeps showing the still.
    let fontLoaded = false;
    const done = () => { fontLoaded = true; buildPixelText(); };
    const fontReady = document.fonts && document.fonts.load ? document.fonts.load('8px Silkscreen').then(done, done) : Promise.resolve().then(done);
    const api = {
      T0: 0.73, render, ink: '#04070e', charGain: 2.4, charSkip,
      ready: fontReady, isReady: () => fontLoaded,
      reset() { aim = null; },
      point(x, y) { aim = { x, y }; }, leave() { aim = null; },
      activate() { showIntro(false); setHot(); return fontReady.then(() => { if (active === api) setHot(); }); },
      deactivate() { hot.innerHTML = ''; },
      modeChanged: setHot,
      charText() {
        return charCells.map(o => {
          const lit = litMask[(o.r * CH + 2) * W + o.c * CW + 1] || litMask[(o.r * CH + 2) * W + o.c * CW + 2];
          return { c: o.c, r: o.r, ch: o.ch, color: lit ? '#fff3cc' : '#7c8fa9' };
        });
      },
    };
    return api;
  }

  // ---------- 4 · TEMPEST (after the stormy seascape that hung here before) ----------
  function makeTempest() {
    // composed on a 240 x 150 canvas; X() and Y() stretch that layout to the current size
    const fx = W / 240, fy = H / 150, X = v => v * fx, Y = v => v * fy;
    const HZ = Math.round(Y(86));
    const SKY = ['#121618', '#191f21', '#22292b', '#2d3537', '#3b4445', '#4f5856', '#68716b', '#878e84', '#a8ad9f', '#c9cbbb'].map(rgb);
    const SEA = ['#0d1311', '#141c19', '#1c2622', '#25312b', '#303d35', '#3e4c42', '#516052', '#687767', '#84917f'].map(rgb);
    const FOAM = ['#8e998c', '#b3baac', '#d4d8cb', '#eceee4'].map(rgb);
    const ROCK = ['#0a0b0b', '#121414', '#1a1d1c', '#242826', '#313633', '#414743'].map(rgb);
    const GULL = rgb('#e8eae0'), GULLD = rgb('#9fa499');
    const fbm = (x, y) => vnoise(x, y, 7) * 0.5 + vnoise(x * 2.03, y * 2.03, 8) * 0.25 + vnoise(x * 4.1, y * 4.1, 9) * 0.15 + vnoise(x * 8.3, y * 8.3, 10) * 0.1;
    // land: a tall headland on the left, a reef with one big rock, rocks in the foreground and on the right
    const cliff = new Float32Array(W).fill(9999), reef = new Float32Array(W).fill(9999), reefBase = new Float32Array(W), fg = new Float32Array(W).fill(9999);
    const RC = X(112), RW = X(32); // the big rock: center and half width
    for (let x = 0; x < W; x++) {
      const u = x / fx; // position on the 240-wide layout
      // the headland keeps falling past the waterline, so it slopes into the sea instead of ending in a wall
      if (u < 92) cliff[x] = Y(16 + Math.pow(u / 60, 2.4) * 52) + (vnoise(x * 0.2, 3, 1) - 0.5) * 7 + (vnoise(x * 0.9, 5, 2) - 0.5) * 3;
      if (Math.abs(x - RC) < RW) reef[x] = Y(63 + Math.pow((x - RC) / RW, 2) * 12) + (vnoise(x * 0.3, 9, 3) - 0.5) * 5;
      else if (u >= 66 && u <= 172) reef[x] = Y(82) + (vnoise(x * 0.15, 11, 4) - 0.5) * 8;
      else if (u >= 203 && u <= 228) reef[x] = Y(106 + Math.pow((u - 215) / 12, 2) * 5) + (vnoise(x * 0.4, 2, 5) - 0.5) * 2;
      reefBase[x] = u >= 203 ? Y(112) + (vnoise(x * 0.3, 4, 6) - 0.5) * 2 : Y(92) + (vnoise(x * 0.2, 13, 6) - 0.5) * 4;
      if (u <= 85) fg[x] = Y(133 + Math.pow((u - 35) / 45, 2) * 14) + (vnoise(x * 0.25, 7, 7) - 0.5) * 5;
    }
    const cliffEdge = new Int16Array(H).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cliff[x] <= y) cliffEdge[y] = x;
    const gulls = Array.from({ length: Math.max(5, Math.round(8 * fx)) }, (_, i) => {
      const q = mulberry32(100 + i);
      return { cx: X(18 + q() * 150), cy: Y(14 + q() * 44), ax: X(6 + q() * 22), ay: 2 + q() * 6, w: 0.25 + q() * 0.35, p: q() * 6.283, big: q() > 0.6 };
    });
    // waves break on the big rock every few seconds; spray is a pure function of
    // time, so the still frame and the animation always agree
    const PERIOD = 3.4;
    const crashAt = k => k * PERIOD + (hash(k, 0, 31) - 0.5);
    const T0 = crashAt(2) + 0.55;
    let bursts = [], lastT = T0;

    function spray(x0f, y0f, t0, n, seed, strength, t, spread) {
      const dt = t - t0; if (dt < 0 || dt > 2.8) return;
      for (let i = 0; i < n; i++) {
        const r1 = hash(seed, i, 41), r2 = hash(seed, i, 42), r3 = hash(seed, i, 43), r4 = hash(seed, i, 44);
        const life = 1.3 + r4 * 1.3; if (dt > life) continue;
        const x0 = x0f(r1), y0 = y0f(x0, r1);
        const vx = (r2 - 0.5) * spread, vy = -(18 + r3 * 34) * strength;
        const x = Math.round(x0 + vx * dt), y = Math.round(y0 + vy * dt + 17 * dt * dt);
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const age = dt / life;
        if (hash(seed, i, 45) < age * 0.6) continue; // thins out as it falls
        buf[y * W + x] = age < 0.3 ? FOAM[3] : age < 0.65 ? FOAM[2] : FOAM[1];
        if (r4 > 0.7 && x + 1 < W) buf[y * W + x + 1] = FOAM[1];
      }
    }
    function surgeAt(t) {
      let s = 0;
      for (let k = Math.floor(t / PERIOD) - 1; k <= Math.floor(t / PERIOD) + 1; k++) { const dt = t - crashAt(k); if (dt >= 0 && dt < 1.6) s = Math.max(s, 1 - dt / 1.6); }
      return s;
    }

    function render(t) {
      lastT = t;
      const gx0 = X(192), gy0 = Y(60), gr = 95 * Math.max(fx, fy);
      for (let y = 0; y < HZ; y++) {
        const dark = 1 - y / HZ;
        for (let x = 0; x < W; x++) {
          const dx = (x - gx0) / 1.6, dy = y - gy0, d = Math.sqrt(dx * dx + dy * dy);
          const glow = d < gr ? Math.pow(1 - d / gr, 1.5) : 0;
          const cloud = fbm(x * 0.022 - t * 0.05, y * 0.055 + t * 0.008);
          const v = 0.16 + 0.6 * glow + (cloud - 0.5) * 0.6 - 0.16 * dark - 0.12 * Math.max(0, 1 - x / X(120)) * dark;
          buf[y * W + x] = ramp(SKY, v, x, y);
        }
      }
      for (let y = HZ; y < H; y++) {
        const dep = (y - HZ) / (H - HZ), z = 1 / (dep + 0.04), sp = dep * W * 0.5 + 8;
        for (let x = 0; x < W; x++) {
          const u = (x - W / 2) / sp;
          const h = 0.7 * Math.sin(z * 1.25 + t * 1.7 + 1.3 * Math.sin(u * 0.8 + t * 0.35))
                  + 0.42 * Math.sin(u * 3.3 - z * 0.6 + t * 1.0)
                  + 0.26 * Math.sin(u * 7.7 + z * 1.7 - t * 2.6) * Math.min(1, dep * 2.2);
          const refl = (x > X(110) ? Math.min(1, (x - X(110)) / X(90)) : 0) * Math.pow(1 - dep, 1.4) * 0.35;
          let c = ramp(SEA, 0.18 + 0.2 * Math.pow(1 - dep, 2) + refl + 0.2 * h * (0.4 + 0.6 * dep), x, y);
          if (h > 0.92) { // whitecaps break into streaks rather than one solid patch
            const f = (h - 0.92) * 3 * (0.5 + 0.5 * dep);
            if (f > bay(x, y) * 0.6 && Math.sin(x * 0.9 + y * 2.3 - t * 2 + 3 * Math.sin(x * 0.07)) > -0.35) c = ramp(FOAM, f, x, y);
          } else if (dep > 0.45 && h > 0.6 && Math.sin(x * 0.5 + y * 1.9 - t * 1.4) > 0.7) c = FOAM[0];
          buf[y * W + x] = c;
        }
      }
      const rockAt = (x, y, e, lightSide) => {
        const n = vnoise(x * 0.12, y * 0.42, 12) * 0.7 + vnoise(x * 0.5, y * 0.5, 13) * 0.3; // layered strata
        let c = e < 1 ? ROCK[4] : n > 0.64 ? ROCK[3] : n > 0.4 ? ROCK[2] : ROCK[1];
        if (lightSide && e < 4 && n > 0.55) c = ROCK[5];
        if (y > HZ && e > 3 && hash(x, y, 14) < (y - HZ) / 30) c = n > 0.6 ? ROCK[1] : ROCK[0]; // wet and darker toward the water
        buf[y * W + x] = c;
      };
      for (let x = 0; x < W; x++) { if (cliff[x] > 999) continue; for (let y = Math.max(0, Math.ceil(cliff[x])); y < H; y++) rockAt(x, y, y - cliff[x], false); }
      for (let x = 0; x < W; x++) { if (reef[x] > 999) continue; for (let y = Math.ceil(reef[x]); y <= reefBase[x] && y < H; y++) rockAt(x, y, y - reef[x], x > RC); }
      // churning foam where water meets rock, stronger as a wave breaks
      const ft = Math.floor(t * 7), surge = surgeAt(t);
      for (let x = 0; x < W; x++) {
        if (reef[x] > 999) continue;
        const near = Math.abs(x - RC) < RW + 8 ? surge : 0;
        for (let y = Math.round(reefBase[x]) - 2 - Math.round(near * 4); y <= reefBase[x] + 3; y++) if (y >= 0 && y < H && hash(x, y, ft) > 0.5 - near * 0.3) buf[y * W + x] = FOAM[y < reefBase[x] ? 2 : 1];
      }
      for (let y = HZ; y < H; y++) { const ex = cliffEdge[y]; if (ex < 0) continue; for (let x = ex + 1; x <= ex + 3 && x < W; x++) if (hash(x, y, ft) > 0.4 + (x - ex) * 0.13) buf[y * W + x] = FOAM[1]; }
      for (let x = 0; x < W; x++) {
        if (fg[x] > 999) continue;
        const tp = Math.ceil(fg[x]);
        for (let y = tp; y < H; y++) rockAt(x, y, y - fg[x], x > X(35));
        for (let y = tp - 2; y < tp; y++) if (y >= 0 && y < H && hash(x, y, ft + 3) > 0.55) buf[y * W + x] = FOAM[2];
      }
      // spray from breaking waves, then from wherever the visitor tapped
      for (let k = Math.floor((t - 3) / PERIOD); k <= Math.floor(t / PERIOD); k++) {
        const s = 0.75 + 0.3 * hash(k, 1, 31);
        spray(r1 => RC - RW * 0.88 + r1 * RW * 1.75, x0 => reef[clamp(Math.round(x0), 0, W - 1)] - 1, crashAt(k), Math.round(170 * Math.max(1, fx * 0.8)), 1000 + k, s, t, 20);
      }
      bursts = bursts.filter(b => t - b.t < 3);
      for (const b of bursts) spray(r1 => b.x + (r1 - 0.5) * 12, () => b.y, b.t, 60, b.seed, 0.8, t, 20);
      for (const g of gulls) {
        const gx = Math.round(g.cx + g.ax * Math.sin(g.w * t + g.p)), gy = Math.round(g.cy + g.ay * Math.sin(2 * g.w * t + g.p * 1.3));
        const up = (Math.floor(t * 5 + g.p * 3) & 1) === 0, tip = up ? -1 : 1;
        const pts = [[-2, tip, GULLD], [-1, 0, GULL], [0, 0, GULL], [1, 0, GULL], [2, tip, GULLD]];
        if (g.big) pts.push([-3, tip * 2, GULLD], [3, tip * 2, GULLD]);
        for (const [dx, dy, c] of pts) { const x = gx + dx, y = gy + dy; if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c; }
      }
    }
    return {
      T0, render, ink: '#090b0b', charGain: 2.1, charFloor: 0.05,
      reset() { bursts = []; },
      click(x, y) { bursts.push({ x, y: Math.max(y, Y(60)), t: lastT, seed: (Math.random() * 1e6) | 0 }); },
    };
  }

  // ---------- character renderer ----------
  const RAMP = ' .:-=+*#%@';
  function drawChars(scene) {
    const w = chr.width, h = chr.height, cw = w / COLS, ch = h / ROWS;
    cctx.fillStyle = scene.ink || '#05080f';
    cctx.fillRect(0, 0, w, h);
    cctx.font = `${Math.max(6, Math.round(ch * 0.95))}px ui-monospace, Menlo, Consolas, "Courier New", monospace`;
    cctx.textBaseline = 'middle'; cctx.textAlign = 'center';
    const gain = scene.charGain || 2, floor = scene.charFloor || 0.04, skip = scene.charSkip;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (skip && skip[r * COLS + c]) continue;
      let R = 0, G = 0, B = 0, lL = 0, lR = 0, lT = 0, lB = 0;
      for (let dy = 0; dy < CH; dy++) for (let dx = 0; dx < CW; dx++) {
        const p = buf[(r * CH + dy) * W + c * CW + dx];
        const pr = p & 255, pg = (p >> 8) & 255, pb = (p >> 16) & 255, l = (0.299 * pr + 0.587 * pg + 0.114 * pb) / 255;
        R += pr; G += pg; B += pb;
        if (dx === 0) lL += l; else if (dx === CW - 1) lR += l;
        if (dy < 2) lT += l; else if (dy > 2) lB += l;
      }
      const n = CW * CH; R /= n; G /= n; B /= n;
      const L = (0.299 * R + 0.587 * G + 0.114 * B) / 255, v = Math.pow(clamp((L - floor) * gain, 0, 1), 0.85);
      const glyphs = scene.charRamp ? scene.charRamp(r) : RAMP, n1 = glyphs.length - 1;
      // ordered dithering in glyph space, so smooth gradients mix densities instead of forming stripes
      const gi = Math.min(n1, Math.floor(v * n1 + bay(c, r) * 0.999));
      if (gi <= 0) continue;
      const gx = (lR - lL) / CH, gy = (lB - lT) / (2 * CW), mag = Math.hypot(gx, gy);
      let g;
      if (mag > 0.14 && mag > L * 0.8) { // a strong edge: draw its direction
        let a = Math.atan2(gy, gx); if (a < 0) a += Math.PI;
        g = a < Math.PI / 8 || a >= 7 * Math.PI / 8 ? '|' : a < 3 * Math.PI / 8 ? '/' : a < 5 * Math.PI / 8 ? '-' : '\\';
      } else g = glyphs[gi];
      const k = 1.35;
      cctx.fillStyle = `rgb(${Math.min(255, R * k) | 0},${Math.min(255, G * k) | 0},${Math.min(255, B * k) | 0})`;
      cctx.fillText(g, (c + 0.5) * cw, (r + 0.55) * ch);
    }
    if (scene.charText) for (const o of scene.charText()) { cctx.fillStyle = o.color; cctx.fillText(o.ch, (o.c + 0.5) * cw, (o.r + 0.55) * ch); }
  }

  // ---------- switching, sizing, animation loop ----------
  const DEFS = [
    { id: 'swell', label: 'night swell', make: makeSwell, alt: 'A moonlit sea with waves rolling toward the viewer.' },
    { id: 'boat', label: 'little boat', make: makeBoat, alt: 'A small sailboat riding a long swell at dusk.' },
    { id: 'light', label: 'lighthouse', make: makeLight, alt: 'A lighthouse on a rocky headland sweeping its beam across the night.' },
    { id: 'tempest', label: 'tempest', make: makeTempest, alt: 'A storm at sea: waves breaking on dark rocks under heavy clouds, with gulls.' },
  ];
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const made = {};
  let active = null, activeId = null, mode = store('sceneMode') === 'chars' ? 'chars' : 'pixels';
  let start = 0, last = 0, tNow = 0, visible = true, revealedOnce = false;
  const isFull = () => html.classList.contains('scene-full');

  function present() { if (mode === 'chars') drawChars(active); else pctx.putImageData(image, 0, 0); }
  function draw(t) { tNow = t; active.render(t); present(); }
  function revealed() {
    if (revealedOnce) return;
    revealedOnce = true;
    if (!still) return;
    if (isFull()) { // the live scene is composed for this screen, so fade it in over the cropped still
      inner.style.opacity = '0';
      requestAnimationFrame(() => { inner.style.transition = 'opacity .35s ease'; inner.style.opacity = '1'; });
      setTimeout(() => { still.hidden = true; inner.style.transition = ''; }, 450);
    } else still.hidden = true; // framed, the still is exactly this frame
  }

  function show(id) {
    const def = DEFS.find(d => d.id === id) || DEFS[0];
    if (active && active.deactivate) active.deactivate();
    if (active && active.leave) active.leave();
    active = made[def.id] || (made[def.id] = def.make());
    activeId = def.id;
    root.setAttribute('aria-label', def.alt);
    showIntro(true);
    if (active.activate) active.activate();
    if (active.reset) active.reset();
    start = performance.now(); last = 0;
    if (active.isReady && !active.isReady()) { // hold the still (or a dark frame) until the scene can draw its first frame properly
      const s = active;
      pix.style.visibility = chr.style.visibility = 'hidden';
      s.ready.then(() => { if (active !== s) return; pix.style.visibility = chr.style.visibility = ''; start = performance.now(); draw(s.T0); revealed(); });
    } else {
      pix.style.visibility = chr.style.visibility = '';
      draw(active.T0); revealed();
    }
    store('scene', def.id);
    nav.querySelectorAll('[data-scene]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scene === def.id)));
  }
  function setMode(m) {
    mode = m;
    pix.hidden = m !== 'pixels'; chr.hidden = m !== 'chars';
    if (active.modeChanged) active.modeChanged();
    draw(tNow);
    store('sceneMode', m);
    nav.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  }
  function setLayout(l) {
    html.classList.toggle('scene-full', l === 'full');
    store('sceneLayout', l);
    nav.querySelectorAll('[data-layout]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === l)));
    fit();
  }
  // Framed: 240 x 150 at the largest whole-number scale that fits (max 3x).
  // Full page: about 140 scene pixels to the screen's shorter side, rounded up to
  // whole character cells, centered (the last few pixels may be cropped).
  function fit() {
    let w, h, s;
    if (isFull()) {
      const vw = wrap.clientWidth, vh = wrap.clientHeight;
      s = Math.max(2, Math.round(Math.min(vw, vh) / 140));
      w = Math.ceil(vw / s / CW) * CW; h = Math.ceil(vh / s / CH) * CH;
      root.style.width = root.style.height = '';
      inner.style.left = Math.floor((vw - w * s) / 2) + 'px'; inner.style.top = Math.floor((vh - h * s) / 2) + 'px';
    } else {
      w = 240; h = 150;
      const cw = wrap.clientWidth, k = Math.min(3, Math.floor(cw / w));
      s = k >= 2 ? k : cw / w;
      root.style.width = Math.round(w * s) + 'px'; root.style.height = Math.round(h * s) + 'px';
      inner.style.left = inner.style.top = '0px';
    }
    S = s;
    inner.style.width = Math.round(w * s) + 'px'; inner.style.height = Math.round(h * s) + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    chr.width = Math.round(w * s * dpr); chr.height = Math.round(h * s * dpr);
    if (w !== W || h !== H || !image) {
      setResolution(w, h);
      if (activeId) show(activeId); // recompose the current scene for the new size
    } else if (active) { if (active.relayout) active.relayout(); present(); }
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (reduce || !visible || document.hidden || !active) return;
    if (now - last < (mode === 'chars' ? 50 : 33)) return;
    last = now;
    draw(active.T0 + (now - start) / 1000);
  }

  // the switcher
  const nav = document.createElement('nav');
  nav.className = 'scene-nav'; nav.setAttribute('aria-label', 'Homepage art');
  const btn = (attr, v, label) => `<button type="button" data-${attr}="${v}" aria-pressed="false">${label}</button>`;
  nav.innerHTML =
    `<span class="group">${DEFS.map(d => btn('scene', d.id, d.label)).join('')}</span>` +
    `<span class="group">${btn('mode', 'pixels', 'pixels')}${btn('mode', 'chars', 'characters')}</span>` +
    `<span class="group">${btn('layout', 'full', 'full page')}${btn('layout', 'framed', 'framed')}</span>`;
  wrap.after(nav);
  nav.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.scene) show(b.dataset.scene);
    else if (b.dataset.mode && b.dataset.mode !== mode) setMode(b.dataset.mode);
    else if (b.dataset.layout) setLayout(b.dataset.layout);
  });

  const pos = e => { const r = inner.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  root.addEventListener('pointermove', e => { if (active && active.point) active.point(...pos(e)); });
  root.addEventListener('pointerdown', e => { if (!active || e.target.closest('a')) return; if (active.point) active.point(...pos(e)); if (active.click) active.click(...pos(e)); });
  root.addEventListener('pointerleave', () => { if (active && active.leave) active.leave(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(en => (visible = en.isIntersecting))).observe(root);
  if ('ResizeObserver' in window) new ResizeObserver(() => fit()).observe(wrap); else addEventListener('resize', fit);

  // The inline script in the page head already applied the stored layout, before
  // anything was drawn; here we only sync the switcher to it.
  nav.querySelectorAll('[data-layout]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === (isFull() ? 'full' : 'framed'))));
  fit();
  show(store('scene'));
  setMode(mode);
  requestAnimationFrame(tick);

  // used by _tools/make-stills.js to save each scene's first frame (framed, 240 x 150) as a PNG
  // (async because a scene may wait for its font before drawing its first frame)
  window.__sceneStill = async id => {
    if (isFull()) setLayout('framed');
    const m = mode; mode = 'pixels';
    show(id);
    if (active.ready) await active.ready;
    active.reset && active.reset(); active.render(active.T0); pctx.putImageData(image, 0, 0);
    const url = pix.toDataURL('image/png');
    mode = m; present();
    return url;
  };
})();
