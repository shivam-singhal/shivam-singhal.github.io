/*
 * Homepage art: a little boat at sea, drawn in pixels, filling the page.
 *
 * Two sliders set the scene. Weather runs from calm to storm: waves grow and
 * sharpen, clouds gather and race, crests break, gulls come out in the wind,
 * then rain, spray and lightning. Time of day steps between night, twilight
 * and day: moon, sunset glow or sun, and the palette, the boat's lantern and the
 * text color follow. Everything eases toward the slider, so nothing jumps.
 *
 * The homepage text flows around the sail, laid out live with Pretext
 * (assets/vendor/pretext). Pointing at the words, or focusing a link in them,
 * holds them still and the boat steers out of the way.
 *
 * The page HTML shows a still image (boat.png) until this script draws the
 * first frame, then the live scene fades in over it. Without JavaScript the
 * still and the text remain. With "reduce motion" on, the scene is drawn once
 * per change instead of animated.
 *
 * Regenerate the still after changing the scene: see _tools/make-stills.js.
 * Retired scenes (night swell, lighthouse, tempest, character mode) are listed
 * in _archive/scenes.md.
 */
(() => {
  'use strict';
  const root = document.getElementById('scene');
  if (!root) return;
  const wrap = root.parentElement;

  let W = 240, H = 150, S = 6; // scene size in pixels, CSS px per scene pixel

  // ---------- helpers ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, f) => a + (b - a) * f;
  const smooth = (a, b, v) => { const f = clamp((v - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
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
  const fbm = (x, y) => vnoise(x, y, 7) * 0.5 + vnoise(x * 2.03, y * 2.03, 8) * 0.25 + vnoise(x * 4.1, y * 4.1, 9) * 0.15 + vnoise(x * 8.3, y * 8.3, 10) * 0.1;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const store = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v); } catch (e) { v = null; } return v; };

  // ---------- palettes: night / twilight / day, each calm and stormy ----------
  // Every color the scene uses is interpolated between these six. Skies behind
  // the text are kept either dark (light text) or light (dark text) so the words
  // pass 4.5:1 contrast at every slider stop.
  const P = {
    calm: [
      { // night
        sky: ['#04060d', '#070b16', '#0a1020', '#0e162b', '#131d36', '#18243f', '#1d2b47', '#22324f', '#283958'],
        far: ['#0a1424', '#0e1a2e', '#132238', '#192b44', '#21354f'],
        sea: ['#030810', '#06101c', '#0a1828', '#0f2235', '#152c42', '#1d3a52', '#284a63'],
        foam: '#9fb8c2', crest: '#557a8c', sail: '#c9c4b2', sails: '#8f8b7e', rain: '#33404a', gull: '#c9d2d6',
      },
      { // twilight
        sky: ['#0b1124', '#0f172d', '#141e38', '#1a2642', '#22304d', '#2d3c58', '#3f4e62', '#56636c', '#646b60'],
        far: ['#14243a', '#1b3046', '#243d52', '#304d60', '#426171'],
        sea: ['#050d18', '#0a1726', '#102336', '#173146', '#214359', '#2f586d', '#447384'],
        foam: '#bdd5d4', crest: '#78a0a8', sail: '#e6ddc4', sails: '#b1a990', rain: '#56605d', gull: '#d9dccf',
      },
      { // day
        sky: ['#5b9bd0', '#66a3d4', '#72abd8', '#7eb3dc', '#8bbbe0', '#99c4e4', '#a8cde8', '#b8d6ec', '#cae1f0'],
        far: ['#2f6f93', '#3a7ca0', '#4789ac', '#5596b7', '#65a3c1'],
        sea: ['#0f3a55', '#154765', '#1c5575', '#246384', '#2e7292', '#3a82a0', '#4a92ad'],
        foam: '#eef5f4', crest: '#a9d0d8', sail: '#f4efe2', sails: '#c9c1ad', rain: '#c9d4d8', gull: '#f6f7f2',
      },
    ],
    storm: [
      { // night
        sky: ['#05070a', '#080b0e', '#0b0f12', '#0f1417', '#13191c', '#181f22', '#1e2629', '#252e30', '#2d3638'],
        far: ['#0b100f', '#0f1513', '#131b18', '#18221e', '#1e2a25'],
        sea: ['#04090a', '#070e0e', '#0b1513', '#101c19', '#16241f', '#1d2d27', '#263830'],
        foam: '#a3ab9f', crest: '#4b5a51', sail: '#a9a492', sails: '#7a7668', rain: '#3a4542', gull: '#b8bdb2',
      },
      { // twilight
        sky: ['#0e1213', '#141a1b', '#1b2224', '#232b2d', '#2e3739', '#3d4748', '#525c5a', '#6f7973', '#949b90'],
        far: ['#121917', '#18211e', '#1f2a26', '#28342f', '#34413a'],
        sea: ['#090f0e', '#0e1714', '#15201c', '#1d2a25', '#26352f', '#33443b', '#45574c'],
        foam: '#c3c9bb', crest: '#6f7f74', sail: '#d6cfb8', sails: '#a49d87', rain: '#56605d', gull: '#d9dccf',
      },
      { // day (overcast, still light enough for dark text)
        sky: ['#7f8883', '#88918c', '#929a95', '#9ca39e', '#a5aca7', '#afb5b0', '#b9beb9', '#c3c8c2', '#ced2cc'],
        far: ['#3e4b46', '#475550', '#515f59', '#5c6a63', '#68756e'],
        sea: ['#1f2b28', '#273532', '#30403b', '#3a4b45', '#45574f', '#51635a', '#5f7066'],
        foam: '#e3e6dc', crest: '#8a988f', sail: '#ece6d3', sails: '#b9b29e', rain: '#dfe4e0', gull: '#f2f3ee',
      },
    ],
  };
  const hex3 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const parse = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex3) : hex3(v)]));
  const PK = { calm: P.calm.map(parse), storm: P.storm.map(parse) };
  const u32 = c => (0xff000000 | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
  const mix3 = (a, b, f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  function paletteAt(time, weather) {
    const [i0, i1, f] = time < 0.5 ? [0, 1, time / 0.5] : [1, 2, (time - 0.5) / 0.5];
    const wf = smooth(0.1, 0.9, weather), out = {};
    for (const k of Object.keys(PK.calm[0])) {
      const one = (a, b, c, d) => u32(mix3(mix3(a, b, f), mix3(c, d, f), wf));
      const A = PK.calm[i0][k], B = PK.calm[i1][k], C = PK.storm[i0][k], D = PK.storm[i1][k];
      out[k] = Array.isArray(A[0]) ? A.map((_, j) => one(A[j], B[j], C[j], D[j])) : one(A, B, C, D); // a ramp, or one [r, g, b] color
    }
    return out;
  }
  const FIXED = Object.fromEntries(Object.entries({
    STAR: '#dfe7ee', STARD: '#5d7590', MOON: '#f2eed6', MOONS: '#c4c0a3', SUN: '#fff4d6', BOLT: '#e8ecdf',
    HULL: '#4f3224', HULLD: '#2e1c14', TRIM: '#cdb68b', MAST: '#2a1c15', STAY: '#56483c', CABIN: '#6d4c37',
    WIN: '#ffcf6a', WINOFF: '#3e2c22', LAMP: '#fff1c4', WARM: '#c99a50', WARM2: '#7f6a4c',
  }).map(([k, v]) => [k, u32(hex3(v))]));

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
  // Once the scene shows the words itself, the plain copy is hidden from view and
  // from screen readers (the scene's words are real text), and its links leave
  // the tab order so nothing is focusable but invisible.
  function showIntro(v) {
    if (!intro) return;
    intro.classList.toggle('sr-only', !v);
    if (v) intro.removeAttribute('aria-hidden'); else intro.setAttribute('aria-hidden', 'true');
    intro.querySelectorAll('a').forEach(a => (v ? a.removeAttribute('tabindex') : a.setAttribute('tabindex', '-1')));
  }

  // ---------- stage ----------
  const still = root.querySelector('.scene-still');
  const inner = document.createElement('div'); inner.className = 'scene-inner';
  const pix = document.createElement('canvas'); pix.className = 'scene-pixels';
  const flow = document.createElement('div'); flow.className = 'scene-flow';
  inner.append(pix, flow);
  root.append(inner);
  const pctx = pix.getContext('2d');
  let image, buf;

  // ---------- the scene ----------
  const DEFAULTS = { weather: 0.35, time: 0.5 };
  let weatherTarget = clamp(parseFloat(store('seaWeather')), 0, 1); if (isNaN(weatherTarget)) weatherTarget = DEFAULTS.weather;
  let timeTarget = [0, 0.5, 1].includes(parseFloat(store('seaTime'))) ? parseFloat(store('seaTime')) : DEFAULTS.time;
  let weather = weatherTarget, time = timeTarget;

  function makeSea() {
    // Tall screens: a lower horizon, a taller swell so the boat travels up and
    // down through the screen, and less side-to-side drift.
    const portrait = H > W * 1.25;
    const HZ = Math.round(H * (portrait ? 0.5 : 0.44)), BASE = H * (portrait ? 0.6 : 2 / 3);
    const AMP = portrait ? clamp(H / 150, 1, 1.8) : 1;
    const BX = Math.round(W * 0.49), DRIFT = W * (portrait ? 0.18 : 0.26);
    const r = mulberry32(5);
    const stars = Array.from({ length: Math.round(60 * (W * H) / 36000) }, () => ({ x: (r() * W) | 0, y: (r() * HZ * 0.85) | 0, p: r() * 6.283, s: 0.5 + r() * 1.8, b: r() }));
    const gulls = Array.from({ length: 5 }, (_, i) => { const q = mulberry32(300 + i); return { cx: W * (0.1 + q() * 0.8), cy: HZ * (0.25 + q() * 0.55), ax: 8 + q() * 18, ay: 2 + q() * 4, w: 0.25 + q() * 0.3, p: q() * 6.283 }; });
    const MOONX = Math.round(W * 0.8), MOONY = Math.round(Math.min(H * 0.14, HZ * 0.3));
    const ext0 = new Int16Array(H), ext1 = new Int16Array(H); // the boat's left/right edge on each pixel row
    let pal = null, palW = -1, palT = -1;
    let bx, tx, hold = false, holdFocus = false, spray = [], lastT = 0;
    let ph1, ph2, ph3, phN;                               // wave phases, advanced by each wave's current speed
    let bolt = null, nextBolt = 4;
    let col = { l: 0, r: 0 }, textRect = null;
    // waves for the current weather
    const waves = w => ({
      A1: lerp(7, 15, w) * AMP, A2: lerp(2.5, 5, w) * AMP, A3: lerp(0.8, 2, w) * AMP, ST: lerp(0, 0.35, w),
      SP: lerp(0.65, 1, w), AN: lerp(2, 7, w) * AMP,
    });
    let wv = waves(weather);
    const surf = (x) => { const th = x * 0.03 + ph1; return BASE + wv.A1 * (Math.sin(th) + wv.ST * Math.cos(2 * th)) + wv.A2 * Math.sin(x * 0.09 + ph2 + 1) + wv.A3 * Math.sin(x * 0.27 + ph3); };
    const nearSurf = x => H * 0.885 + wv.AN * (Math.sin(x * 0.045 + phN + 2) + 0.4 * Math.sin(x * 0.13 + phN * 1.6 + 1));
    function reset() {
      bx = BX; tx = null; spray = []; lastT = 0; bolt = null; nextBolt = 4;
      ph1 = -Math.PI / 2 - BX * 0.03; ph2 = 0; ph3 = 0; phN = 0; // the first frame catches the boat on a crest
    }
    reset();

    function sprite(lx, ly, lights) {
      if (lx === 0 && ly === -35) return lights ? FIXED.LAMP : FIXED.MAST;
      if (lx === 0 && ly >= -34 && ly <= -4) return FIXED.MAST;
      if (ly === -8 && lx >= -12 && lx <= -1) return FIXED.MAST;
      if (ly >= -6 && ly <= -4 && lx >= -7 && lx <= -2) return ly === -5 && (lx === -6 || lx === -4) ? (lights ? FIXED.WIN : FIXED.WINOFF) : FIXED.CABIN;
      if (ly >= -32 && ly <= -9 && lx < 0) { const e = 1 + Math.round((ly + 32) / 23 * 11); if (lx >= -e) return lx < -e * 0.72 ? pal.sails : pal.sail; }
      if (ly >= -31 && ly <= -6 && lx > 0) { const e = Math.round((ly + 31) / 25 * 9); if (lx <= e) return lx > e * 0.6 ? pal.sails : pal.sail; }
      if (ly >= -33 && ly <= -5 && lx > 0 && lx === Math.round((ly + 34) / 30 * 11)) return FIXED.STAY;
      if (ly === -4 && lx >= 9 && lx <= 11) return FIXED.TRIM;
      if (ly >= -3 && ly <= 1) { const hw = [11, 10, 9, 8, 6][ly + 3]; if (lx >= -hw + (ly >= 0 ? 1 : 0) && lx <= hw) return ly === -3 ? FIXED.TRIM : ly >= 0 ? FIXED.HULLD : FIXED.HULL; }
      return 0;
    }
    function flash(t) { // lightning: two quick pulses, then a fade; at most two flashes in any second
      if (!bolt) return 0;
      const dt = t - bolt.t;
      if (dt < 0 || dt > 0.6) return 0;
      return dt < 0.07 ? 1 : dt < 0.16 ? 0.15 : dt < 0.24 ? 0.75 : Math.max(0, 1 - (dt - 0.24) / 0.36) * 0.4;
    }

    function render(t) {
      const dt = clamp(t - lastT, 0, 0.1); lastT = t;
      const w = weather, tm = time;
      wv = waves(w);
      ph1 += dt * wv.SP * 0.95; ph2 += dt * wv.SP * 1.4; ph3 += dt * wv.SP * 2.3; phN += dt * wv.SP * 1.25;
      if (Math.abs(w - palW) > 0.004 || Math.abs(tm - palT) > 0.004) { pal = paletteAt(tm, w); palW = w; palT = tm; }
      const cloud = smooth(0.25, 0.75, w), rain = smooth(0.55, 1, w), whitecaps = smooth(0.35, 1, w);
      const lights = tm < 0.75, starA = clamp((0.75 - tm) / 0.25, 0, 1) * (1 - cloud);
      const moonT = clamp((0.5 - tm) / 0.25, 0, 1), sunT = clamp((tm - 0.75) / 0.25, 0, 1);
      const sunA = sunT * (1 - cloud); // the sun brightens the sky around it when clear
      const gullA = clamp(1 - Math.abs(w - 0.55) / 0.4, 0, 1) * smooth(0.2, 0.45, tm);
      // lightning, only in a real storm, and more often the stormier it gets
      if (w > 0.75 && t >= nextBolt) { bolt = { t, x: hash(Math.floor(t), 1, 52) > 0.5 ? 0.72 + hash(Math.floor(t), 2, 52) * 0.22 : 0.06 + hash(Math.floor(t), 2, 52) * 0.2, seed: Math.floor(t * 7) }; nextBolt = t + lerp(14, 6, (w - 0.75) / 0.25) + hash(Math.floor(t), 3, 52) * 4; }
      if (w <= 0.75 && nextBolt < t + 3) nextBolt = t + 3;
      const fl = flash(t);

      // where the boat heads: toward the pointer, or a slow drift; out of the text's way while it's being read
      let target = tx != null ? tx : BX + DRIFT * Math.sin(t * 0.16);
      if ((hold || holdFocus) && textRect) {
        const l = col.l / S - 16, rr = col.r / S + 16;
        if (bx > l - 12 && bx < rr + 12) { const away = bx - l < rr - bx ? l - 12 : rr + 12; target = away >= 24 && away <= W - 24 ? away : bx; }
      }
      bx += (target - bx) * 0.015;

      // sky: a clear gradient blending into racing storm cloud as the weather turns
      const gx0 = W * 0.82, gy0 = HZ * 0.9, gr = Math.max(W * 0.45, HZ * 1.1), cs = lerp(0.03, 0.14, w);
      for (let y = 0; y < HZ; y++) {
        const dark = 1 - y / HZ, clear = 0.05 + 0.95 * Math.pow(y / HZ, 1.6);
        for (let x = 0; x < W; x++) {
          let v = clear;
          if (cloud > 0) {
            const dx = (x - gx0) / 1.7, dy = y - gy0, d = Math.sqrt(dx * dx + dy * dy), glow = d < gr ? Math.pow(1 - d / gr, 1.8) : 0;
            const c = fbm(x * 0.03 - t * cs, y * 0.07 + t * 0.012);
            v = lerp(clear, 0.1 + 0.45 * glow + (c - 0.5) * 0.55 - 0.14 * dark, cloud);
          }
          if (sunA > 0) { const d = Math.hypot(x - MOONX, (y - MOONY) * 1.2); if (d < 40) v += (1 - d / 40) * 0.25 * sunA; }
          buf[y * W + x] = ramp(pal.sky, v + fl * 0.32, x, y);
        }
      }
      if (starA > 0) for (const s of stars) { const tw = 0.5 + 0.5 * Math.sin(t * s.s + s.p); if (tw > 0.6 && bay(s.x, s.y) < starA) buf[s.y * W + s.x] = s.b > 0.6 && tw > 0.85 ? FIXED.STAR : FIXED.STARD; }
      const disc = (vis, R, c1, c2) => {
        const a = vis * (1 - cloud * 0.9); // how much sky is clear around it
        if (vis <= 0 || a <= 0.12) return;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const q = dx * dx + dy * dy; if (q > R * R + 1) continue;
          const x = MOONX + dx, y = MOONY + dy; if (x < 0 || x >= W || y < 0 || y >= HZ) continue;
          if (a < 1 && fbm(x * 0.03 - t * cs, y * 0.07 + t * 0.012) > 0.3 + 0.45 * a) continue; // clouds pass in front
          buf[y * W + x] = c2 && ((dx === -2 && dy === -1) || (dx === 2 && dy === 2) || (dx === 1 && dy === -3) || (q > (R - 1) * (R - 1) && dx < 0)) ? c2 : c1;
        }
      };
      disc(moonT, 6, FIXED.MOON, FIXED.MOONS);
      disc(sunT, 7, FIXED.SUN, 0);
      if (fl > 0 && t - bolt.t < 0.22) { // the bolt, kept to the sides, away from the text
        let x = Math.round(W * bolt.x);
        for (let y = Math.round(HZ * 0.1); y < HZ; y++) {
          if (y % 2 === 0) x += Math.round((hash(bolt.seed, y, 53) - 0.5) * 4);
          if (x >= 0 && x < W) buf[y * W + x] = FIXED.BOLT;
          if (y === Math.round(HZ * 0.5)) for (let j = 1; j < 10; j++) { const bxj = x + j, byj = y + j; if (bxj < W && byj < HZ) buf[byj * W + bxj] = FIXED.BOLT; }
        }
      }
      if (gullA > 0) for (let i = 0; i < Math.round(gullA * gulls.length); i++) {
        const g = gulls[i], wind = 1 + w;
        const gx = Math.round(g.cx + g.ax * Math.sin(g.w * wind * t + g.p)), gy = Math.round(g.cy + g.ay * Math.sin(2.3 * g.w * wind * t + g.p));
        const tip = (Math.floor(t * (5 + w * 3) + g.p * 3) & 1) ? 1 : -1;
        for (const [ddx, ddy, edge] of [[-2, tip, 1], [-1, 0, 0], [0, 0, 0], [1, 0, 0], [2, tip, 1]]) { const x = gx + ddx, y = gy + ddy; if (x >= 0 && x < W && y >= 0 && y < HZ) buf[y * W + x] = edge ? pal.crest : pal.gull; }
      }
      // the far sea
      for (let y = HZ; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0.78 - (y - HZ) / 40 * 0.6;
        if (Math.sin(x * 0.45 + y * 2.7 + t * 1.6) + Math.sin(x * 0.13 - t * 0.7) > 1.55) v += 0.25;
        let c = ramp(pal.far, v + fl * 0.15, x, y);
        if (whitecaps > 0 && hash(x >> 2, y, Math.floor(t * 3)) > 1 - 0.035 * whitecaps && (x & 3) < 3) c = pal.foam; // short dashes
        buf[y * W + x] = c;
      }
      // the boat, sampled through an inverse rotation so a tilted sprite has no holes
      ext0.fill(9999); ext1.fill(-1);
      const by = surf(bx) + 0.5;
      const ang = Math.atan((surf(bx + 6) - surf(bx - 6)) / 12) * 0.9, ca = Math.cos(ang), sa = Math.sin(ang);
      for (let sy = Math.max(0, Math.floor(by - 42)); sy <= Math.min(H - 1, Math.ceil(by + 5)); sy++) {
        for (let sx = Math.max(0, Math.floor(bx - 30)); sx <= Math.min(W - 1, Math.ceil(bx + 30)); sx++) {
          const dx = sx - bx, dy = sy - by;
          const c = sprite(Math.round(dx * ca + dy * sa), Math.round(-dx * sa + dy * ca), lights);
          if (c) { buf[sy * W + sx] = c; if (sx < ext0[sy]) ext0[sy] = sx; if (sx > ext1[sy]) ext1[sy] = sx; }
        }
      }
      // the swell in front, over the hull's lower edge; crests break as the weather builds
      const ft = Math.floor(t * 8);
      for (let x = 0; x < W; x++) {
        const s = surf(x), y0 = Math.ceil(s), ds = surf(x + 1) - surf(x - 1);
        for (let y = Math.max(y0, 0); y < H; y++) {
          let v = 0.9 - Math.min(1, (y - s) / 42) * 0.85;
          if (Math.sin(x * 0.21 + y * 0.8 - t * 1.1) + Math.sin(x * 0.07 - y * 0.3 + t * 0.5) > 1.6) v += 0.12;
          let c = ramp(pal.sea, v + fl * 0.12, x, y);
          if (y === y0) c = s < BASE - 4 * AMP && Math.abs(ds) < 0.5 ? pal.foam : pal.crest;
          else if (y === y0 + 1 && s < BASE - 7 * AMP && bay(x, y) > 0.5) c = pal.foam;
          else if (whitecaps > 0 && y < y0 + 4 && s < BASE - 6 * AMP && hash(x, y, ft) > 1 - 0.45 * whitecaps) c = pal.foam;
          buf[y * W + x] = c;
        }
      }
      // a nearer, faster swell along the bottom edge
      for (let x = 0; x < W; x++) {
        const s = nearSurf(x), y0 = Math.ceil(s), ds = nearSurf(x + 1) - nearSurf(x - 1);
        for (let y = Math.max(y0, 0); y < H; y++) {
          let c = ramp(pal.sea, 0.55 - Math.min(1, (y - s) / 30) * 0.5, x, y);
          if (y === y0) c = Math.abs(ds) < 0.6 && s < H * 0.885 - 1 ? pal.foam : pal.crest;
          else if (whitecaps > 0 && y < y0 + 3 && hash(x, y, ft + 5) > 1 - 0.4 * whitecaps) c = pal.foam;
          buf[y * W + x] = c;
        }
      }
      if (lights) for (let k = 0; k < 7; k++) { // the cabin's light on the water
        if (hash(k, ft, 3) < 0.35) continue;
        const x = Math.round(bx - 5 + (hash(k, ft, 9) - 0.5) * 9), y = Math.round(surf(x) + 2 + k * 1.4);
        if (x >= 0 && x < W && y < H) buf[y * W + x] = k < 3 ? FIXED.WARM : FIXED.WARM2;
      }
      // spray thrown up when the bow drives down into a wave
      if (dt > 0) {
        const n = clamp((-ang - 0.06) * 600, 0, 80) * dt * smooth(0.3, 1, w);
        for (let i = 0; i < n; i++) {
          const q = Math.random(), bxw = bx + 10 * ca + 3 * sa, byw = by + 10 * sa - 3 * ca;
          spray.push({ x: bxw + (q - 0.5) * 4, y: byw, vx: 6 + Math.random() * 16, vy: -(14 + Math.random() * 22) * (0.6 + 0.4 * w), age: 0, life: 0.6 + Math.random() * 0.5 });
        }
        spray = spray.filter(p => (p.age += dt) < p.life);
        for (const p of spray) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 42 * dt; }
      }
      for (const p of spray) { const x = Math.round(p.x), y = Math.round(p.y); if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = pal.foam; }
      // slanting rain
      if (rain > 0) {
        const drops = Math.round(rain * W * H / 170), slant = lerp(0.15, 0.35, w);
        for (let i = 0; i < drops; i++) {
          const v = 95 + hash(i, 3, 71) * 55;
          const y = ((hash(i, 2, 71) * H + t * v) % H + H) % H, x = ((hash(i, 1, 71) * W + t * v * slant) % W + W) % W;
          for (let k = 0; k < 3; k++) { const px = Math.round(x - k * slant), py = Math.round(y - k); if (px >= 0 && px < W && py >= 0 && py < H) buf[py * W + px] = pal.rain; }
        }
      }
      flow.classList.toggle('day', tm > 0.75); // dark words on a bright sky
      layoutText();
    }

    // ---- text that flows around the sail, laid out with Pretext ----
    let PT = null, loading = null, prepCache = {}, lastKey = '', textH = 0;
    const FONT = '"Times New Roman", Times, serif';
    function prepFor(px) {
      if (!prepCache[px]) prepCache[px] = PARAS.map(p => PT.prepareWithSegments(p.text, `${p.italic ? 'italic ' : ''}${px}px ${FONT}`));
      return prepCache[px];
    }
    function layoutText(force) {
      if (!PT) return;
      if ((hold || holdFocus) && lastKey && !force) return; // keep the words still while they're being pointed at or focused
      const sw = W * S, sh = H * S;
      const vw = Math.min(sw, wrap.clientWidth || sw);   // the visible width (a few pixels may be cropped)
      const small = vw < 520, px = small ? 15 : 17, lh = Math.round(px * 1.45), gap = Math.round(lh * 0.4);
      const colW = small ? vw - 2 * Math.max(16, Math.round(vw * 0.07)) : Math.min(400, vw * 0.6);
      const L = Math.round((sw - colW) / 2), R = L + colW, pad = Math.round(px * 0.8);
      // Sit the text just above where the sail reaches on a crest, so the sail
      // pushes into its last lines each time the boat rides up.
      const crestTop = (BASE - wv.A1 * (1 + wv.ST) - wv.A2 - wv.A3 - 35) * S;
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
      col = { l: L, r: R };
      textRect = { l: Math.min(...out.map(o => o.x)), r: Math.max(...out.map(o => o.x + o.w)), t: y0, b: y };
      const key = px + '|' + out.map(o => o.x + ',' + o.y + ',' + o.text).join('|');
      if (key === lastKey) return;
      lastKey = key;
      flow.innerHTML = out.map(o => {
        const p = PARAS[o.pi];
        return `<span class="ln${p.italic ? ' it' : ''}" style="left:${o.x}px;top:${o.y}px;font-size:${px}px;line-height:${lh}px">${linkify(p, o.text)}</span>`;
      }).join('');
    }
    flow.addEventListener('focusin', () => { holdFocus = true; });
    flow.addEventListener('focusout', () => { holdFocus = false; });
    return {
      render, reset,
      point(x, y) { // pointing at the words holds them still; pointing anywhere else steers the boat
        const px = x * S, py = y * S;
        hold = !!textRect && px > textRect.l - 24 && px < textRect.r + 24 && py > textRect.t - 16 && py < textRect.b + 16;
        if (!hold) tx = clamp(x, 24, W - 24);
      },
      leave() { tx = null; hold = false; },
      relayout() { lastKey = ''; textH = 0; layoutText(true); },
      loadText() { // until Pretext is ready (or if it fails) the plain text stays on the page
        loading = loading || import('/assets/vendor/pretext/layout.js').then(m => { PT = m; }, e => { console.warn('Pretext did not load; the text stays as it is.', e); });
        return loading.then(() => { if (PT) { showIntro(false); lastKey = ''; layoutText(true); } });
      },
    };
  }

  // ---------- sizing, controls, loop ----------
  // About 140 scene pixels to the screen's shorter side (100 on tall screens, so
  // the boat is bigger there), rounded up and centered; a few pixels may be cropped.
  let sea = null;
  function fit() {
    const vw = wrap.clientWidth, vh = wrap.clientHeight;
    const s = Math.max(2, Math.round(Math.min(vw, vh) / (vh > vw * 1.25 ? 100 : 140)));
    const w = Math.ceil(vw / s), h = Math.ceil(vh / s);
    S = s;
    inner.style.left = Math.floor((vw - w * s) / 2) + 'px'; inner.style.top = Math.floor((vh - h * s) / 2) + 'px';
    inner.style.width = w * s + 'px'; inner.style.height = h * s + 'px';
    if (w !== W || h !== H || !sea) {
      W = w; H = h; pix.width = W; pix.height = H;
      image = pctx.createImageData(W, H); buf = new Uint32Array(image.data.buffer);
      sea = makeSea();
      sea.loadText();
    } else sea.relayout();
    draw(tNow);
  }
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start = performance.now(), last = 0, tNow = 0, visible = true, revealedOnce = false;
  function draw(t) { tNow = t; sea.render(t); pctx.putImageData(image, 0, 0); }
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - (tick.prev || now)) / 1000); tick.prev = now;
    // ease toward the sliders (also while hidden, so the scene is settled when seen again)
    weather += (weatherTarget - weather) * Math.min(1, dt * 2.5);
    time += (timeTarget - time) * Math.min(1, dt * 1.6);
    if (!visible || document.hidden) return;
    if (reduce) { // no animation: redraw only while the sliders are settling
      if (Math.abs(weather - weatherTarget) > 0.002 || Math.abs(time - timeTarget) > 0.002 || tick.dirty) { tick.dirty = false; draw(tNow); }
      return;
    }
    if (now - last < 33) return;
    last = now;
    draw((now - start) / 1000);
  }

  // the controls
  const WEATHER_WORDS = ['calm', 'breezy', 'rough', 'squally', 'stormy'];
  const TIME_WORDS = { 0: 'night', 0.5: 'twilight', 1: 'day' };
  const weatherWord = v => WEATHER_WORDS[Math.min(4, Math.floor(v * 5))];
  const nav = document.createElement('div');
  nav.className = 'sea-controls'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Weather and time of day');
  nav.innerHTML =
    `<label class="ctl"><span class="name">weather</span><input type="range" id="sea-weather" min="0" max="100" step="1"><output for="sea-weather"></output></label>` +
    `<label class="ctl"><span class="name">time</span><input type="range" id="sea-time" min="0" max="2" step="1"><output for="sea-time"></output></label>`;
  wrap.after(nav);
  const wIn = nav.querySelector('#sea-weather'), tIn = nav.querySelector('#sea-time');
  const [wOut, tOut] = nav.querySelectorAll('output');
  function syncControls() {
    wIn.value = Math.round(weatherTarget * 100); tIn.value = timeTarget * 2;
    wOut.textContent = weatherWord(weatherTarget); tOut.textContent = TIME_WORDS[timeTarget];
    wIn.setAttribute('aria-valuetext', wOut.textContent); tIn.setAttribute('aria-valuetext', tOut.textContent);
  }
  // with reduce motion on, slider changes apply at once instead of easing
  wIn.addEventListener('input', () => { weatherTarget = wIn.value / 100; if (reduce) weather = weatherTarget; store('seaWeather', weatherTarget); syncControls(); tick.dirty = true; });
  tIn.addEventListener('input', () => { timeTarget = tIn.value / 2; if (reduce) time = timeTarget; store('seaTime', timeTarget); syncControls(); tick.dirty = true; });
  syncControls();

  const pos = e => { const r = inner.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  root.addEventListener('pointermove', e => sea && sea.point(...pos(e)));
  root.addEventListener('pointerdown', e => { if (sea && !e.target.closest('a')) sea.point(...pos(e)); });
  root.addEventListener('pointerleave', () => sea && sea.leave());
  if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(en => (visible = en.isIntersecting))).observe(root);
  if ('ResizeObserver' in window) new ResizeObserver(() => fit()).observe(wrap); else addEventListener('resize', fit);

  fit();
  // the live scene is composed for this screen, so it fades in over the still
  inner.style.opacity = '0';
  requestAnimationFrame(() => { inner.style.transition = 'opacity .35s ease'; inner.style.opacity = '1'; });
  setTimeout(() => { if (still) still.hidden = true; inner.style.transition = ''; }, 450);
  requestAnimationFrame(tick);

  // used by _tools/make-stills.js to save the default scene's first frame as a PNG
  window.__seaStill = () => {
    const keep = [weather, time]; weather = DEFAULTS.weather; time = DEFAULTS.time;
    sea.reset(); sea.render(0); pctx.putImageData(image, 0, 0);
    const url = pix.toDataURL('image/png');
    [weather, time] = keep; sea.reset(); draw(tNow);
    return url;
  };
})();
