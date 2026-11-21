// Prancha do projeto: gráficos desenhados a partir dos dados e rolagem horizontal em telas largas.
import { clamp } from './world/noise.js';

const $ = (s, el = document) => el.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';

const SUN = [
  ['J', 148], ['F', 150], ['M', 162], ['A', 178], ['M', 196], ['J', 206],
  ['J', 220], ['A', 214], ['S', 172], ['O', 160], ['N', 142], ['D', 136],
];
const PROGRAM = [
  ['Suítes (4)', 146],
  ['Estar e jantar', 160],
  ['Spa e piscina', 120],
  ['Apoio e circulação', 122],
  ['Cozinha', 48],
  ['Estúdio', 32],
  ['Varandas cobertas', 52],
];

function el(name, attrs, parent) {
  const n = document.createElementNS(SVGNS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

function drawSun() {
  const svg = $('#sunChart');
  if (!svg) return;
  const x0 = 26, x1 = 296, yb = 112, top = 22, max = 240;
  const y = (v) => yb - (v / max) * (yb - top);
  const axis = el('g', { 'font-family': 'JetBrains Mono, monospace', 'font-size': 8, fill: 'var(--ink)', 'fill-opacity': 0.6 }, svg);
  const unit = el('text', { x: 0, y: 10 }, axis);
  unit.textContent = 'h/mês';
  for (const v of [0, 100, 200]) {
    el('path', { d: `M${x0} ${y(v)}H${x1}`, stroke: 'var(--ink)', 'stroke-opacity': v ? 0.12 : 0.4 }, svg);
    const t = el('text', { x: 0, y: y(v) + 3 }, axis);
    t.textContent = v;
  }
  const bars = el('g', {}, svg);
  const labels = el('g', { 'font-family': 'JetBrains Mono, monospace', 'font-size': 8, fill: 'var(--ink)', 'fill-opacity': 0.7, 'text-anchor': 'middle' }, svg);
  const slot = (x1 - x0) / SUN.length;
  SUN.forEach(([m, v], i) => {
    const bx = x0 + i * slot + slot * 0.2;
    el('rect', { x: bx.toFixed(1), y: y(v).toFixed(1), width: (slot * 0.6).toFixed(1), height: (yb - y(v)).toFixed(1), fill: v >= 200 ? 'var(--clay-deep)' : 'var(--ink)' }, bars);
    const t = el('text', { x: (bx + slot * 0.3).toFixed(1), y: 126 }, labels);
    t.textContent = m;
  });
}

function drawProgram() {
  const ul = $('#programBars');
  if (!ul) return;
  const max = Math.max(...PROGRAM.map((p) => p[1]));
  const total = PROGRAM.reduce((s, p) => s + p[1], 0);
  ul.innerHTML =
    PROGRAM.map(([name, v]) => `<li><span>${name}</span><b>${v} m²</b><span class="bar"><i style="width:${((v / max) * 100).toFixed(1)}%"></i></span></li>`).join('') +
    `<li class="total"><span>Total</span><b>${total} m²</b></li>`;
}

export function initBoard() {
  drawSun();
  drawProgram();
  const section = $('#board');
  const track = $('#boardTrack');
  const bar = $('#boardBar');
  const mq = matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)');
  let horizontal = false;
  let dist = 0;

  function layout() {
    horizontal = mq.matches;
    section.classList.toggle('is-horizontal', horizontal);
    track.style.transform = '';
    if (horizontal) {
      dist = Math.max(0, track.scrollWidth - innerWidth);
      section.style.height = `${dist + innerHeight}px`;
    } else {
      section.style.height = '';
      dist = 0;
    }
    onScroll();
  }

  function onScroll() {
    if (!horizontal) return;
    const r = section.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, dist), 0, 1);
    track.style.transform = `translate3d(${(-p * dist).toFixed(1)}px, 0, 0)`;
    if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
  }

  function scrollTo(id) {
    const panel = document.getElementById(id);
    if (!panel) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (!horizontal) {
      window.scrollTo({ top: panel.getBoundingClientRect().top + scrollY - 40, behavior });
      return;
    }
    const x = Math.min(panel.offsetLeft, dist);
    window.scrollTo({ top: section.offsetTop + x, behavior });
  }

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', layout);
  if (mq.addEventListener) mq.addEventListener('change', layout);
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  return { scrollTo, layout };
}
