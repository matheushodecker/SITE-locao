// Imagens geradas a partir da própria cena 3D: fotos do projeto, paisagens das janelas e desenho isométrico.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createStills(renderer) {
  const prev = new THREE.Vector2();

  async function still(scene, camera, w, h, { quality = 0.86, before } = {}) {
    renderer.getSize(prev);
    const pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (before) before(camera);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    const comp = new EffectComposer(renderer, rt);
    comp.addPass(new RenderPass(scene, camera));
    comp.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.5, 0.9));
    comp.addPass(new OutputPass());
    comp.render();
    const blob = await new Promise((res) => renderer.domElement.toBlob(res, 'image/jpeg', quality));
    comp.dispose();
    rt.dispose();
    renderer.setPixelRatio(pr);
    renderer.setSize(prev.x, prev.y, false);
    return blob ? URL.createObjectURL(blob) : null;
  }

  function toTexture(scene, camera, w, h, before) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 2 });
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (before) before(camera);
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(old);
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    return rt.texture;
  }

  return { still, toTexture };
}

export function cam(pos, look, fov = 40) {
  const c = new THREE.PerspectiveCamera(fov, 1, 0.1, 4000);
  c.position.copy(pos);
  c.lookAt(look);
  c.updateMatrixWorld();
  return c;
}

// Pontos de vista das fotos do projeto.
export const SHOTS = {
  hero: (aspect) =>
    aspect >= 1
      ? cam(V(-17, 3.4, 30), V(5.5, 7.6, -2), 38)
      : cam(V(-6, 3.2, 34), V(2, 8.6, -2), 50),
  aerial: () => cam(V(-58, 46, 78), V(4, 2, -2), 34),
  backMountain: () => cam(V(0, 14, -20), V(0, 52, -400), 60),
  backLake: () => cam(V(16, 4, 9), V(16, 5, 300), 70),
};

// Desenho isométrico em SVG a partir das arestas dos volumes da casa.
export function isoSVG(meshes, { stroke = 'currentColor', width = 900 } = {}) {
  const dir = V(-1, 0.85, 1.2).normalize();
  const center = V(0, 5, 0);
  const oc = new THREE.OrthographicCamera(-80, 80, 80, -80, 0.1, 1000);
  oc.position.copy(center).addScaledVector(dir, 300);
  oc.lookAt(center);
  oc.updateMatrixWorld();
  oc.updateProjectionMatrix();
  const segs = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const eg = new THREE.EdgesGeometry(m.geometry, 25);
    const pos = eg.attributes.position;
    for (let i = 0; i < pos.count; i += 2) {
      a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).project(oc);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(m.matrixWorld).project(oc);
      const s = [a.x, -a.y, b.x, -b.y];
      segs.push(s);
      minX = Math.min(minX, s[0], s[2]);
      maxX = Math.max(maxX, s[0], s[2]);
      minY = Math.min(minY, s[1], s[3]);
      maxY = Math.max(maxY, s[1], s[3]);
    }
    eg.dispose();
  }
  const pad = 0.04 * (maxX - minX);
  const sc = width / (maxX - minX + pad * 2);
  const height = Math.round((maxY - minY + pad * 2) * sc);
  const f = (v) => v.toFixed(1);
  const d = segs
    .map(([x1, y1, x2, y2]) => `M${f((x1 - minX + pad) * sc)} ${f((y1 - minY + pad) * sc)}L${f((x2 - minX + pad) * sc)} ${f((y2 - minY + pad) * sc)}`)
    .join('');
  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Desenho isométrico da Casa Lume"><path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.1" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
