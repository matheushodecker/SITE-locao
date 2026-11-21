// Interface sobre a cena: textos do herói, trilho de etapas, cabeçalho, página do projeto e formulário.
import { clamp, lerp, smoothstep } from './world/noise.js';

const $ = (s, el = document) => el.querySelector(s);
// O passeio termina antes do fim da seção: os últimos 8% da rolagem seguram a página do projeto na tela.
export const HOLD = 0.92;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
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
    const raw = p >= 1 ? 0.97 : clamp(p, 0, 1) * HOLD;
    const top = tour.offsetTop + tourSpan() * raw;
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
    const p = clamp((y - tour.offsetTop) / tourSpan() / HOLD, 0, 1);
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

  // a página do projeto aparece quando a tela do notebook preenche a janela; os textos entram em seguida
  let lumeOn = null;
  let lumeTimer = 0;
  function lumeOverlay(full) {
    if (full === lumeOn) return;
    lumeOn = full;
    clearTimeout(lumeTimer);
    lume.style.visibility = full ? 'visible' : 'hidden';
    lume.inert = !full;
    if (full) lumeTimer = setTimeout(() => lume.classList.add('is-in'), 60);
    else lume.classList.remove('is-in');
  }

  // títulos dos capítulos: palavras sobem de dentro de uma máscara
  function prepareChapter(c) {
    if (!c.el) return c;
    const h = $('h2', c.el);
    const words = h.textContent.trim().split(/\s+/);
    h.innerHTML = words.map((w) => `<span class="w"><span>${w}</span></span>`).join(' ');
    c.words = [...h.querySelectorAll('.w > span')];
    c.rest = [...c.el.querySelectorAll('p')];
    c.state = -1;
    return c;
  }

  function chapterProgress(c, p) {
    if (!c.el) return;
    const kin = smoothstep(c.from, c.from + 0.04, p);
    const kout = smoothstep(c.to - 0.03, c.to, p);
    const on = kin > 0 && kout < 1;
    if (!on && c.state === 0) return;
    c.state = on ? 1 : 0;
    c.el.style.visibility = on ? 'visible' : 'hidden';
    c.words.forEach((w, i) => {
      const a = easeOut(clamp(kin * 1.7 - i * 0.22, 0, 1));
      const b = easeOut(clamp(kout * 1.6 - i * 0.12, 0, 1));
      w.style.transform = `translate3d(0, ${((1 - a) * 108 - b * 108).toFixed(2)}%, 0)`;
    });
    const r = smoothstep(c.from + 0.015, c.from + 0.045, p) * (1 - kout);
    c.rest.forEach((el) => {
      el.style.opacity = r.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - r) * 12).toFixed(1)}px, 0)`;
    });
  }

  return {
    tourProgress,
    lumeOverlay,
    prepareChapter,
    chapterProgress,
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
