// Gera as imagens pré-renderizadas do site a partir do modelo 3D, com qualidade de "render final":
// supersampling 2×, sombras suaves, oclusão de ambiente (GTAO) e bloom.
// Abra tools/bake.html num servidor local e baixe as imagens para assets/renders/.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildExterior } from '../assets/js/world/exterior.js';
import { buildInterior } from '../assets/js/world/interior.js';
import { SHOTS, createStills } from '../assets/js/world/renders.js';

const params = new URLSearchParams(location.search);
const SS = +(params.get('ss') || 2); // fator de supersampling
const only = params.get('only') ? params.get('only').split(',') : null;
const log = (t) => { document.getElementById('log').textContent += t + '\n'; };

const JOBS = [
  { name: 'lume-hero', scene: 'ext', w: 2560, h: 1440, cam: () => SHOTS.hero(16 / 9), ao: { radius: 1.6, thickness: 2 } },
  { name: 'lume-hero-portrait', scene: 'ext', w: 1170, h: 2340, cam: () => SHOTS.hero(0.5), ao: { radius: 1.6, thickness: 2 } },
  { name: 'aerial', scene: 'ext', w: 2000, h: 1500, cam: () => SHOTS.aerial(), ao: { radius: 2.4, thickness: 3 } },
  { name: 'great', scene: 'int', w: 1800, h: 1350, view: 'great', ao: { radius: 0.9, thickness: 1 } },
  { name: 'kitchen', scene: 'int', w: 1800, h: 1350, view: 'kitchen', ao: { radius: 0.9, thickness: 1 } },
  { name: 'study', scene: 'int', w: 1800, h: 1350, view: 'study', ao: { radius: 0.7, thickness: 1 } },
];

async function main() {
  await Promise.race([document.fonts.load('900 64px Archivo'), new Promise((r) => setTimeout(r, 3000))]);
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const ext = buildExterior({ renderer, quality: 'high', font: 'Archivo, "Arial Black", sans-serif' });
  const int = buildInterior(renderer);
  ext.wordmark.visible = false;
  ext.enableShadows();
  int.enableShadows();

  // paisagens das janelas em alta resolução
  const stills = createStills(renderer);
  const upd = (c) => ext.update(2, c);
  int.setBackdrops({
    mountain: stills.toTexture(ext.scene, SHOTS.backMountain(), 2400, 1200, upd),
    lake: stills.toTexture(ext.scene, SHOTS.backLake(), 2400, 1200, upd),
  });

  const results = {};
  const imgs = {};
  window.__bakeResults = results;
  const out = document.getElementById('out');

  for (const job of JOBS) {
    if (only && !only.includes(job.name)) continue;
    const t0 = performance.now();
    const W = job.w * SS, H = job.h * SS;
    renderer.setSize(W, H, false);
    let scene, camera;
    if (job.scene === 'ext') {
      scene = ext.scene;
      camera = job.cam();
      ext.setReflectionSize(W * 0.75, H * 0.75);
      ext.update(2, camera);
    } else {
      scene = int.scene;
      const v = int.views[job.view];
      camera = new THREE.PerspectiveCamera(56, 1, 0.05, 400);
      camera.position.copy(v.pos);
      camera.lookAt(v.look);
    }
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(1);
    composer.setSize(W, H);
    composer.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, W, H);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: job.ao.radius, thickness: job.ao.thickness, distanceExponent: 1.4, scale: 1, samples: 16 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(ao);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.55, 0.88));
    composer.addPass(new OutputPass());
    composer.render();

    // redução 2× com filtro de alta qualidade
    const small = document.createElement('canvas');
    small.width = job.w;
    small.height = job.h;
    const ctx = small.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, job.w, job.h);
    const url = small.toDataURL('image/jpeg', 0.86);
    results[job.name] = url;
    composer.dispose();
    rt.dispose();
    ao.dispose();

    const img = new Image();
    img.src = url;
    await img.decode();
    imgs[job.name] = img;
    if (job.name === 'lume-hero') int.setScreen(img);
    if (job.name === 'kitchen') int.setPortfolio([imgs['lume-hero'], imgs.great, imgs.kitchen]);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${job.name}.jpg`;
    a.innerHTML = `<img src="${url}" alt=""><span>${job.name}.jpg · ${job.w}×${job.h} · ${Math.round((url.length * 0.75) / 1024)} KB</span>`;
    out.appendChild(a);
    log(`${job.name}: ${Math.round(performance.now() - t0)} ms`);
    await new Promise((r) => setTimeout(r, 30));
  }
  log('Pronto. Clique em cada imagem para baixar e salve em assets/renders/.');
  window.__bakeDone = true;
}

main().catch((e) => {
  log('Erro: ' + e.message);
  console.error(e);
  window.__bakeDone = true;
});
