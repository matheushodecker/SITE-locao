// Cena externa: céu da hora azul, serra, floresta, lago espelhado, a casa e o letreiro.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { simplex2, fbm, ridged, rng, smoothstep, lerp } from './noise.js';
import * as T from './textures.js';

export const FLOOR = 1.4; // cota do piso da casa (água = 0)
export const WORD_Z = -17; // plano do letreiro, atrás da casa

const nA = simplex2(11);
const nB = simplex2(12);
const nC = simplex2(13);

// ---------- terreno ----------
function lakeE(x, z) {
  const dx = x / 80;
  const dz = (z - 96) / 90;
  return Math.pow(dx ** 4 + dz ** 4, 0.25);
}

export function groundH(x, z) {
  const e = lakeE(x, z);
  let land = 1.2 + Math.max(0, e - 1) * 8;
  land += Math.max(0, -z - 16) * 0.06;
  land += fbm(nA, x * 0.013, z * 0.013, 4) * 7 * smoothstep(1.0, 1.3, e);
  const pad = smoothstep(40, 30, Math.abs(x)) * smoothstep(-26, -16, z) * smoothstep(18, 10, z);
  land = lerp(land, 1.3, pad);
  const k = smoothstep(0.985, 1.035, e);
  return lerp(-2.5, land, k);
}

function buildTerrain() {
  const W = 620, D = 540, SX = 170, SZ = 150;
  const geo = new THREE.PlaneGeometry(W, D, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -10);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cShore = new THREE.Color('#6d6b5e');
  const cGrass = new THREE.Color('#2a4532');
  const cForest = new THREE.Color('#16291f');
  const cHigh = new THREE.Color('#1b3328');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundH(x, z);
    pos.setY(i, h);
    const e = lakeE(x, z);
    const n = fbm(nB, x * 0.05, z * 0.05, 3);
    tmp.copy(cShore).lerp(cGrass, smoothstep(1.0, 1.05, e));
    tmp.lerp(cForest, smoothstep(1.04, 1.2, e) * (0.6 + 0.4 * n));
    tmp.lerp(cHigh, smoothstep(20, 60, h));
    tmp.multiplyScalar(0.85 + n * 0.25);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  return mesh;
}

function buildMountains() {
  const group = new THREE.Group();
  const layers = [
    { z: -780, w: 2600, d: 560, sx: 300, sz: 80, hmax: 360, seed: 31, snow: 150, freq: 0.0021, front: -520 },
    { z: -460, w: 1600, d: 300, sx: 180, sz: 40, hmax: 120, seed: 37, snow: 999, freq: 0.007, front: -330 },
  ];
  for (const L of layers) {
    const n = simplex2(L.seed);
    const geo = new THREE.PlaneGeometry(L.w, L.d, L.sx, L.sz);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, L.z);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const rock = new THREE.Color('#38536a');
    const forest = new THREE.Color('#1a3336');
    const snow = new THREE.Color('#eef5fb');
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const mask = smoothstep(L.front, L.front - 120, z);
      const r = ridged(n, x * L.freq, z * L.freq * 1.3, 5);
      const broad = 0.5 + 0.5 * fbm(nC, x * 0.0011 + L.seed, z * 0.0016, 3);
      const h = ((0.55 * Math.pow(r, 1.25) + 0.45 * broad * broad) * L.hmax + 8) * mask - 4;
      pos.setY(i, h);
    }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const slope = nor.getY(i);
      const sn = fbm(nB, x * 0.02, y * 0.03, 3);
      tmp.copy(forest).lerp(rock, smoothstep(30, 110, y + sn * 30));
      const snowAmt = smoothstep(L.snow - 25, L.snow + 25, y + sn * 50) * smoothstep(0.45, 0.75, slope);
      tmp.lerp(snow, snowAmt);
      colors.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
    group.add(mesh);
  }
  return group;
}

// ---------- céu ----------
function buildSky() {
  const geo = new THREE.SphereGeometry(1500, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#061a33') },
      mid: { value: new THREE.Color('#2a6b98') },
      horizon: { value: new THREE.Color('#8fd0e6') },
      bottom: { value: new THREE.Color('#0b2234') },
      glow: { value: new THREE.Color('#e7b48e') },
      glowDir: { value: new THREE.Vector3(-0.55, 0.05, -0.83).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top, mid, horizon, bottom, glow, glowDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.2, 0.75, h));
        col = mix(col, bottom, smoothstep(0.0, -0.1, h));
        float g = max(dot(d, glowDir), 0.0);
        col += glow * pow(g, 8.0) * 0.28 * (1.0 - smoothstep(0.0, 0.25, abs(h - 0.03)));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;

  const r = rng(99);
  const n = 900;
  const pts = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = r() * Math.PI * 2;
    const v = 0.12 + Math.pow(r(), 0.7) * 0.88;
    const rr = Math.sqrt(1 - v * v);
    pts.set([Math.cos(u) * rr * 1400, v * 1400, Math.sin(u) * rr * 1400], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const stars = new THREE.Points(
    sg,
    new THREE.PointsMaterial({ color: 0xcfe6ff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.55, fog: false, depthWrite: false })
  );
  stars.frustumCulled = false;
  const g = new THREE.Group();
  g.add(sky, stars);
  return g;
}

// ---------- lago ----------
function buildLake(scale) {
  const geo = new THREE.PlaneGeometry(1400, 1400);
  const shader = {
    name: 'LakeShader',
    uniforms: {
      color: { value: new THREE.Color('#0d2f45') },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorld;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float time;
      varying vec4 vUv;
      varying vec3 vWorld;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 w = vWorld.xz;
        float n = sin(w.x * 0.45 + time * 0.55) * 0.5
                + sin(w.y * 1.1 + w.x * 0.25 - time * 0.9) * 0.35
                + sin((w.x - w.y) * 2.3 + time * 1.6) * 0.15;
        float dist = length(vWorld - cameraPosition);
        float amp = clamp(18.0 / dist, 0.15, 1.2);
        vec4 uv = vUv;
        uv.x += n * 0.0035 * amp * uv.w;
        uv.y += n * 0.011 * amp * uv.w;
        vec3 refl = texture2DProj(tDiffuse, uv).rgb;
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.62 + 0.38 * pow(1.0 - max(V.y, 0.0), 4.0);
        vec3 col = mix(color, refl * vec3(0.92, 0.97, 1.0), fres);
        gl_FragColor = vec4(col, 1.0);
      }`,
  };
  const lake = new Reflector(geo, {
    clipBias: 0.003,
    textureWidth: Math.round(window.innerWidth * scale),
    textureHeight: Math.round(window.innerHeight * scale),
    color: 0x0d2f45,
    shader,
    multisample: 0,
  });
  lake.rotateX(-Math.PI / 2);
  lake.position.set(0, 0, 0);
  lake.name = 'lake';
  return lake;
}

// ---------- vegetação e pedras ----------
function pineGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.02, 0.035, 0.25, 6);
  trunk.translate(0, 0.125, 0);
  paint(trunk, '#3a2a1f');
  parts.push(trunk);
  const tiers = [
    [0.24, 0.42, 0.16, '#1c3a2d'],
    [0.2, 0.38, 0.34, '#1f4131'],
    [0.15, 0.32, 0.52, '#234835'],
    [0.09, 0.26, 0.72, '#264d39'],
  ];
  for (const [r, h, y, c] of tiers) {
    const cone = new THREE.ConeGeometry(r, h, 9, 1);
    cone.translate(0, y + h / 2, 0);
    paint(cone, c);
    parts.push(cone);
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()));
}

function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

function crossQuad() {
  const a = new THREE.PlaneGeometry(1, 1);
  a.translate(0, 0.5, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  return mergeGeometries([a, b]);
}

function buildForest(count) {
  const group = new THREE.Group();
  const variants = 4;
  const geo = crossQuad();
  const meshes = [];
  for (let v = 0; v < variants; v++) {
    const tex = T.toTexture(T.pineSprite(10 + v));
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide });
    mat.color.setRGB(0.7, 0.78, 0.8);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.ceil(count / variants) + 4);
    mesh.count = 0;
    meshes.push(mesh);
    group.add(mesh);
  }
  const r = rng(7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 40) {
    const x = (r() - 0.5) * 600;
    const z = -260 + r() * 480;
    const e = lakeE(x, z);
    if (e < 1.03) continue;
    if (Math.abs(x) < 38 && z > -24 && z < 16) continue; // casa + letreiro
    if (z < -175 + r() * 30) continue; // deixa a serra aparecer
    const dens = fbm(nC, x * 0.018, z * 0.018, 3);
    if (dens < -0.25) continue;
    const h = groundH(x, z);
    if (h < 0.6) continue;
    const height = 10 + r() * 12 + Math.max(0, -z - 40) * 0.02;
    const wdt = height * (0.42 + r() * 0.12);
    s.set(wdt, height, wdt);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.6 + Math.PI / 4);
    p.set(x, h - 0.4, z);
    m.compose(p, q, s);
    const mesh = meshes[placed % variants];
    mesh.setMatrixAt(mesh.count, m);
    const k = 0.75 + r() * 0.35;
    col.setRGB(k, k * (0.95 + r() * 0.1), k);
    mesh.setColorAt(mesh.count, col);
    mesh.count++;
    placed++;
  }
  meshes.forEach((mm) => {
    mm.instanceMatrix.needsUpdate = true;
    if (mm.instanceColor) mm.instanceColor.needsUpdate = true;
  });
  return group;
}

function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const n = simplex2(seed);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const k = 1 + n(v.x * 1.3, v.y * 1.3 + v.z) * 0.28 + n(v.x * 4 + 9, v.z * 4 - v.y) * 0.05;
    v.multiplyScalar(k);
    v.y *= 0.62;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  return merged;
}

function scatter(mesh, placements, colorFn) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  placements.forEach((pl, i) => {
    e.set(pl.rx || 0, pl.ry || 0, pl.rz || 0);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(pl.x, pl.y, pl.z), q, new THREE.Vector3(pl.sx, pl.sy, pl.sz));
    mesh.setMatrixAt(i, m);
    if (colorFn) mesh.setColorAt(i, colorFn(c, i));
  });
  mesh.count = placements.length;
  mesh.instanceMatrix.needsUpdate = true;
}

function buildRocksAndShrubs() {
  const g = new THREE.Group();
  const r = rng(17);
  const rocks = [];
  // enrocamento na frente do deck
  for (let x = -31; x < 31; x += 1.2 + r() * 1.6) {
    const s = 0.7 + r() * 1.5;
    rocks.push({ x: x + r(), y: 0.2 + r() * 0.5, z: 12.6 + r() * 2.2, sx: s * (1 + r() * 0.6), sy: s * (0.7 + r() * 0.5), sz: s, ry: r() * 6 });
  }
  // margens laterais
  for (let k = 0; k < 70; k++) {
    const side = r() > 0.5 ? 1 : -1;
    const x = side * (31 + r() * 40);
    const z = -8 + r() * 26;
    const h = groundH(x, z);
    if (h < -1.2) continue;
    const s = 0.5 + r() * 1.6;
    rocks.push({ x, y: Math.max(h, 0) + 0.1, z, sx: s * 1.3, sy: s, sz: s * 1.1, ry: r() * 6 });
  }
  // pedras no terraço/jardim
  for (let k = 0; k < 26; k++) {
    const x = -28 + r() * 56;
    const z = 9.5 + r() * 2.5;
    if (x > -13 && x < 2.6 && z < 11.9) continue;
    const s = 0.35 + r() * 0.7;
    rocks.push({ x, y: FLOOR + 0.05, z, sx: s * 1.4, sy: s, sz: s, ry: r() * 6 });
  }
  const rockMesh = new THREE.InstancedMesh(
    rockGeometry(5),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 }),
    rocks.length
  );
  scatter(rockMesh, rocks, (c) => c.setHSL(0.07 + r() * 0.05, 0.07 + r() * 0.08, 0.15 + r() * 0.13));
  g.add(rockMesh);

  const shrubs = [];
  for (let k = 0; k < 150; k++) {
    let x, z, y;
    if (k < 70) {
      x = -29 + r() * 58;
      z = 8.5 + r() * 3.6;
      if (x > -13 && x < 2.6 && z < 11.6) continue;
      if (x > 11 && x < 16 && z < 11) continue;
      y = FLOOR;
    } else {
      const side = r() > 0.5 ? 1 : -1;
      x = side * (30 + r() * 30);
      z = -14 + r() * 30;
      y = groundH(x, z);
      if (y < 0.3) continue;
    }
    const s = 0.4 + r() * 0.8;
    shrubs.push({ x, y: y + s * 0.3, z, sx: s * 1.3, sy: s, sz: s * 1.2, ry: r() * 6 });
  }
  const shrubMesh = new THREE.InstancedMesh(
    rockGeometry(8),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }),
    shrubs.length
  );
  scatter(shrubMesh, shrubs, (c) => c.setHSL(0.24 + r() * 0.12, 0.3 + r() * 0.25, 0.09 + r() * 0.09));
  g.add(shrubMesh);
  return g;
}

// ---------- a casa ----------
const UVWorld = {
  generateTopUV(geometry, v, a, b, c) {
    return [
      new THREE.Vector2(v[a * 3], v[a * 3 + 1]),
      new THREE.Vector2(v[b * 3], v[b * 3 + 1]),
      new THREE.Vector2(v[c * 3], v[c * 3 + 1]),
    ];
  },
  generateSideWallUV(geometry, v, a, b, c, d) {
    const P = (i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];
    const A = P(a), B = P(b), C = P(c), D = P(d);
    if (Math.abs(A[1] - B[1]) < Math.abs(A[0] - B[0])) {
      return [A, B, C, D].map((p) => new THREE.Vector2(p[0], p[2]));
    }
    return [A, B, C, D].map((p) => new THREE.Vector2(p[2], p[1]));
  },
};

function pentagon(w, h, rh) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(0, h + rh);
  s.lineTo(-w / 2, h);
  s.closePath();
  return s;
}

function bboxUV(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  }
  return geo;
}

// Materiais das janelas acesas, registrados para a animação de "acender a casa".
const GLOWS = [];
let glowOrder = 0;
function glowMaterial(canvasEl, boost = 1) {
  const tex = T.toTexture(canvasEl);
  const m = new THREE.MeshBasicMaterial({ map: tex });
  m.color.setRGB(1.5 * boost, 1.22 * boost, 0.9 * boost);
  GLOWS.push({ mat: m, base: m.color.clone(), order: glowOrder });
  return m;
}

// Vão da porta de entrada no volume central (coordenadas locais do volume).
export const DOOR = { x0: -1.25, x1: 1.25, y0: 0.12, y1: 3.05, z: 6.0 };

function portalMaterial(glowTex, glowColor, mapUV) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tPortal: { value: null },
      tGlow: { value: glowTex },
      glowColor: { value: glowColor },
      uMix: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPortal;
      uniform sampler2D tGlow;
      uniform vec3 glowColor;
      uniform float uMix;
      uniform vec2 uRes;
      varying vec2 vUv;
      void main() {
        vec3 glow = texture2D(tGlow, vUv).rgb * glowColor;
        vec3 inside = uMix > 0.0 ? texture2D(tPortal, gl_FragCoord.xy / uRes).rgb : glow;
        gl_FragColor = vec4(mix(glow, inside, uMix), 1.0);
      }`,
    fog: false,
  });
}

function buildHouse(mats) {
  const house = new THREE.Group();
  house.name = 'house';
  const iso = []; // volumes simplificados para o desenho isométrico
  const V = [
    { x: 0, z0: -8, d: 14, w: 10, h: 7.6, rh: 5.4, front: 'glass', seed: 1, balcony: true },
    { x: -12.6, z0: -7, d: 12, w: 8.2, h: 6.0, rh: 4.1, front: 'stone', seed: 2, chimney: -1 },
    { x: 13, z0: -7.5, d: 11.5, w: 8.8, h: 6.6, rh: 4.5, front: 'center', seed: 3, chimney: 1 },
    { x: 24, z0: -6, d: 9.5, w: 6.4, h: 4.8, rh: 3.3, front: 'stoneSmall', seed: 4 },
    { x: -23.6, z0: -6.5, d: 9.5, w: 6.2, h: 4.6, rh: 3.2, front: 'glass', seed: 5 },
  ];
  const doorTargets = [];

  const ORDER = [0, 1, 1, 2, 2];
  let portal = null;
  const leaves = [];
  V.forEach((v, vi) => {
    glowOrder = ORDER[vi];
    const g = new THREE.Group();
    g.position.set(v.x, FLOOR, 0);
    const shape = pentagon(v.w, v.h, v.rh);
    const body = new THREE.ExtrudeGeometry(shape, { depth: v.d, bevelEnabled: false, UVGenerator: UVWorld });
    body.translate(0, 0, v.z0);
    const bodyMesh = new THREE.Mesh(body, mats.stone);
    g.add(bodyMesh);
    iso.push(bodyMesh);
    // embasamento em pedra escura
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(v.w + 0.16, 0.42, v.d + 0.16), mats.plinth);
    plinth.position.set(0, 0.21, v.z0 + v.d / 2);
    g.add(plinth);

    // telhado: duas águas com beiral e forro de madeira
    const ov = 0.7, t = 0.32;
    const a = Math.atan2(v.rh, v.w / 2);
    const eave = new THREE.Vector2(-(v.w / 2 + ov), v.h - ov * Math.tan(a));
    const ridge = new THREE.Vector2(0, v.h + v.rh);
    const len = eave.distanceTo(ridge) + 0.12;
    for (const side of [-1, 1]) {
      const slab = new THREE.BoxGeometry(len, t, v.d + ov * 2.2);
      const mesh = new THREE.Mesh(slab, [mats.trim, mats.trim, mats.roof, mats.soffit, mats.trim, mats.trim]);
      const mid = new THREE.Vector2((eave.x + ridge.x) / 2, (eave.y + ridge.y) / 2);
      const nx = -Math.sin(a), ny = Math.cos(a);
      mesh.position.set(side * (-mid.x - nx * t * 0.5), mid.y + ny * t * 0.5, v.z0 + v.d / 2 + ov * 0.1);
      mesh.rotation.z = side * -a;
      g.add(mesh);
      iso.push(mesh);
    }

    // fachada frontal
    const zf = v.z0 + v.d + 0.03;
    const inset = 0.32;
    if (v.front === 'glass' || v.front === 'center') {
      const cw = v.front === 'glass' ? v.w / 2 - inset : 2.3;
      const topAt = (x) => v.h + v.rh * (1 - Math.abs(x) / (v.w / 2)) - inset * 1.6;
      const s = new THREE.Shape();
      s.moveTo(-cw, 0.12);
      s.lineTo(cw, 0.12);
      s.lineTo(cw, topAt(cw));
      s.lineTo(0, topAt(0));
      s.lineTo(-cw, topAt(-cw));
      s.closePath();
      const gg = bboxUV(new THREE.ShapeGeometry(s));
      const H = topAt(0);
      const tex = T.windowGlow({ w: 2048, h: Math.round(2048 * (H / (cw * 2))), cols: v.front === 'glass' ? 5 : 3, floors: 2, seed: v.seed, door: v.balcony });
      const glassMat = glowMaterial(tex, v.balcony ? 1.05 : 0.95);
      const glass = new THREE.Mesh(gg, glassMat);
      glass.position.z = zf;
      g.add(glass);
      // moldura escura e caixilhos em 3D (dão profundidade à fachada)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(cw * 2 + 0.3, 0.22, 0.3), mats.trim);
      frame.position.set(0, 0.1, zf);
      g.add(frame);
      const cols = v.front === 'glass' ? 5 : 3;
      for (let i = 0; i <= cols; i++) {
        const x = -cw + ((2 * cw) / cols) * i;
        const y0 = v.balcony && x > DOOR.x0 - 0.1 && x < DOOR.x1 + 0.1 ? DOOR.y1 : 0.12;
        const y1 = topAt(x) + (i === 0 || i === cols ? 0 : 0.05);
        const mm = new THREE.Mesh(new THREE.BoxGeometry(i === 0 || i === cols ? 0.16 : 0.09, y1 - y0, 0.14), mats.trim);
        mm.position.set(x, (y0 + y1) / 2, zf + 0.06);
        g.add(mm);
      }
      const yF = 0.12 + (H - 0.12) / 2;
      const tr = new THREE.Mesh(new THREE.BoxGeometry(cw * 2, 0.2, 0.16), mats.trim);
      tr.position.set(0, yF, zf + 0.07);
      g.add(tr);
      for (const sgn of [-1, 1]) {
        const rake = new THREE.Mesh(new THREE.BoxGeometry(0.14, Math.hypot(cw, topAt(0) - topAt(cw)) + 0.1, 0.14), mats.trim);
        rake.position.set((sgn * cw) / 2, (topAt(0) + topAt(cw)) / 2, zf + 0.06);
        rake.rotation.z = sgn * Math.atan2(cw, topAt(0) - topAt(cw));
        g.add(rake);
      }
      if (v.balcony) {
        doorTargets.push(new THREE.Vector3(v.x, FLOOR + 1.3, zf));
        // portal: mostra o interior de verdade através da porta (renderizado ao vivo)
        const pw = DOOR.x1 - DOOR.x0, ph = DOOR.y1 - DOOR.y0;
        const pg = new THREE.PlaneGeometry(pw, ph);
        const uv = pg.attributes.uv;
        const pp = pg.attributes.position;
        for (let k = 0; k < pp.count; k++) {
          const x = pp.getX(k) + (DOOR.x0 + DOOR.x1) / 2;
          const y = pp.getY(k) + (DOOR.y0 + DOOR.y1) / 2;
          uv.setXY(k, (x + cw) / (2 * cw), (y - 0.12) / (H - 0.12));
        }
        portal = new THREE.Mesh(pg, portalMaterial(glassMat.map, glassMat.color, true));
        portal.position.set((DOOR.x0 + DOOR.x1) / 2, (DOOR.y0 + DOOR.y1) / 2, zf + 0.006);
        g.add(portal);
        GLOWS.push({ mat: portal.material, base: glassMat.color.clone(), order: 0, portal: true });
        // batentes e marquise
        for (const x of [DOOR.x0 - 0.07, DOOR.x1 + 0.07]) {
          const jb = new THREE.Mesh(new THREE.BoxGeometry(0.14, DOOR.y1 - 0.05, 0.3), mats.trim);
          jb.position.set(x, (DOOR.y1 + 0.05) / 2, zf + 0.08);
          g.add(jb);
        }
        const head = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.42, 0.16, 0.3), mats.trim);
        head.position.set(0, DOOR.y1 + 0.08, zf + 0.08);
        g.add(head);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.7), mats.trim);
        canopy.position.set(0, DOOR.y1 + 0.55, zf + 0.85);
        g.add(canopy);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.02, 0.12), mats.bollard);
        strip.position.set(0, DOOR.y1 + 0.465, zf + 0.85);
        g.add(strip);
        // porta dupla de vidro com caixilho escuro, abrindo para fora
        const leafW = pw / 2, leafH = DOOR.y1 - DOOR.y0 - 0.02;
        for (const side of [-1, 1]) {
          const hinge = new THREE.Group();
          hinge.position.set(side < 0 ? DOOR.x0 : DOOR.x1, DOOR.y0, zf + 0.05);
          const dir = side < 0 ? 1 : -1; // folha cresce para o centro
          const leaf = new THREE.Group();
          const fr = (w, h, x, y) => {
            const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), mats.trim);
            b.position.set(x, y, 0);
            leaf.add(b);
          };
          fr(0.07, leafH, (dir * 0.07) / 2, leafH / 2);
          fr(0.07, leafH, dir * (leafW - 0.035), leafH / 2);
          fr(leafW, 0.08, (dir * leafW) / 2, 0.04);
          fr(leafW, 0.08, (dir * leafW) / 2, leafH - 0.04);
          const gl = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.1, leafH - 0.14), mats.doorGlass);
          gl.position.set((dir * leafW) / 2, leafH / 2, 0);
          leaf.add(gl);
          const pull = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.4, 0.05), mats.brass);
          pull.position.set(dir * (leafW - 0.16), 1.15, 0.07);
          leaf.add(pull);
          hinge.add(leaf);
          hinge.userData.side = side;
          g.add(hinge);
          leaves.push(hinge);
        }
      }
    }
    if (v.front === 'stone' || v.front === 'stoneSmall') {
      const cols = v.front === 'stone' ? 2 : 1;
      const floors = v.front === 'stone' ? 2 : 1;
      const ww = v.front === 'stone' ? 2.3 : 2.6;
      for (let f = 0; f < floors; f++) {
        for (let c = 0; c < cols; c++) {
          const cx = cols === 1 ? 0 : (c - 0.5) * (v.w * 0.48);
          const hh = f === 0 ? 2.7 : 2.2;
          const y0 = f === 0 ? 0.25 : 3.4;
          const tex = T.windowGlow({ w: 256, h: Math.round(256 * hh / ww), cols: 2, floors: 1, seed: v.seed * 10 + f * 3 + c, shelves: false });
          const win = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), glowMaterial(tex, 0.85));
          win.position.set(cx, y0 + hh / 2, zf + 0.01);
          g.add(win);
          const fr = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.24, hh + 0.24, 0.12), mats.trim);
          fr.position.set(cx, y0 + hh / 2, zf - 0.075);
          g.add(fr);
        }
      }
      // oitão revestido de ripas de madeira, com janela estreita
      const gs = new THREE.Shape([new THREE.Vector2(-v.w / 2 + 0.05, v.h - 0.15), new THREE.Vector2(v.w / 2 - 0.05, v.h - 0.15), new THREE.Vector2(0, v.h + v.rh - 0.1)]);
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(gs), mats.cladding);
      gable.position.z = zf + 0.02;
      g.add(gable);
      const band = new THREE.Mesh(new THREE.BoxGeometry(v.w + 0.1, 0.18, 0.2), mats.trim);
      band.position.set(0, v.h - 0.16, zf + 0.05);
      g.add(band);
      const gt = T.windowGlow({ w: 128, h: 384, cols: 1, floors: 1, seed: v.seed + 40, shelves: false });
      const gwh = Math.min(2.4, v.rh * 0.55);
      const gw = new THREE.Mesh(new THREE.PlaneGeometry(0.8, gwh), glowMaterial(gt, 0.8));
      gw.position.set(0, v.h + v.rh * 0.32, zf + 0.04);
      g.add(gw);
      const gwf = new THREE.Mesh(new THREE.BoxGeometry(0.98, gwh + 0.18, 0.08), mats.trim);
      gwf.position.set(0, v.h + v.rh * 0.32, zf + 0.0);
      g.add(gwf);
      // arandelas ao lado das janelas do térreo
      for (const sx of v.front === 'stone' ? [-v.w / 2 + 0.45, v.w / 2 - 0.45] : [-1.75, 1.75]) {
        const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), mats.trim);
        sconce.position.set(sx, 2.35, zf + 0.08);
        g.add(sconce);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.1), mats.bollard);
        lamp.position.set(sx, 2.17, zf + 0.08);
        g.add(lamp);
        const wash = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), mats.wash);
        wash.position.set(sx, 1.45, zf + 0.025);
        g.add(wash);
      }
    }
    if (v.balcony) {
      const by = 0.12 + (v.h + v.rh - inset * 1.6 - 0.12) / 2 - 0.12;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(v.w - 0.4, 0.22, 1.6), mats.trim);
      slab.position.set(0, by, zf + 0.8);
      g.add(slab);
      const rail = new THREE.Mesh(new THREE.PlaneGeometry(v.w - 0.5, 1.05), mats.railGlass);
      rail.position.set(0, by + 0.62, zf + 1.58);
      g.add(rail);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(v.w - 0.4, 0.05, 0.06), mats.trim);
      cap.position.set(0, by + 1.15, zf + 1.58);
      g.add(cap);
    }
    if (v.chimney) {
      const cx = v.chimney * v.w * 0.22;
      const roofY = v.h + v.rh * (1 - Math.abs(cx) / (v.w / 2));
      const ch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 1.3), mats.stone);
      ch.position.set(cx, roofY + 0.6, v.z0 + v.d * 0.4);
      g.add(ch);
      const capm = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.18, 1.55), mats.trim);
      capm.position.set(cx, roofY + 2.25, v.z0 + v.d * 0.4);
      g.add(capm);
    }
    house.add(g);
  });

  // ligações envidraçadas de cobertura plana
  glowOrder = 1.5;
  const links = [
    { x0: -8.5, x1: -5, z0: -5, z1: 2.5 },
    { x0: 5, x1: 8.6, z0: -5, z1: 2.2 },
    { x0: 17.4, x1: 20.8, z0: -4.5, z1: 1.5 },
    { x0: -20.5, x1: -16.7, z0: -4.5, z1: 1.6 },
  ];
  links.forEach((L, i) => {
    const w = L.x1 - L.x0, d = L.z1 - L.z0, h = 3.9;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.stone);
    body.position.set((L.x0 + L.x1) / 2, FLOOR + h / 2, (L.z0 + L.z1) / 2);
    house.add(body);
    iso.push(body);
    const tex = T.windowGlow({ w: 256, h: 256, cols: 2, floors: 1, seed: 60 + i, shelves: false });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, h - 0.5), glowMaterial(tex, 0.9));
    win.position.set((L.x0 + L.x1) / 2, FLOOR + (h - 0.5) / 2 + 0.1, L.z1 + 0.02);
    house.add(win);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.3, d + 1.2), mats.trim);
    roofSlab.position.set((L.x0 + L.x1) / 2, FLOOR + h + 0.15, (L.z0 + L.z1) / 2 + 0.3);
    house.add(roofSlab);
  });

  return { house, iso, door: doorTargets[0], portal, leaves };
}

function buildTerrace(mats) {
  const g = new THREE.Group();
  // plataforma de pedra avançando sobre o lago
  const deck = new THREE.Mesh(new THREE.BoxGeometry(60, 4, 24), [mats.stone, mats.stone, mats.pavers, mats.stone, mats.stone, mats.stone]);
  deck.position.set(0, FLOOR - 2, 0);
  g.add(deck);
  // escada até a água
  for (let k = 0; k < 4; k++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, 0.6), mats.paversPlain);
    st.position.set(8, FLOOR - 0.18 - k * 0.36, 12.3 + k * 0.6);
    g.add(st);
  }
  // piscina elevada com borda infinita
  const px0 = -12.4, px1 = -2.4, pz0 = 7.4, pz1 = 10.9, ph = 0.55;
  const box = new THREE.Mesh(new THREE.BoxGeometry(px1 - px0, ph, pz1 - pz0), mats.stone);
  box.position.set((px0 + px1) / 2, FLOOR + ph / 2, (pz0 + pz1) / 2);
  g.add(box);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(px1 - px0 - 0.5, pz1 - pz0 - 0.5), mats.pool);
  water.rotation.x = -Math.PI / 2;
  water.position.set((px0 + px1) / 2, FLOOR + ph + 0.012, (pz0 + pz1) / 2);
  g.add(water);
  const lip = new THREE.Mesh(new THREE.PlaneGeometry(px1 - px0 - 0.5, ph * 0.9), mats.poolEdge);
  lip.position.set((px0 + px1) / 2, FLOOR + ph * 0.5, pz1 + 0.012);
  g.add(lip);
  // spa à direita
  const spa = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 2.6), mats.stone);
  spa.position.set(13.5, FLOOR + 0.25, 9.2);
  g.add(spa);
  const spaW = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.1), mats.pool);
  spaW.rotation.x = -Math.PI / 2;
  spaW.position.set(13.5, FLOOR + 0.51, 9.2);
  g.add(spaW);
  // fogo de chão
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.42, 20), mats.stone);
  pit.position.set(19.5, FLOOR + 0.21, 9.4);
  g.add(pit);
  const fire = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 20), mats.fire);
  fire.position.set(19.5, FLOOR + 0.44, 9.4);
  g.add(fire);
  // espreguiçadeiras
  for (let k = 0; k < 3; k++) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.32, 1.9), mats.cushion);
    ch.position.set(4 + k * 1.2, FLOOR + 0.16, 9.6);
    g.add(ch);
  }
  // balizadores
  const bollardGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8);
  for (let x = -27; x <= 27; x += 4.5) {
    if (x > -13 && x < 2.2) continue;
    const b = new THREE.Mesh(bollardGeo, mats.bollard);
    b.position.set(x, FLOOR + 0.25, 11.6);
    g.add(b);
  }
  return { group: g, fire, pool: water, iso: [deck, box, spa] };
}

// ---------- letreiro ----------
function buildWordmark(text, font) {
  const wm = T.wordmark(text, font);
  const tex = T.toTexture(wm.canvas, { aniso: 16 });
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  mat.color.setRGB(0.88, 0.9, 0.92);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.renderOrder = 2;
  mesh.userData.aspect = wm.aspect;
  mesh.userData.pad = wm.pad;
  mesh.name = 'wordmark';
  return mesh;
}

// ---------- montagem ----------
export function buildExterior({ renderer = null, quality = 'high', wordmarkText = 'MIRANTE', font = 'Archivo, sans-serif' } = {}) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x5d9fc4, 0.0011);

  const stoneTex = T.toTexture(T.stone(3), { repeat: [1 / 4, 1 / 4] });
  const paverTex = T.toTexture(T.pavers(), { repeat: [1 / 6, 1 / 6] });
  const mats = {
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 2.2, roughness: 0.92 }),
    roof: new THREE.MeshStandardMaterial({ map: T.toTexture(T.roof(), { repeat: [1 / 2, 1 / 2] }), color: '#8a919a', roughness: 0.5, metalness: 0.35 }),
    soffit: new THREE.MeshStandardMaterial({ map: T.toTexture(T.slats(), { repeat: [1 / 2, 1 / 2] }), color: '#ffd2a0', emissive: '#7a4518', emissiveIntensity: 0.35, roughness: 0.8 }),
    trim: new THREE.MeshStandardMaterial({ color: '#1d2024', roughness: 0.6, metalness: 0.2 }),
    pavers: new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.85 }),
    paversPlain: new THREE.MeshStandardMaterial({ color: '#a79d8b', roughness: 0.85 }),
    pool: new THREE.MeshBasicMaterial({ map: T.toTexture(T.pool()), color: new THREE.Color(1.5, 1.6, 1.7) }),
    poolEdge: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.2, 1.5), transparent: true, opacity: 0.85 }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.4) }),
    cushion: new THREE.MeshStandardMaterial({ color: '#e9e2d6', roughness: 0.9 }),
    bollard: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.3) }),
    railGlass: new THREE.MeshBasicMaterial({ color: '#bfe2ff', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    plinth: new THREE.MeshStandardMaterial({ map: T.toTexture(T.stone(19, ['#6e665a', '#5f584e', '#7a7265', '#575047']), { repeat: [1 / 3, 1 / 3] }), roughness: 0.95 }),
    cladding: new THREE.MeshStandardMaterial({ map: T.toTexture(T.slats(14), { repeat: [1 / 1.6, 1 / 1.6] }), color: '#a77d55', roughness: 0.85 }),
    wash: new THREE.MeshBasicMaterial({ map: T.toTexture(T.lightWash()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0.9, 0.6, 0.3) }),
    doorGlass: new THREE.MeshStandardMaterial({ color: '#fff1dc', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
    brass: new THREE.MeshStandardMaterial({ color: '#c79a5b', roughness: 0.3, metalness: 0.9 }),
  };

  const sky = buildSky();
  scene.add(sky);
  // luz ambiente do próprio céu (reflexos suaves no telhado metálico, na pedra e no vidro)
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const skyOnly = new THREE.Scene();
    skyOnly.add(sky.children[0].clone());
    scene.environment = pmrem.fromScene(skyOnly, 0, 0.5, 3200).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
  }
  scene.add(buildMountains());
  const terrain = buildTerrain();
  scene.add(terrain);
  scene.add(buildForest(quality === 'high' ? 1500 : 850));
  scene.add(buildRocksAndShrubs());
  const { house, iso, door, portal, leaves } = buildHouse(mats);
  scene.add(house);
  const terrace = buildTerrace(mats);
  scene.add(terrace.group);
  const lake = buildLake(quality === 'high' ? 0.6 : 0.42);
  scene.add(lake);
  const wordmark = buildWordmark(wordmarkText, font);
  scene.add(wordmark);

  // luz
  const hemi = new THREE.HemisphereLight('#9cc9ea', '#1b2a2e', renderer ? 0.85 : 1.25);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight('#cfe2ff', 1.5);
  moon.position.set(-300, 260, -420);
  scene.add(moon);
  const warm = [
    [0, 3.2, 9, 90],
    [-12.6, 3, 7.5, 60],
    [13, 3, 7.5, 60],
    [24, 2.6, 6.5, 35],
    [-23.6, 2.6, 6.5, 35],
  ];
  const warmLights = warm.map(([x, y, z, i]) => {
    const L = new THREE.PointLight('#ffb466', i, 26, 1.6);
    L.position.set(x, FLOOR + y, z);
    scene.add(L);
    return L;
  });
  const poolLight = new THREE.PointLight('#57e0ff', 25, 12, 1.6);
  poolLight.position.set(-7.4, FLOOR + 1.4, 9.4);
  scene.add(poolLight);
  const fireLight = new THREE.PointLight('#ff7a2a', 18, 10, 1.6);
  fireLight.position.set(19.5, FLOOR + 1.3, 9.4);
  scene.add(fireLight);

  const isoMeshes = [...iso, ...terrace.iso];
  scene.updateMatrixWorld(true);

  function fitWordmark(camera, base = 6.6) {
    const d = camera.position.z - WORD_Z;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visW = 2 * d * tanV * camera.aspect;
    const w = visW * 0.93;
    const h = w / wordmark.userData.aspect;
    wordmark.scale.set(w, h, 1);
    wordmark.userData.baseY = base - h * wordmark.userData.pad + h / 2;
    wordmark.position.set(0, wordmark.userData.baseY, WORD_Z);
  }

  const poolTex = mats.pool.map;
  const lightBase = warmLights.map((L) => L.intensity);
  let lastLights = -1;
  // lights: 0 = casa apagada, 1 = tudo aceso (anima na abertura, por volume)
  function setLights(k) {
    if (Math.abs(k - lastLights) < 0.002) return;
    lastLights = k;
    const on = (order) => smoothstep(order * 0.2, order * 0.2 + 0.34, k);
    for (const gl of GLOWS) {
      const f = 0.06 + 0.94 * on(gl.order);
      if (gl.portal) gl.mat.uniforms.glowColor.value.copy(gl.base).multiplyScalar(f);
      else gl.mat.color.copy(gl.base).multiplyScalar(f);
    }
    warmLights.forEach((L, i) => (L.intensity = lightBase[i] * on(i === 0 ? 0 : i < 3 ? 1 : 2)));
    const outdoor = on(2.4);
    poolLight.intensity = 25 * outdoor;
    mats.pool.color.setRGB(0.25 + 1.25 * outdoor, 0.3 + 1.3 * outdoor, 0.35 + 1.35 * outdoor);
    mats.bollard.color.setRGB(3 * outdoor + 0.05, 2.2 * outdoor + 0.04, 1.3 * outdoor + 0.03);
    const sc = on(1.3);
    mats.wash.color.setRGB(0.9 * sc, 0.6 * sc, 0.3 * sc);
  }

  function update(time, camera, lights = 1) {
    lake.material.uniforms.time.value = time;
    sky.position.copy(camera.position);
    const f = 1 + Math.sin(time * 7.3) * 0.08 + Math.sin(time * 13.1) * 0.06;
    fireLight.intensity = 18 * f * smoothstep(0.5, 0.9, lights);
    poolTex.offset.set(Math.sin(time * 0.3) * 0.02, time * 0.012);
    setLights(lights);
  }

  // porta: 0 = fechada, 1 = aberta (~105°, para fora)
  function setDoor(k) {
    const a = k * 1.84;
    for (const h of leaves) h.rotation.y = h.userData.side < 0 ? -a : a;
  }

  // portal: textura do interior renderizada com a câmera equivalente
  const portalMat = portal.material;
  const mainCam = { cam: null };
  portal.onBeforeRender = (r, sc, cam) => {
    portalMat.uniforms.uMix.value = cam === mainCam.cam ? portalMat.userData.mix || 0 : 0;
  };
  function setPortal(texture, w, h, mix, camera) {
    portalMat.uniforms.tPortal.value = texture;
    portalMat.uniforms.uRes.value.set(w, h);
    portalMat.userData.mix = mix;
    mainCam.cam = camera;
  }

  function setReflectionSize(w, h) {
    lake.getRenderTarget().setSize(Math.max(64, Math.round(w)), Math.max(64, Math.round(h)));
  }

  // Sombras: usadas só nas imagens pré-renderizadas (custam caro em tempo real).
  function enableShadows() {
    for (const L of [...warmLights, poolLight, fireLight]) {
      L.castShadow = true;
      L.shadow.mapSize.set(1024, 1024);
      L.shadow.bias = -0.002;
      L.shadow.normalBias = 0.03;
      L.shadow.radius = 4;
      L.shadow.camera.near = 0.3;
      L.shadow.camera.far = 30;
    }
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const lit = m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial);
      o.castShadow = !!lit && !m.transparent && o !== lake;
      o.receiveShadow = !!lit;
    });
  }

  return { scene, lake, wordmark, fitWordmark, update, door, isoMeshes, house, terrace, setReflectionSize, enableShadows, setDoor, setPortal, portal };
}
