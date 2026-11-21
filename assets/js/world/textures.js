// Texturas procedurais desenhadas em <canvas>: nada de imagens externas.
import * as THREE from 'three';
import { rng } from './noise.js';

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function toTexture(c, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = aniso;
  return t;
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + amt))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

function speckle(ctx, w, h, r, count, alpha = 0.08) {
  for (let i = 0; i < count; i++) {
    const v = r() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 2.5;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

// Pedra em fiadas irregulares (quartzito claro), tileável. 1 tile = 4 m.
export function stone(seed = 3, palette) {
  const S = 1024;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  const tones = palette || ['#cbbfa9', '#b9ad97', '#d8cdb8', '#a89c87', '#c4b59c', '#998d7a', '#d3c3a5', '#b3a58e'];
  ctx.fillStyle = '#5c5448';
  ctx.fillRect(0, 0, S, S);
  let y = 0;
  const rows = [];
  while (y < S) {
    let hgt = 46 + Math.floor(r() * 70);
    if (S - y - hgt < 46) hgt = S - y;
    rows.push([y, hgt]);
    y += hgt;
  }
  for (const [ry, rh] of rows) {
    let x = -Math.floor(r() * 160);
    while (x < S) {
      const bw = 90 + Math.floor(r() * 190);
      const base = pick(r, tones);
      for (const ox of [0, S, -S]) {
        const bx = x + ox;
        if (bx + bw < 0 || bx > S) continue;
        const g = ctx.createLinearGradient(bx, ry, bx + bw * 0.4, ry + rh);
        g.addColorStop(0, shade(base, 0.07));
        g.addColorStop(1, shade(base, -0.09));
        ctx.fillStyle = g;
        const inset = 3 + r() * 2;
        ctx.beginPath();
        ctx.roundRect(bx + inset, ry + inset, bw - inset * 2, rh - inset * 2, 5);
        ctx.fill();
      }
      x += bw;
    }
  }
  speckle(ctx, S, S, r, 26000, 0.12);
  return c;
}

// Assoalho de madeira em réguas largas. 1 tile = 4 m.
export function planks(seed = 5, tones = ['#b7875a', '#a97a4d', '#c19362', '#9e6f44', '#b07f52']) {
  const S = 1024;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  const rowH = 64;
  for (let y = 0; y < S; y += rowH) {
    let x = -Math.floor(r() * 400);
    while (x < S) {
      const len = 300 + Math.floor(r() * 420);
      const base = pick(r, tones);
      for (const ox of [0, S]) {
        const bx = x + ox;
        ctx.fillStyle = base;
        ctx.fillRect(bx, y, len, rowH);
        for (let k = 0; k < 16; k++) {
          ctx.strokeStyle = `rgba(60,35,15,${0.05 + r() * 0.1})`;
          ctx.lineWidth = 0.6 + r() * 1.6;
          ctx.beginPath();
          const yy = y + r() * rowH;
          const ph = r() * 6;
          ctx.moveTo(bx, yy);
          for (let s = 0; s <= len; s += 24) {
            ctx.lineTo(bx + s, yy + Math.sin(s * 0.012 + ph) * 3);
          }
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(40,22,10,0.55)';
        ctx.fillRect(bx, y, 2, rowH);
      }
      x += len;
    }
    ctx.fillStyle = 'rgba(40,22,10,0.5)';
    ctx.fillRect(0, y, S, 2);
  }
  speckle(ctx, S, S, r, 9000, 0.06);
  return c;
}

// Forro de ripas de madeira.
export function slats(seed = 9) {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = '#3b2616';
  ctx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 32) {
    const base = pick(r, ['#c18f5c', '#b48252', '#cc9a66', '#ad7b4b']);
    const g = ctx.createLinearGradient(x, 0, x + 26, 0);
    g.addColorStop(0, shade(base, 0.06));
    g.addColorStop(1, shade(base, -0.12));
    ctx.fillStyle = g;
    ctx.fillRect(x + 3, 0, 24, S);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = `rgba(70,40,18,${0.08 + r() * 0.08})`;
      ctx.fillRect(x + 4 + r() * 20, 0, 1, S);
    }
  }
  return c;
}

// Telha metálica grafite com junta em pé.
export function roof() {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(21);
  ctx.fillStyle = '#2c3035';
  ctx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 64) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, 0, 3, S);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 3, 0, 3, S);
    ctx.fillStyle = `rgba(255,255,255,${0.015 + r() * 0.03})`;
    ctx.fillRect(x + 6, 0, 58, S);
  }
  speckle(ctx, S, S, r, 4000, 0.05);
  return c;
}

// Piso externo em placas grandes.
export function pavers() {
  const S = 1024;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(33);
  ctx.fillStyle = '#6d675d';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 256) {
    for (let x = 0; x < S; x += 512) {
      const off = (y / 256) % 2 ? 256 : 0;
      for (const ox of [0, S]) {
        ctx.fillStyle = pick(r, ['#bdb3a2', '#b2a895', '#c6bcab', '#aba08d']);
        ctx.fillRect(x + off - ox + 4, y + 4, 504, 248);
      }
    }
  }
  speckle(ctx, S, S, r, 20000, 0.1);
  return c;
}

// Vidro iluminado por dentro: degradê quente, silhuetas, pendentes e caixilhos.
export function windowGlow({ w = 512, h = 512, cols = 4, floors = 2, seed = 1, door = false, shelves = true, sky = 0.35 } = {}) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  const floorY = (k) => h - (h / floors) * k;
  ctx.fillStyle = '#c98236';
  ctx.fillRect(0, 0, w, h);
  for (let f = 0; f < floors; f++) {
    const y1 = floorY(f);
    const y0 = f === floors - 1 ? 0 : floorY(f + 1);
    const fh = y1 - y0;
    const ref = Math.min(fh, h / floors);
    // parede do fundo: mais escura junto ao forro, clara no meio, piso refletindo
    const wg = ctx.createLinearGradient(0, y0, 0, y1);
    wg.addColorStop(0, '#8a4a1b');
    wg.addColorStop(0.16, '#cf8236');
    wg.addColorStop(0.55, '#ffbf66');
    wg.addColorStop(0.86, '#f3a752');
    wg.addColorStop(1, '#b8702f');
    ctx.fillStyle = wg;
    ctx.fillRect(0, y0, w, fh);
    // forro de madeira com ripas
    const ch = ref * 0.08;
    const cy = y1 - ref * 0.92;
    ctx.fillStyle = '#6e3a15';
    ctx.fillRect(0, Math.max(y0, cy - ch), w, ch);
    ctx.fillStyle = 'rgba(255,190,120,0.22)';
    for (let x = 0; x < w; x += Math.max(6, w / 90)) ctx.fillRect(x, Math.max(y0, cy - ch), 2, ch);
    // luz rasante das embutidas na parede (vieiras)
    const nL = 3 + Math.floor(r() * 3);
    for (let k = 0; k < nL; k++) {
      const lx = w * ((k + 0.5) / nL) + (r() - 0.5) * w * 0.05;
      const g2 = ctx.createRadialGradient(lx, cy + ref * 0.05, 0, lx, cy + ref * 0.3, ref * 0.5);
      g2.addColorStop(0, 'rgba(255,244,214,0.75)');
      g2.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(lx - ref * 0.5, cy, ref, ref * 0.8);
      ctx.fillStyle = 'rgba(255,255,245,0.95)';
      ctx.fillRect(lx - 3, cy + 1, 6, 3);
    }
    // quadro na parede
    if (r() > 0.35) {
      const aw = w * (0.1 + r() * 0.08), ah = ref * (0.22 + r() * 0.1);
      const ax = w * (0.1 + r() * 0.7), ay = y1 - ref * 0.68;
      ctx.fillStyle = 'rgba(40,24,12,0.85)';
      ctx.fillRect(ax, ay, aw, ah);
      ctx.fillStyle = 'rgba(236,222,196,0.85)';
      ctx.fillRect(ax + 4, ay + 4, aw - 8, ah - 8);
      ctx.fillStyle = 'rgba(150,60,30,0.7)';
      ctx.beginPath();
      ctx.ellipse(ax + aw * 0.45, ay + ah * 0.5, aw * 0.25, ah * 0.28, r(), 0, Math.PI * 2);
      ctx.fill();
    }
    // estante com livros
    if (shelves && r() > 0.25) {
      const sx = w * (0.05 + r() * 0.5), sw = w * (0.18 + r() * 0.2);
      const sy = y1 - ref * 0.78, sh = ref * 0.66;
      ctx.fillStyle = 'rgba(70,38,16,0.9)';
      ctx.fillRect(sx, sy, sw, sh);
      const rows = 4;
      for (let k = 0; k < rows; k++) {
        const by = sy + (sh / rows) * k + 4;
        let bx = sx + 4;
        while (bx < sx + sw - 8) {
          const bw = 3 + r() * 6;
          const bh = (sh / rows) * (0.55 + r() * 0.3);
          ctx.fillStyle = ['#8c3b25', '#2f4858', '#d6c7a6', '#5b6b4a', '#a8763c', '#1d1f22'][Math.floor(r() * 6)];
          ctx.fillRect(bx, by + (sh / rows - 6 - bh), bw, bh);
          bx += bw + 1;
        }
        ctx.fillStyle = 'rgba(40,20,8,0.95)';
        ctx.fillRect(sx, sy + (sh / rows) * (k + 1) - 3, sw, 3);
      }
    }
    // piso de madeira com reflexo
    const fg = ctx.createLinearGradient(0, y1 - ref * 0.12, 0, y1);
    fg.addColorStop(0, '#9a5a26');
    fg.addColorStop(1, '#6a3a16');
    ctx.fillStyle = fg;
    ctx.fillRect(0, y1 - ref * 0.12, w, ref * 0.12);
    // móveis em silhueta: sofá, mesa, planta, luminária de piso
    const sofaX = w * r() * 0.55, sofaW = w * (0.26 + r() * 0.12);
    ctx.fillStyle = 'rgba(58,32,14,0.92)';
    ctx.beginPath();
    ctx.roundRect(sofaX, y1 - ref * 0.25, sofaW, ref * 0.16, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(232,214,186,0.55)';
    ctx.beginPath();
    ctx.roundRect(sofaX + 6, y1 - ref * 0.21, sofaW - 12, ref * 0.05, 5);
    ctx.fill();
    const tx = (sofaX + sofaW + w * 0.06 + r() * w * 0.2) % (w * 0.85);
    ctx.fillStyle = 'rgba(48,26,10,0.9)';
    ctx.fillRect(tx, y1 - ref * 0.22, w * 0.14, ref * 0.025);
    ctx.fillRect(tx + 4, y1 - ref * 0.2, 4, ref * 0.12);
    ctx.fillRect(tx + w * 0.14 - 8, y1 - ref * 0.2, 4, ref * 0.12);
    const px = w * (0.05 + r() * 0.9);
    ctx.fillStyle = 'rgba(26,40,22,0.92)';
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      ctx.ellipse(px + (r() - 0.5) * w * 0.05, y1 - ref * (0.2 + r() * 0.28), w * 0.022, ref * 0.06, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(30,20,12,0.9)';
    ctx.fillRect(px - w * 0.015, y1 - ref * 0.16, w * 0.03, ref * 0.12);
    // pendentes
    for (let k = 0; k < 2; k++) {
      const lx = w * (0.15 + r() * 0.7);
      const ly = cy + ref * (0.12 + r() * 0.16);
      ctx.strokeStyle = 'rgba(40,25,10,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, cy);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, w * 0.07);
      lg.addColorStop(0, 'rgba(255,255,244,1)');
      lg.addColorStop(0.18, 'rgba(255,240,200,0.9)');
      lg.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - w * 0.07, ly - w * 0.07, w * 0.14, w * 0.14);
    }
    // laje entre pavimentos
    if (f > 0) {
      ctx.fillStyle = '#17191b';
      ctx.fillRect(0, y1 - 10, w, 16);
      ctx.fillStyle = 'rgba(255,214,150,0.9)';
      ctx.fillRect(0, y1 + 6, w, 2);
    }
  }
  speckle(ctx, w, h, r, Math.round((w * h) / 60), 0.05);
  // reflexo frio do céu na parte alta do vidro
  const sg = ctx.createLinearGradient(0, 0, w * 0.3, h * 0.6);
  sg.addColorStop(0, `rgba(120,170,210,${sky})`);
  sg.addColorStop(1, 'rgba(120,170,210,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, w, h);
  // caixilhos
  ctx.fillStyle = '#141619';
  const m = Math.max(4, w / 110);
  for (let i = 0; i <= cols; i++) {
    const x = (w / cols) * i;
    ctx.fillRect(x - m / 2, 0, m, h);
  }
  ctx.fillRect(0, 0, w, m * 1.5);
  ctx.fillRect(0, h - m * 1.5, w, m * 1.5);
  for (let f = 1; f <= floors; f++) {
    const y = floorY(f) + (h / floors) * 0.78;
    if (f < floors || floors === 1) ctx.fillRect(0, y, w, m * 0.7);
  }
  if (door) {
    const dw = w / cols;
    const dx = w / 2 - dw / 2;
    ctx.fillStyle = 'rgba(255,250,235,0.35)';
    ctx.fillRect(dx + m, h - (h / floors) * 0.78, dw - 2 * m, (h / floors) * 0.78 - m);
    ctx.fillStyle = '#141619';
    ctx.fillRect(dx + dw * 0.18, h - (h / floors) * 0.45, 3, (h / floors) * 0.2);
  }
  return c;
}

// Água da piscina iluminada.
export function pool() {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(44);
  const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.7);
  g.addColorStop(0, '#8ff3ff');
  g.addColorStop(0.6, '#2fc4e6');
  g.addColorStop(1, '#0e7fa8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(220,255,255,0.35)';
  for (let i = 0; i < 140; i++) {
    ctx.lineWidth = 0.6 + r() * 1.5;
    ctx.beginPath();
    const x = r() * S, y = r() * S;
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 20 * r(), y - 18, x + 30, y + 12 * r(), x + 46 * r(), y + 4);
    ctx.stroke();
  }
  return c;
}

// Tapete com padrão geométrico.
export function rug(seed = 7, colors = ['#d9cfbf', '#b9ab95', '#6f5a45']) {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = colors[0];
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = colors[2];
  ctx.lineWidth = 10;
  ctx.strokeRect(22, 22, S - 44, S - 44);
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 44, S - 88, S - 88);
  ctx.fillStyle = colors[1];
  for (let y = 70; y < S - 70; y += 38) {
    for (let x = 70; x < S - 70; x += 38) {
      if ((x + y) % 76 === 0) ctx.fillRect(x, y, 18, 18);
    }
  }
  speckle(ctx, S, S, r, 18000, 0.12);
  return c;
}

// Tapete persa para o estúdio.
export function persian() {
  const S = 512;
  const c = canvas(S);
  const ctx = c.getContext('2d');
  const r = rng(77);
  ctx.fillStyle = '#7a2f2a';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#d8c4a0';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, S - 32, S - 32);
  ctx.fillStyle = '#2c3a5a';
  ctx.fillRect(36, 36, S - 72, S - 72);
  ctx.fillStyle = '#8f3b33';
  ctx.fillRect(56, 56, S - 112, S - 112);
  ctx.save();
  ctx.translate(S / 2, S / 2);
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#d8c4a0';
    ctx.beginPath();
    ctx.moveTo(0, -150);
    ctx.lineTo(40, -60);
    ctx.lineTo(0, -20);
    ctx.lineTo(-40, -60);
    ctx.fill();
  }
  ctx.fillStyle = '#2c3a5a';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  speckle(ctx, S, S, r, 30000, 0.15);
  return c;
}

// Quadro abstrato em pinceladas largas.
export function painting(seed = 4, palette = ['#1b1b1b', '#b5462e', '#c9a46a', '#3a4d63']) {
  const W = 512, H = 640;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  ctx.fillStyle = '#efe9df';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = pick(r, palette);
    ctx.globalAlpha = 0.55 + r() * 0.45;
    ctx.lineWidth = 8 + r() * 46;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const x = W * (0.15 + r() * 0.7), y = H * (0.15 + r() * 0.7);
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (r() - 0.5) * 300, y + (r() - 0.5) * 300, x + (r() - 0.5) * 260, y + (r() - 0.5) * 260);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, W, H, r, 12000, 0.06);
  return c;
}

// Letreiro gigante: texto branco sobre fundo transparente, recortado na altura das maiúsculas.
export function wordmark(text, font) {
  const W = 4096;
  const probe = canvas(16).getContext('2d');
  const setFont = (ctx, s) => {
    ctx.font = `900 ${s}px ${font}`;
    if ('fontStretch' in ctx) ctx.fontStretch = 'semi-expanded';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${-s * 0.015}px`;
  };
  setFont(probe, 600);
  const w0 = probe.measureText(text).width;
  const size = (600 * W * 0.97) / w0;
  setFont(probe, size);
  const m = probe.measureText(text);
  const asc = Math.ceil(m.actualBoundingBoxAscent || size * 0.72);
  const pad = Math.ceil(size * 0.04);
  const H = asc + pad * 2;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  setFont(ctx, size);
  const g = ctx.createLinearGradient(0, pad, 0, H - pad);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#e4eff6');
  ctx.fillStyle = g;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, (W - m.width) / 2, H - pad);
  return { canvas: c, aspect: W / H, pad: pad / H };
}

// Silhueta de pinheiro para billboards cruzados (fundo transparente).
export function pineSprite(seed = 1) {
  const W = 256, H = 512;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  const cx = W / 2;
  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(cx - 4, H * 0.82, 8, H * 0.18);
  const tiers = 9 + Math.floor(r() * 4);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const yBase = H * (0.86 - t * 0.8);
    const halfW = (W * 0.46) * Math.pow(1 - t, 0.85) * (0.85 + r() * 0.3) + 6;
    const hgt = H * 0.16 * (1 - t * 0.5);
    const g = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
    const a = 0.85 + r() * 0.15;
    g.addColorStop(0, `rgba(44,78,66,${a})`);
    g.addColorStop(0.45, `rgba(23,44,36,${a})`);
    g.addColorStop(1, `rgba(13,27,24,${a})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, yBase - hgt);
    const steps = 9;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const x = cx + halfW * u;
      const y = yBase - hgt * (1 - u) + (k % 2 ? -r() * 10 : r() * 8);
      ctx.lineTo(x + (k % 2 ? -r() * 8 : 0), y);
    }
    for (let k = steps; k >= 0; k--) {
      const u = k / steps;
      const x = cx - halfW * u;
      const y = yBase - hgt * (1 - u) + (k % 2 ? -r() * 10 : r() * 8);
      ctx.lineTo(x + (k % 2 ? r() * 8 : 0), y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#152a22';
  ctx.beginPath();
  ctx.moveTo(cx - 3, H * 0.08);
  ctx.lineTo(cx, H * 0.0);
  ctx.lineTo(cx + 3, H * 0.08);
  ctx.fill();
  return c;
}

// Leque de luz de arandela na parede (usado com mistura aditiva).
export function lightWash() {
  const W = 128, H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(W / 2, 6, 2, W / 2, 40, H * 0.85);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 0);
  ctx.lineTo(W / 2 + 6, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  return c;
}

// Teclado: teclas claras sobre base de alumínio.
export function keyboard() {
  const W = 512, H = 150;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9bdc2';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f4f4f2';
  const rows = 5, cols = 14;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const kw = (W - 20) / cols;
      if (r === 4 && k > 3 && k < 10) continue;
      ctx.beginPath();
      ctx.roundRect(10 + k * kw + 2, 8 + r * ((H - 16) / rows) + 2, kw - 4, (H - 16) / rows - 4, 3);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.roundRect(10 + 4 * ((W - 20) / cols) + 2, 8 + 4 * ((H - 16) / rows) + 2, 6 * ((W - 20) / cols) - 4, (H - 16) / rows - 4, 3);
  ctx.fill();
  return c;
}
