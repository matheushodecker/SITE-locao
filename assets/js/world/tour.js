// Roteiro da câmera guiado pela rolagem: lago → porta → salão → cozinha → estúdio → tela do notebook.
// Um único caminho contínuo, escrito nas coordenadas da cena externa. O interior fica em outra cena,
// alinhado à porta pelo deslocamento OFFSET: quando a câmera cruza a porta, troca de cena sem corte.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';
import { FLOOR, DOOR } from './exterior.js';

export const OFFSET = new THREE.Vector3(0, FLOOR, DOOR.z); // interior → exterior
export const DOOR_OPEN = [0.2, 0.262]; // intervalo em que a porta abre
export const PORTAL_ON = [0.15, 0.2]; // intervalo em que o interior aparece pela porta
export const SCREEN_FOV = 40; // campo de visão no fim do mergulho na tela

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const I = (x, y, z) => new THREE.Vector3(x, y, z).add(OFFSET); // ponto do interior em coordenadas externas

export function heroPose(aspect) {
  const k = clamp((aspect - 0.45) / 0.85, 0, 1);
  const fov = lerp(50, 36, clamp((aspect - 0.45) / 0.55, 0, 1));
  const W0 = lerp(38, 80, k);
  const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
  const d = W0 / 2 / tanH;
  return { pos: V(0, 9 + (1 - k) * 2, d), look: V(0, 8.2 + (1 - k) * 1.5, 0), fov, wordBase: lerp(12.6, 6.6, k) };
}

// Distância em que a tela do notebook (0,318 × 0,2 m) preenche exatamente a janela do navegador.
export function screenFillDistance(aspect, fov = SCREEN_FOV) {
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const regionH = aspect >= 0.318 / 0.2 ? 0.318 / aspect : 0.2;
  return regionH / (2 * t);
}

export function createTour({ screen }) {
  screen.updateWorldMatrix(true, false);
  const sc = new THREE.Vector3();
  screen.getWorldPosition(sc);
  const sn = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld).normalize();
  const scE = sc.clone().add(OFFSET);
  const at = (d) => scE.clone().addScaledVector(sn, d);

  function keys(aspect) {
    const hero = heroPose(aspect);
    const portrait = aspect < 1;
    const fi = portrait ? 64 : 52; // campo de visão nos interiores
    const doorY = FLOOR + (portrait ? 1.55 : 1.65);
    return [
      { p: 0.0, pos: hero.pos, look: hero.look, fov: hero.fov },
      { p: 0.06, pos: hero.pos.clone().lerp(V(0, 7.4, 44), 0.25), look: hero.look.clone().lerp(V(0, 7, 0), 0.25), fov: hero.fov },
      { p: 0.14, pos: V(0, 7.0, 44), look: V(0, 6.6, 0), fov: lerp(hero.fov, 40, 0.5) },
      { p: 0.2, pos: V(0, 4.9, 27), look: V(0, 4.1, 0), fov: 42 },
      { p: 0.25, pos: V(0, 3.6, 16.5), look: V(0, 3.4, -4), fov: 46 },
      { p: 0.285, pos: V(0, doorY + 0.05, 10.2), look: I(0, 2.2, -12), fov: 50 },
      { p: 0.31, pos: V(0, doorY, DOOR.z + 0.6), look: I(0, 2.5, -16), fov: lerp(50, fi, 0.4) },
      { p: 0.335, pos: I(0, 1.72, -2.4), look: I(0, 2.8, -16), fov: fi },
      { p: 0.375, pos: I(0.3, 1.8, -4.2), look: I(-0.4, 3.4, -16), fov: fi },
      { p: 0.42, pos: I(1.4, 2.3, -6.0), look: I(-2.6, 5.0, -16), fov: fi },
      { p: 0.465, pos: I(3.0, 1.95, -7.6), look: I(7.5, 2.6, -15.5), fov: fi },
      { p: 0.5, pos: I(4.6, 1.85, -8.3), look: I(14, 1.8, -8.6), fov: fi },
      { p: 0.535, pos: I(6.6, 1.8, -8.2), look: I(16, 1.6, -7.6), fov: fi },
      { p: 0.6, pos: I(9.6, 2.0, -7.6), look: I(20, 1.3, -6.4), fov: fi },
      { p: 0.66, pos: I(14, 2.05, -6.2), look: I(24, 1.5, -8.4), fov: fi },
      { p: 0.71, pos: I(19.5, 1.85, -7.8), look: I(27, 1.5, -8), fov: fi },
      { p: 0.76, pos: I(23.6, 1.7, -8.0), look: I(33, 1.55, -8), fov: fi },
      { p: 0.81, pos: I(26.8, 1.55, -8.0), look: I(33, 1.35, -8), fov: fi - 4 },
      { p: 0.865, pos: at(1.6), look: scE.clone().add(V(0, 0.06, 0)), fov: lerp(fi - 4, SCREEN_FOV, 0.5) },
      { p: 0.93, pos: at(0.62), look: scE.clone(), fov: SCREEN_FOV },
      { p: 0.982, pos: at(screenFillDistance(aspect)), look: scE.clone(), fov: SCREEN_FOV },
      { p: 1.0, pos: at(screenFillDistance(aspect)), look: scE.clone(), fov: SCREEN_FOV },
    ];
  }

  let cache = null;
  let cacheAspect = 0;
  function build(aspect) {
    const list = keys(aspect);
    cache = {
      list,
      pos: new THREE.CatmullRomCurve3(list.map((k) => k.pos), false, 'centripetal'),
      look: new THREE.CatmullRomCurve3(list.map((k) => k.look), false, 'centripetal'),
    };
    cacheAspect = aspect;
  }

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  // Calcula a pose no referencial externo (pos/look) e diz em qual cena a câmera está.
  function pose(p, aspect) {
    if (!cache || Math.abs(aspect - cacheAspect) > 0.002) build(aspect);
    const L = cache.list;
    p = clamp(p, 0, 1);
    let i = 0;
    while (i < L.length - 2 && p > L[i + 1].p) i++;
    const u = clamp((p - L[i].p) / (L[i + 1].p - L[i].p), 0, 1);
    const t = (i + u) / (L.length - 1);
    cache.pos.getPoint(t, pos);
    cache.look.getPoint(t, look);
    const fov = lerp(L[i].fov, L[i + 1].fov, smoothstep(0, 1, u));
    // atravessou a porta? (o portal cobre a tela inteira nesse instante)
    const inside = p > 0.25 && pos.z < DOOR.z + 0.16;
    return { pos, look, fov, inside };
  }

  // Aplica a pose à câmera, já convertida para a cena certa.
  function apply(camera, p, aspect) {
    const P = pose(p, aspect);
    camera.position.copy(P.pos);
    if (P.inside) camera.position.sub(OFFSET);
    const target = P.inside ? P.look.clone().sub(OFFSET) : P.look;
    camera.lookAt(target);
    camera.fov = P.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return { which: P.inside ? 'int' : 'ext', look: target };
  }

  return { apply, pose, hero: (aspect) => heroPose(aspect), screenCenter: sc, screenNormal: sn };
}

// Capítulos mostrados durante o passeio (intervalos de progresso).
export const CHAPTERS = [
  { id: 'entrada', from: 0.17, to: 0.3 },
  { id: 'salao', from: 0.345, to: 0.475 },
  { id: 'cozinha', from: 0.525, to: 0.665 },
  { id: 'estudio', from: 0.725, to: 0.845 },
];
