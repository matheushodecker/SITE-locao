// Interface sobre a cena: textos do herói, trilho de etapas, cabeçalho, página do projeto e formulário.
import { clamp, lerp, smoothstep } from './world/noise.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export function initUI({ board }) {
  const tour = $('#tour');
  const header = $('#siteHeader');
  const heroUi = $('#heroUi');
  const rail = $('#rail');
  const railBtns = $$('button', rail);
  const lume = $('#lume');
  const lumeImg = $('#lumeImg');
  const stops = [0, 0.12, 0.31, 0.5, 0.7, 0.88];

  const tourSpan = () => tour.offsetHeight - innerHeight;
  function goTo(p) {
    const top = tour.offsetTop + tourSpan() * clamp(p, 0, 1);
    scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) {
      e.preventDefault();
      goTo(parseFloat(g.dataset.goto));
      return;
    }
    const b = e.target.closest('[data-board]');
    if (b) {
      e.preventDefault();
      board.scrollTo(b.dataset.board);
      return;
    }
    const c = e.target.closest('[data-copy]');
    if (c) {
      const text = c.dataset.copy;
      const done = () => {
        c.textContent = 'Copiado';
        setTimeout(() => (c.textContent = 'Copiar'), 1600);
      };
      try {
        navigator.clipboard.writeText(text).then(done, () => selectText(c.previousElementSibling));
      } catch {
        selectText(c.previousElementSibling);
      }
    }
  });

  function selectText(el) {
    if (!el) return;
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  // cabeçalho conforme a posição na página
  function onScroll() {
    const end = tour.offsetTop + tour.offsetHeight - innerHeight;
    const y = scrollY;
    const p = clamp((y - tour.offsetTop) / tourSpan(), 0, 1);
    header.classList.toggle('is-hidden', p > 0.84 && y < end + innerHeight * 0.9);
    header.classList.toggle('is-solid', y >= end + innerHeight * 0.9);
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // formulário (demonstrativo: não envia dados para lugar nenhum)
  const form = $('#contactForm');
  const status = $('#formStatus');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = form.nome.value.trim();
    const email = form.email.value.trim();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      status.textContent = 'Preencha seu nome e um e-mail válido.';
      (!name ? form.nome : form.email).focus();
      return;
    }
    status.textContent = `Obrigado, ${name.split(' ')[0]}. Este é um site demonstrativo: conecte o formulário ao seu e-mail para receber os pedidos.`;
    form.reset();
  });

  let lastRail = -1;
  function tourProgress(p) {
    const h = 1 - smoothstep(0.012, 0.06, p);
    heroUi.style.opacity = h.toFixed(3);
    heroUi.style.visibility = h <= 0.001 ? 'hidden' : 'visible';
    rail.classList.toggle('is-on', p > 0.02 && p < 0.9);
    let idx = 0;
    stops.forEach((s, i) => { if (p >= s) idx = i; });
    if (idx !== lastRail) {
      railBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));
      lastRail = idx;
    }
  }

  // a página do projeto cresce a partir da tela do notebook
  let lumeState = '';
  function lumeOverlay(p, rect, W, H) {
    const a = smoothstep(0.862, 0.895, p);
    if (a <= 0 || (!rect && p < 0.99)) {
      if (lumeState !== 'off') {
        lume.style.visibility = 'hidden';
        lume.inert = true;
        lumeState = 'off';
      }
      return;
    }
    lume.style.visibility = 'visible';
    lume.style.opacity = a.toFixed(3);
    if (p >= 0.997 || !rect) {
      if (lumeState !== 'full') {
        lume.style.transform = 'none';
        lume.style.clipPath = 'none';
        lume.inert = false;
        lumeState = 'full';
      }
      return;
    }
    lumeState = 'grow';
    lume.inert = true;
    const k = smoothstep(0.925, 0.993, p);
    const x0 = lerp(rect[0], 0, k), y0 = lerp(rect[1], 0, k);
    const x1 = lerp(rect[2], W, k), y1 = lerp(rect[3], H, k);
    const s = Math.max((x1 - x0) / W, (y1 - y0) / H, 0.001);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const lx0 = (x0 - cx) / s + W / 2, lx1 = (x1 - cx) / s + W / 2;
    const ly0 = (y0 - cy) / s + H / 2, ly1 = (y1 - cy) / s + H / 2;
    const rad = lerp(6, 0, k) / s;
    lume.style.transform = `translate3d(${(cx - W / 2).toFixed(2)}px, ${(cy - H / 2).toFixed(2)}px, 0) scale(${s.toFixed(5)})`;
    lume.style.clipPath = `inset(${ly0.toFixed(1)}px ${(W - lx1).toFixed(1)}px ${(H - ly1).toFixed(1)}px ${lx0.toFixed(1)}px round ${rad.toFixed(1)}px)`;
  }

  return {
    tourProgress,
    lumeOverlay,
    goTo,
    setLumeImage(url) {
      if (!url) return;
      lumeImg.closest('picture')?.querySelectorAll('source').forEach((el) => el.remove());
      lumeImg.src = url;
    },
    setRender(key, url) { if (url) $$(`[data-render="${key}"]`).forEach((img) => (img.src = url)); },
    setIso(svg) { $$('[data-iso]').forEach((el) => (el.innerHTML = svg)); },
  };
}
