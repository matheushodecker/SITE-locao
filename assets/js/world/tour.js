// Roteiro da câmera guiado pela rolagem, como uma pessoa andando:
// drone sobre o lago → pousa no terraço → caminha até a porta (que abre sozinha) → salão → cozinha →
// estúdio → puxa a cadeira, senta → zoom na tela do computador, que abre a página do projeto.
// É um único caminho contínuo, nas coordenadas da cena externa. O interior fica em outra cena,
// alinhado à porta pelo deslocamento OFFSET: quando a câmera cruza a porta, troca de cena sem corte.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';
import { FLOOR, DOOR } from './exterior.js';

export const OFFSET = new THREE.Vector3(0, FLOOR, DOOR.z); // interior → exterior
export const DOOR_OPEN = [0.215, 0.265]; // a porta abre sozinha quando a pessoa se aproxima
export const PORTAL_ON = [0.15, 0.2]; // o interior aparece pela porta
export const SCREEN_FOV = 40; // campo de visão no fim do zoom na tela
export const WALK = [0.205, 0.832]; // trecho em que a pessoa está caminhando (balanço dos passos)
export const CLICK = [0.9, 0.918]; // a lista de projetos dá lugar à página da Casa Lume

const EYE = 1.64; // altura dos olhos em pé
const SEAT = 1.2; // altura dos olhos sentado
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

// region(aspect) → { center (coordenadas do interior), height }: a parte da tela que vira a janela do navegador.
export function createTour({ screen, region }) {
  screen.updateWorldMatrix(true, false);
  const sn = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld).normalize();

  function keys(aspect) {
    const hero = heroPose(aspect);
    const portrait = aspect < 1;
    const fi = portrait ? 66 : 54; // campo de visão de quem anda pela casa
    const R = region(aspect);
    const rc = R.center.clone().add(OFFSET);
    const fill = R.height / (2 * Math.tan(THREE.MathUtils.degToRad(SCREEN_FOV / 2)));
    const at = (d) => rc.clone().addScaledVector(sn, d);
    const eyeE = FLOOR + EYE;
    return [
      // drone
      { p: 0.0, pos: hero.pos, look: hero.look, fov: hero.fov },
      { p: 0.06, pos: hero.pos.clone().lerp(V(0, 7.4, 44), 0.25), look: hero.look.clone().lerp(V(0, 7, 0), 0.25), fov: hero.fov },
      { p: 0.13, pos: V(0, 6.6, 40), look: V(0, 6.0, 0), fov: lerp(hero.fov, 42, 0.5) },
      { p: 0.185, pos: V(0, FLOOR + 2.4, 17.5), look: V(0, FLOOR + 1.9, 0), fov: 48 },
      // pousa no terraço e caminha até a porta
      { p: 0.215, pos: V(0, eyeE, 11.8), look: V(0, FLOOR + 1.6, 0), fov: fi },
      { p: 0.25, pos: V(0, eyeE, 9.7), look: I(0, 1.6, -14), fov: fi },
      { p: 0.285, pos: V(0, eyeE, 7.6), look: I(0, 1.8, -16), fov: fi },
      // dentro: salão
      { p: 0.325, pos: I(0, EYE, -1.0), look: I(0, 2.2, -16), fov: fi },
      { p: 0.36, pos: I(0.2, EYE, -3.1), look: I(-2.2, 3.4, -15), fov: fi },
      { p: 0.4, pos: I(0.9, EYE, -5.0), look: I(0.4, 5.2, -11.5), fov: fi },
      { p: 0.44, pos: I(2.2, EYE, -6.6), look: I(-0.6, 1.3, -15.5), fov: fi },
      { p: 0.475, pos: I(3.6, EYE, -7.7), look: I(9, 1.7, -9.6), fov: fi },
      // cozinha
      { p: 0.51, pos: I(5.6, EYE, -8.2), look: I(14, 1.5, -8.4), fov: fi },
      { p: 0.55, pos: I(8.4, EYE, -7.6), look: I(15.5, 1.0, -4.4), fov: fi },
      { p: 0.59, pos: I(11.4, EYE, -6.7), look: I(18.5, 0.9, -10.6), fov: fi },
      { p: 0.63, pos: I(14.6, EYE, -6.4), look: I(22, 1.3, -11.2), fov: fi },
      { p: 0.67, pos: I(18.0, EYE, -7.4), look: I(26, 1.4, -8.4), fov: fi },
      { p: 0.71, pos: I(21.6, EYE, -7.9), look: I(30, 1.3, -8), fov: fi },
      // estúdio
      { p: 0.75, pos: I(24.0, EYE, -8.0), look: I(33, 1.5, -8), fov: fi },
      { p: 0.79, pos: I(26.6, EYE, -8.0), look: I(33, 1.5, -8.3), fov: fi },
      { p: 0.832, pos: I(28.7, EYE, -8.06), look: I(30.4, 0.62, -8.0), fov: fi },
      // puxa a cadeira e olha para o monitor
      { p: 0.862, pos: I(29.1, EYE - 0.04, -7.96), look: I(31.5, 1.0, -8.0), fov: fi },
      // senta
      { p: 0.895, pos: I(29.88, SEAT, -8.0), look: I(31.5, 1.06, -8.0), fov: lerp(fi, SCREEN_FOV, 0.3) },
      { p: 0.918, pos: I(29.98, SEAT, -8.0), look: rc.clone(), fov: lerp(fi, SCREEN_FOV, 0.55) },
      // zoom na tela
      { p: 0.95, pos: at(Math.max(fill * 1.9, 0.75)), look: rc.clone(), fov: SCREEN_FOV },
      { p: 0.982, pos: at(fill), look: rc.clone(), fov: SCREEN_FOV },
      { p: 1.0, pos: at(fill), look: rc.clone(), fov: SCREEN_FOV },
    ];
  }

  let cache = null;
  let cacheAspect = 0;
  function build(aspect) {
    const list = keys(aspect);
    const pos = new THREE.CatmullRomCurve3(list.map((k) => k.pos), false, 'centripetal');
    const look = new THREE.CatmullRomCurve3(list.map((k) => k.look), false, 'centripetal');
    // comprimento percorrido ao longo do caminho (para o ritmo dos passos)
    const N = 1200;
    const dist = new Float32Array(N + 1);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    pos.getPoint(0, a);
    for (let i = 1; i <= N; i++) {
      pos.getPoint(i / N, b);
      dist[i] = dist[i - 1] + a.distanceTo(b);
      a.copy(b);
    }
    cache = { list, pos, look, dist, N };
    cacheAspect = aspect;
  }

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  // Pose no referencial externo + em qual cena a câmera está + balanço dos passos.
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
    // passos: sobe e desce a cada passo, balança de lado a cada passada
    const fi = t * cache.N;
    const i0 = Math.floor(fi);
    const s = cache.dist[i0] + (cache.dist[Math.min(cache.N, i0 + 1)] - cache.dist[i0]) * (fi - i0);
    const w = smoothstep(WALK[0], WALK[0] + 0.012, p) * (1 - smoothstep(WALK[1] - 0.012, WALK[1], p));
    let roll = 0;
    if (w > 0) {
      const STEP = 0.72;
      const ph = (s / STEP) * Math.PI;
      fwd.subVectors(look, pos).normalize();
      right.crossVectors(fwd, UP).normalize();
      pos.y += Math.abs(Math.sin(ph)) * 0.032 * w - 0.016 * w;
      pos.addScaledVector(right, Math.sin(ph) * 0.016 * w);
      look.y += Math.abs(Math.sin(ph)) * 0.02 * w;
      roll = Math.sin(ph) * 0.006 * w;
    }
    const inside = p > 0.25 && pos.z < DOOR.z + 0.16;
    return { pos, look, fov, inside, roll };
  }

  // Aplica a pose à câmera, já convertida para a cena certa.
  function apply(camera, p, aspect) {
    const P = pose(p, aspect);
    camera.position.copy(P.pos);
    if (P.inside) camera.position.sub(OFFSET);
    const target = P.inside ? P.look.clone().sub(OFFSET) : P.look.clone();
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    if (P.roll) camera.rotateZ(P.roll);
    camera.fov = P.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return { which: P.inside ? 'int' : 'ext', look: target };
  }

  return { apply, pose, hero: (aspect) => heroPose(aspect) };
}

// Capítulos mostrados durante o passeio (intervalos de progresso).
export const CHAPTERS = [
  { id: 'entrada', from: 0.19, to: 0.31 },
  { id: 'salao', from: 0.34, to: 0.465 },
  { id: 'cozinha', from: 0.52, to: 0.655 },
  { id: 'estudio', from: 0.73, to: 0.835 },
];
