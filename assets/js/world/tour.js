// Roteiro da câmera guiado pela rolagem: lago → entrada → salão → cozinha → estúdio → tela do notebook.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';

export const SWITCH = 0.305; // momento em que a câmera atravessa a porta

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function heroPose(aspect) {
  const k = clamp((aspect - 0.45) / 0.85, 0, 1);
  const fov = lerp(50, 36, clamp((aspect - 0.45) / 0.55, 0, 1));
  const W0 = lerp(38, 80, k);
  const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
  const d = W0 / 2 / tanH;
  return { pos: V(0, 9 + (1 - k) * 2, d), look: V(0, 8.2 + (1 - k) * 1.5, 0), fov, wordBase: lerp(12.6, 6.6, k) };
}

export function createTour({ screen }) {
  // ponto e normal da tela do notebook (para o mergulho final)
  screen.updateWorldMatrix(true, false);
  const sc = new THREE.Vector3();
  screen.getWorldPosition(sc);
  const sn = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld).normalize();
  const at = (d) => sc.clone().addScaledVector(sn, d);

  function keys(aspect) {
    const hero = heroPose(aspect);
    const portrait = aspect < 1;
    const fi = portrait ? 64 : 52; // fov interno
    const ext = [
      { p: 0.0, pos: hero.pos, look: hero.look, fov: hero.fov },
      { p: 0.06, pos: hero.pos.clone().lerp(V(0, 7.4, 44), 0.25), look: hero.look.clone().lerp(V(0, 7, 0), 0.25), fov: hero.fov },
      { p: 0.14, pos: V(0, 7.2, 44), look: V(0, 7, 0), fov: lerp(hero.fov, 40, 0.5) },
      { p: 0.21, pos: V(0, 4.6, 24), look: V(0, 4.6, 0), fov: 42 },
      { p: 0.265, pos: V(0, 3.1, 13.5), look: V(0, 3.0, 0), fov: 46 },
      { p: SWITCH, pos: V(0, 2.75, 8.0), look: V(0, 2.75, 0), fov: 50 },
    ];
    const int = [
      { p: SWITCH, pos: V(0, 1.75, -0.4), look: V(0, 2.6, -16), fov: fi },
      { p: 0.36, pos: V(0.3, 1.8, -3.4), look: V(-0.4, 3.3, -16), fov: fi },
      { p: 0.42, pos: V(1.2, 2.1, -6.2), look: V(-1.2, 4.6, -16), fov: fi },
      { p: 0.48, pos: V(2.8, 1.9, -8.4), look: V(10, 2.2, -9.4), fov: fi },
      { p: 0.53, pos: V(6.0, 1.8, -8.3), look: V(16, 1.6, -7.6), fov: fi },
      { p: 0.6, pos: V(9.6, 2.0, -7.6), look: V(20, 1.3, -6.4), fov: fi },
      { p: 0.66, pos: V(14, 2.05, -6.2), look: V(24, 1.5, -8.4), fov: fi },
      { p: 0.71, pos: V(19.5, 1.85, -7.8), look: V(27, 1.5, -8), fov: fi },
      { p: 0.76, pos: V(23.6, 1.7, -8.0), look: V(33, 1.55, -8), fov: fi },
      { p: 0.81, pos: V(26.8, 1.55, -8.0), look: V(33, 1.35, -8), fov: fi - 4 },
      { p: 0.86, pos: at(portrait ? 2.1 : 1.55), look: sc.clone().add(V(0, 0.08, 0)), fov: fi - 8 },
      { p: 0.92, pos: at(portrait ? 1.15 : 0.62), look: sc.clone(), fov: fi - 12 },
      { p: 1.0, pos: at(portrait ? 0.85 : 0.3), look: sc.clone(), fov: fi - 14 },
    ];
    return { ext, int, hero };
  }

  let cache = null;
  let cacheAspect = 0;
  const curves = (list) => ({
    list,
    pos: new THREE.CatmullRomCurve3(list.map((k) => k.pos), false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(list.map((k) => k.look), false, 'centripetal'),
  });

  function build(aspect) {
    const k = keys(aspect);
    cache = { ext: curves(k.ext), int: curves(k.int), hero: k.hero };
    cacheAspect = aspect;
  }

  function sample(c, p, outPos, outLook) {
    const L = c.list;
    let i = 0;
    while (i < L.length - 2 && p > L[i + 1].p) i++;
    const u = clamp((p - L[i].p) / (L[i + 1].p - L[i].p), 0, 1);
    const t = (i + u) / (L.length - 1);
    c.pos.getPoint(t, outPos);
    c.look.getPoint(t, outLook);
    return lerp(L[i].fov, L[i + 1].fov, smoothstep(0, 1, u));
  }

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  function apply(camera, p, aspect) {
    if (!cache || Math.abs(aspect - cacheAspect) > 0.01) build(aspect);
    const inside = p >= SWITCH;
    const fov = sample(inside ? cache.int : cache.ext, clamp(p, 0, 1), pos, look);
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.fov = fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return { which: inside ? 'int' : 'ext', look };
  }

  return { apply, hero: (aspect) => heroPose(aspect), screenCenter: sc, screenNormal: sn };
}

// Capítulos mostrados durante o passeio (intervalos de progresso).
export const CHAPTERS = [
  { id: 'entrada', from: 0.17, to: 0.285 },
  { id: 'salao', from: 0.335, to: 0.475 },
  { id: 'cozinha', from: 0.525, to: 0.665 },
  { id: 'estudio', from: 0.725, to: 0.845 },
];
