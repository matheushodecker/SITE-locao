// Mirante: passeio 3D guiado pela rolagem + prancha do projeto.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { buildExterior } from './world/exterior.js';
import { buildInterior } from './world/interior.js';
import { createTour, CHAPTERS, SWITCH } from './world/tour.js';
import { createStills, SHOTS, isoSVG } from './world/renders.js';
import { clamp, smoothstep, lerp } from './world/noise.js';
import { initBoard } from './board.js';
import { initUI } from './ui.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = Math.min(screen.width, screen.height) < 700 || matchMedia('(pointer: coarse)').matches;

const loader = $('#loader');
const loaderBar = $('#loaderBar');
const loaderPct = $('#loaderPct');
let shownPct = 0;
function progress(p) {
  shownPct = Math.max(shownPct, p);
  loaderBar.style.transform = `scaleX(${shownPct / 100})`;
  loaderPct.textContent = String(Math.round(shownPct)).padStart(2, '0');
}
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
function loadImage(src, timeout = 15000) {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(null), timeout);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = src;
  });
}

const board = initBoard();
const ui = initUI({ board });

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

async function start() {
  progress(4);
  if (!webglOK()) return fallback();
  try {
    await Promise.race([
      Promise.all([document.fonts.load('900 64px Archivo'), document.fonts.load('400 16px Archivo'), document.fonts.load('400 12px "JetBrains Mono"')]),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch { /* segue com fontes do sistema */ }
  progress(10);
  await frame();

  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // resolução real da tela (até 2×); cai sozinha se o aparelho não acompanhar
  let PR = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(PR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const stage = $('#stage');
  const size = () => ({ w: stage.clientWidth || innerWidth, h: stage.clientHeight || innerHeight });
  let { w: W, h: H } = size();
  renderer.setSize(W, H, false);

  const ext = buildExterior({ renderer, quality: isSmall ? 'low' : 'high', font: 'Archivo, "Arial Black", sans-serif' });
  progress(34);
  await frame();
  const int = buildInterior(renderer);
  progress(48);
  await frame();
  const tour = createTour({ screen: int.screen });
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 4000);

  // ---------- paisagens das janelas (renderizadas a partir da cena externa) ----------
  const stills = createStills(renderer);
  ext.wordmark.visible = false;
  const upd = (c) => ext.update(2, c);
  const bw = isSmall ? 1400 : 2048;
  int.setBackdrops({
    mountain: stills.toTexture(ext.scene, SHOTS.backMountain(), bw, bw / 2, upd),
    lake: stills.toTexture(ext.scene, SHOTS.backLake(), bw, bw / 2, upd),
  });
  progress(60);
  await frame();

  // ---------- imagens pré-renderizadas (assets/renders) ----------
  const heroImg = await loadImage('assets/renders/lume-hero.jpg');
  if (heroImg) {
    int.setScreen(heroImg);
  } else {
    // sem os arquivos: gera na hora, em qualidade menor
    const url = await stills.still(ext.scene, SHOTS.hero(16 / 10), 1600, 1000, { before: upd });
    ui.setLumeImage(url, true);
    const img = await loadImage(url);
    if (img) int.setScreen(img);
  }
  progress(78);
  ui.setIso(isoSVG(ext.isoMeshes));
  ext.wordmark.visible = true;
  progress(90);
  await frame();

  // ---------- pós-processamento ----------
  const rt = new THREE.WebGLRenderTarget(W * PR, H * PR, { type: THREE.HalfFloatType, samples: isSmall ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  const pass = new RenderPass(ext.scene, camera);
  composer.addPass(pass);
  // oclusão de ambiente nos interiores (só em computadores)
  let ao = null;
  if (!isSmall) {
    ao = new GTAOPass(int.scene, camera, W * PR, H * PR);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.8;
    ao.updateGtaoMaterial({ radius: 0.8, thickness: 1, distanceExponent: 1.4, scale: 1, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    ao.enabled = false;
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.45, 0.5, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.3 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float vignette; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 d = vUv - 0.5;
        c.rgb *= 1.0 - vignette * dot(d, d) * 2.2;
        c.rgb += (hash(gl_FragCoord.xy * 0.013) - 0.5) * 0.012;
        gl_FragColor = c;
      }`,
  });
  composer.addPass(grade);
  const reflScale = isSmall ? 0.42 : 0.5;
  function applySize() {
    renderer.setPixelRatio(PR);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(PR);
    composer.setSize(W, H);
    ext.setReflectionSize(W * PR * reflScale, H * PR * reflScale);
  }
  applySize();

  const resize = () => {
    const s = size();
    if (s.w === W && Math.abs(s.h - H) < 2) return;
    W = s.w;
    H = s.h;
    applySize();
  };
  addEventListener('resize', resize);

  // qualidade adaptativa: se os quadros demorarem, desliga a oclusão e depois reduz a resolução
  const perf = { frames: 0, time: 0, cooldown: 2.5, aoAllowed: !!ao };
  function watchPerf(dt) {
    if (perf.cooldown > 0) {
      perf.cooldown -= dt;
      return;
    }
    perf.frames++;
    perf.time += dt;
    if (perf.frames < 45) return;
    const avg = perf.time / perf.frames;
    perf.frames = 0;
    perf.time = 0;
    if (avg < 0.028) return;
    if (perf.aoAllowed) {
      perf.aoAllowed = false;
    } else if (PR > 1) {
      PR = Math.max(1, PR - 0.25);
      applySize();
    }
    perf.cooldown = 1.5;
  }
  progress(100);

  // ---------- passeio ----------
  const tourEl = $('#tour');
  const flash = $('#flash');
  const chapters = CHAPTERS.map((c) => ({ ...c, el: $(`[data-chapter="${c.id}"]`) }));
  let target = 0;
  let cur = 0;
  let intro = reduceMotion ? 1 : 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  const readScroll = () => {
    const r = tourEl.getBoundingClientRect();
    const span = tourEl.offsetHeight - innerHeight;
    target = clamp(-r.top / span, 0, 1);
    return r;
  };
  readScroll();
  cur = target;

  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const sw = 0.318 / 2, sh = 0.2 / 2;
  const local = [[-sw, -sh], [sw, -sh], [sw, sh], [-sw, sh]];
  function screenRect() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    local.forEach(([x, y], i) => {
      corners[i].set(x, y, 0).applyMatrix4(int.screen.matrixWorld).project(camera);
      const px = (corners[i].x * 0.5 + 0.5) * W;
      const py = (-corners[i].y * 0.5 + 0.5) * H;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px);
      y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    });
    return [x0, y0, x1, y1];
  }

  const heroCamObj = new THREE.PerspectiveCamera(36, 1, 0.1, 4000);
  let wmAspect = 0;
  const t0 = performance.now();
  let last = performance.now();
  let lastScene = null;
  let visible = true;
  let jumping = false;

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const rect = readScroll();
    visible = rect.bottom > 0;
    const k = jumping || reduceMotion ? 1 : 1 - Math.exp(-dt * 4.2);
    cur += (target - cur) * k;
    if (Math.abs(target - cur) < 0.00005) cur = target;
    if (intro < 1) intro = Math.min(1, intro + dt / 2.8);
    const t = (now - t0) / 1000;

    ui.tourProgress(cur, intro);
    // capítulos
    for (const c of chapters) {
      if (!c.el) continue;
      const a = smoothstep(c.from, c.from + 0.03, cur) * (1 - smoothstep(c.to - 0.03, c.to, cur));
      c.el.style.opacity = a.toFixed(3);
      c.el.style.transform = `translate3d(0, ${(1 - a) * 18}px, 0)`;
      c.el.classList.toggle('is-on', a > 0.5);
    }
    // clarão ao atravessar a porta
    const fl = smoothstep(SWITCH - 0.028, SWITCH - 0.004, cur) * (1 - smoothstep(SWITCH + 0.004, SWITCH + 0.03, cur));
    flash.style.opacity = fl.toFixed(3);

    // tela do notebook → página do projeto
    const full = cur >= 0.997;
    if (!visible) return;
    const aspect = W / H;
    const { which, look } = tour.apply(camera, cur, aspect);
    if (which === 'ext') {
      const heroW = 1 - smoothstep(0.0, 0.08, cur);
      const ease = 1 - Math.pow(1 - intro, 3);
      pointer.sx += (pointer.x - pointer.sx) * 0.05;
      pointer.sy += (pointer.y - pointer.sy) * 0.05;
      if (heroW > 0) {
        camera.position.x += pointer.sx * 1.6 * heroW;
        camera.position.y += (-pointer.sy * 0.7 + (1 - ease) * 7) * heroW;
        camera.position.z += (1 - ease) * 26 * heroW;
        look.y += (1 - ease) * 4 * heroW;
        camera.lookAt(look);
      }
      if (Math.abs(aspect - wmAspect) > 0.005) {
        const h = tour.hero(aspect);
        heroCamObj.position.copy(h.pos);
        heroCamObj.fov = h.fov;
        heroCamObj.aspect = aspect;
        ext.fitWordmark(heroCamObj, h.wordBase);
        wmAspect = aspect;
      }
      const wa = smoothstep(0.12, 0.62, intro);
      ext.wordmark.material.opacity = wa;
      ext.wordmark.position.y = ext.wordmark.userData.baseY - (1 - wa) * 2.5;
      ext.update(t, camera);
    } else {
      int.update(t);
    }
    if (which !== lastScene) {
      pass.scene = which === 'ext' ? ext.scene : int.scene;
      lastScene = which;
    }
    if (ao) ao.enabled = which === 'int' && perf.aoAllowed;
    ui.lumeOverlay(cur, which === 'int' && cur > 0.84 ? screenRect() : null, W, H);
    grade.uniforms.time.value = t % 10;
    if (full && Math.abs(target - cur) < 0.0001) return; // a página do projeto cobre o canvas
    composer.render(dt);
    watchPerf(dt);
  }


  window.__mirante = {
    jump(p) {
      const span = tourEl.offsetHeight - innerHeight;
      scrollTo(0, tourEl.offsetTop + span * p);
      jumping = true;
      intro = 1;
      setTimeout(() => (jumping = false), 400);
    },
  };

  await frame();
  root.classList.add('is-ready');
  loader.classList.add('is-done');
  setTimeout(() => loader.remove(), 1400);
  requestAnimationFrame((n) => {
    last = n;
    tick(n);
  });
  window.__done = true;
}

function fallback() {
  root.classList.add('no-webgl', 'is-ready');
  progress(100);
  loader.classList.add('is-done');
  setTimeout(() => loader.remove(), 1200);
  window.__done = true;
}

start().catch((err) => {
  console.error(err);
  fallback();
});
