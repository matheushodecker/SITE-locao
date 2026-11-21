// Interiores: grande salão (pé-direito duplo), cozinha/jantar e estúdio com o notebook.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './noise.js';
import * as T from './textures.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

function worldUV(geo, sx, sy) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  return geo;
}

// Parede com aberturas retangulares. axis 'x': corre em x (z fixo); axis 'z': corre em z (x fixo).
function wall(group, mat, axis, fixed, u0, u1, H, openings = [], t = 0.3, e0 = 0, e1 = 0) {
  u0 -= e0;
  u1 += e1;
  const cuts = new Set([u0, u1]);
  openings.forEach((o) => { cuts.add(Math.max(u0, o.u0)); cuts.add(Math.min(u1, o.u1)); });
  const us = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i], b = us[i + 1];
    if (b - a < 1e-3) continue;
    const mid = (a + b) / 2;
    const covering = openings.filter((o) => o.u0 <= mid && o.u1 >= mid).sort((p, q) => p.v0 - q.v0);
    let v = 0;
    const spans = [];
    for (const o of covering) {
      if (o.v0 > v) spans.push([v, o.v0]);
      v = Math.max(v, o.v1);
    }
    if (v < H) spans.push([v, H]);
    for (const [v0, v1] of spans) {
      const m = new THREE.Mesh(axis === 'x' ? box(b - a, v1 - v0, t) : box(t, v1 - v0, b - a), mat);
      if (axis === 'x') m.position.set(mid, (v0 + v1) / 2, fixed);
      else m.position.set(fixed, (v0 + v1) / 2, mid);
      group.add(m);
    }
  }
}

// Caixilhos finos dentro de uma abertura.
function mullions(group, mat, axis, fixed, o, cols, rows = 1, pane = null) {
  const w = o.u1 - o.u0, h = o.v1 - o.v0;
  if (pane) {
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pane);
    if (axis === 'x') gp.position.set(o.u0 + w / 2, o.v0 + h / 2, fixed);
    else {
      gp.rotation.y = Math.PI / 2;
      gp.position.set(fixed, o.v0 + h / 2, o.u0 + w / 2);
    }
    gp.renderOrder = 3;
    group.add(gp);
  }
  const add = (cx, cy, sw, sh) => {
    const m = new THREE.Mesh(axis === 'x' ? box(sw, sh, 0.08) : box(0.08, sh, sw), mat);
    if (axis === 'x') m.position.set(cx, cy, fixed);
    else m.position.set(fixed, cy, cx);
    group.add(m);
  };
  for (let i = 0; i <= cols; i++) add(o.u0 + (w / cols) * i, o.v0 + h / 2, 0.07, h);
  for (let j = 0; j <= rows; j++) add(o.u0 + w / 2, o.v0 + (h / rows) * j, w, 0.07);
}

function books(group, x0, x1, zFace, y0, shelves, shelfGap, facing, r) {
  const palette = ['#7a3b2e', '#2f4858', '#c9b79c', '#5b6b4a', '#8c6d46', '#26292c', '#d8d2c4', '#a2553a', '#3c3f58'];
  const list = [];
  for (let s = 0; s < shelves; s++) {
    let x = x0 + 0.05;
    while (x < x1 - 0.1) {
      if (r() < 0.08) { x += 0.15 + r() * 0.3; continue; }
      const w = 0.03 + r() * 0.045;
      const h = 0.2 + r() * 0.12;
      list.push({ x: x + w / 2, y: y0 + s * shelfGap + h / 2 + 0.02, w, h, c: palette[Math.floor(r() * palette.length)], tilt: r() < 0.04 ? 0.25 : 0 });
      x += w + 0.004;
    }
  }
  const mesh = new THREE.InstancedMesh(box(1, 1, 0.2), new THREE.MeshStandardMaterial({ roughness: 0.8 }), list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  list.forEach((b, i) => {
    // facing: eixo ao longo do qual as lombadas olham (+1/-1 em z, ou 'x')
    let p, sc;
    if (facing === 'x+' || facing === 'x-') {
      p = new THREE.Vector3(zFace, b.y, b.x);
      sc = new THREE.Vector3(b.w, b.h, 1);
      q.setFromEuler(new THREE.Euler(b.tilt, Math.PI / 2, 0));
    } else {
      p = new THREE.Vector3(b.x, b.y, zFace);
      sc = new THREE.Vector3(b.w, b.h, 1);
      q.setFromEuler(new THREE.Euler(0, 0, b.tilt));
    }
    m.compose(p, q, sc);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(b.c));
  });
  group.add(mesh);
}

export function buildInterior(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c1a28');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  const r = rng(321);
  const g = new THREE.Group();
  scene.add(g);

  const plankTex = T.toTexture(T.planks(5), { repeat: [1, 1] });
  const slatTex = T.toTexture(T.slats(9), { repeat: [1, 1] });
  const stoneTex = T.toTexture(T.stone(8, ['#b3a690', '#a39682', '#c2b59e', '#958872', '#ad9f87', '#8b7f6b']), { repeat: [1 / 1.6, 1 / 1.6] });
  const M = {
    plaster: new THREE.MeshStandardMaterial({ color: '#d8cbb6', roughness: 0.95 }),
    plasterWarm: new THREE.MeshStandardMaterial({ color: '#d9c7ab', roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.4, color: '#d2bea4' }),
    slats: new THREE.MeshStandardMaterial({ map: slatTex, roughness: 0.75, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: 1.2, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.45, metalness: 0.6 }),
    walnut: new THREE.MeshStandardMaterial({ color: '#5a3a24', roughness: 0.55 }),
    oak: new THREE.MeshStandardMaterial({ color: '#a77a4c', roughness: 0.6 }),
    beam: new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 0.7 }),
    fabric: new THREE.MeshStandardMaterial({ color: '#d6cdbf', roughness: 1 }),
    fabricDark: new THREE.MeshStandardMaterial({ color: '#6c5e50', roughness: 1 }),
    quartz: new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.22 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#2f4a2c', roughness: 0.9 }),
    pot: new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.7 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.05) }),
    glowSoft: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.9, 0.55) }),
    fire: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.9, 0.45) }),
    black: new THREE.MeshStandardMaterial({ color: '#0f0f10', roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: '#dcebf5', transparent: true, opacity: 0.08, roughness: 0.03, metalness: 0, envMapIntensity: 1.1, depthWrite: false, side: THREE.DoubleSide }),
  };

  const floorGeo = (w, d) => worldUV(new THREE.PlaneGeometry(w, d), w / 4, d / 4).rotateX(-Math.PI / 2);
  const addFloor = (x0, x1, z0, z1) => {
    const f = new THREE.Mesh(floorGeo(x1 - x0, z1 - z0), M.floor);
    f.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    g.add(f);
  };

  // ======== GRANDE SALÃO x[-7,7] z[-16,0] ========
  const GH = 6.5, RIDGE = 10;
  addFloor(-7, 7, -16, 0);
  // parede esquerda (escada) e direita (abertura para a cozinha)
  wall(g, M.plaster, 'z', -7.15, -16, 0, GH, [], 0.3, 0.3, 0.15);
  wall(g, M.plaster, 'z', 7.15, -16, 0, GH, [{ u0: -12, u1: -4.4, v0: 0, v1: 3.7 }], 0.3, 0.3, 0.15);
  // fundo com duas janelas altas e lareira de pedra
  const backWins = [{ u0: -5.4, u1: -3.6, v0: 0.4, v1: 6.2 }, { u0: 3.6, u1: 5.4, v0: 0.4, v1: 6.2 }];
  wall(g, M.plaster, 'x', -16.15, -7, 7, GH, backWins, 0.3, 0.3, 0.3);
  backWins.forEach((o) => mullions(g, M.steel, 'x', -16.05, o, 1, 3, M.glass));
  // oitão do fundo (triângulo)
  const tri = new THREE.Shape([new THREE.Vector2(-7.3, 0), new THREE.Vector2(7.3, 0), new THREE.Vector2(0, RIDGE - GH)]);
  const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(tri), M.plaster);
  triMesh.position.set(0, GH, -16);
  g.add(triMesh);
  // frente de vidro (por onde se entra)
  // fachada de vidro com a porta dupla de entrada (vão x ∈ [-1.25, 1.25], 3 m de altura)
  mullions(g, M.steel, 'x', 0.05, { u0: -7.0, u1: -1.3, v0: 0, v1: GH - 0.2 }, 2, 2, M.glass);
  mullions(g, M.steel, 'x', 0.05, { u0: 1.3, u1: 7.0, v0: 0, v1: GH - 0.2 }, 2, 2, M.glass);
  mullions(g, M.steel, 'x', 0.05, { u0: -1.3, u1: 1.3, v0: 3.05, v1: GH - 0.2 }, 1, 1, M.glass);
  for (const x of [-1.3, 1.3]) {
    const jamb = new THREE.Mesh(box(0.12, 3.05, 0.2), M.steel);
    jamb.position.set(x, 1.525, 0.05);
    g.add(jamb);
  }
  const doorHead = new THREE.Mesh(box(2.72, 0.14, 0.2), M.steel);
  doorHead.position.set(0, 3.05, 0.05);
  g.add(doorHead);
  const frontHeader = new THREE.Mesh(box(14.6, 0.3, 0.3), M.beam);
  frontHeader.position.set(0, GH - 0.15, 0.05);
  g.add(frontHeader);
  const threshold = new THREE.Mesh(box(2.6, 0.03, 0.4), M.steel);
  threshold.position.set(0, 0.015, 0.05);
  g.add(threshold);
  const frontTri = new THREE.Mesh(new THREE.ShapeGeometry(tri), M.glass);
  frontTri.position.set(0, GH, 0.05);
  g.add(frontTri);
  // forro inclinado de ripas
  const slope = Math.hypot(7.4, RIDGE - GH);
  const ang = Math.atan2(RIDGE - GH, 7.4);
  for (const side of [-1, 1]) {
    const geo = worldUV(new THREE.PlaneGeometry(slope, 16.4), slope / 2.2, 16.4 / 2.2);
    const c = new THREE.Mesh(geo, M.slats);
    c.rotation.set(-Math.PI / 2, 0, -side * ang, 'ZYX');
    c.position.set(side * 3.7, (GH + RIDGE) / 2, -8);
    g.add(c);
  }
  // tirantes escuros
  for (const z of [-3.6, -12.4]) {
    const tb = new THREE.Mesh(box(14.3, 0.32, 0.26), M.beam);
    tb.position.set(0, GH - 0.1, z);
    g.add(tb);
  }
  const ridgeBeam = new THREE.Mesh(box(0.34, 0.4, 16.4), M.beam);
  ridgeBeam.position.set(0, RIDGE - 0.25, -8);
  g.add(ridgeBeam);
  // lareira em pedra
  const breast = new THREE.Mesh(box(4.6, RIDGE, 0.6), M.stone);
  breast.position.set(0, RIDGE / 2, -15.7);
  g.add(breast);
  const firebox = new THREE.Mesh(box(3.8, 0.7, 0.1), M.black);
  firebox.position.set(0, 0.95, -15.38);
  g.add(firebox);
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.26), M.fire);
  flame.position.set(0, 0.86, -15.32);
  g.add(flame);
  const hearth = new THREE.Mesh(box(5.2, 0.32, 0.9), M.stone);
  hearth.position.set(0, 0.16, -15.1);
  g.add(hearth);
  // escada flutuante
  for (let k = 0; k < 21; k++) {
    const st = new THREE.Mesh(box(1.25, 0.09, 0.42), M.oak);
    st.position.set(-6.38, 0.19 + k * 0.185, -2.6 - k * 0.45);
    g.add(st);
  }
  const mezz = new THREE.Mesh(box(3.2, 0.3, 4), M.oak);
  mezz.position.set(-5.4, 4.0, -14);
  g.add(mezz);
  const mezzGlass = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.1), M.glass);
  mezzGlass.rotation.y = Math.PI / 2;
  mezzGlass.position.set(-3.8, 4.7, -14);
  g.add(mezzGlass);
  const rail = new THREE.Mesh(box(0.05, 0.05, 10.2), M.steel);
  rail.position.set(-5.75, 2.9, -7.3);
  rail.rotation.x = Math.atan2(3.9, 9.45);
  g.add(rail);
  // tapete, sofá, mesa, poltronas
  const rugM = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 4.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.toTexture(T.rug(7)), roughness: 1 }));
  rugM.position.set(0.3, 0.012, -11.2);
  g.add(rugM);
  const sofa = new THREE.Group();
  const sSeat = new THREE.Mesh(rbox(4.6, 0.28, 1.05, 0.06), M.fabric);
  sSeat.position.set(0, 0.17, 0);
  for (let k = 0; k < 3; k++) {
    const sc = new THREE.Mesh(rbox(1.5, 0.18, 0.92, 0.08), M.fabric);
    sc.position.set(-1.53 + k * 1.53, 0.38, -0.05);
    sofa.add(sc);
  }
  const sBack = new THREE.Mesh(rbox(4.6, 0.82, 0.3, 0.1), M.fabric);
  sBack.position.set(0, 0.45, 0.4);
  const sArm = new THREE.Mesh(rbox(1.05, 0.42, 2.6, 0.08), M.fabric);
  sArm.position.set(-2.82, 0.21, -0.78);
  const sArmB = new THREE.Mesh(rbox(0.3, 0.82, 2.6, 0.1), M.fabric);
  sArmB.position.set(-3.22, 0.45, -0.78);
  const cush = new THREE.Mesh(rbox(0.5, 0.45, 0.16, 0.07), M.fabricDark);
  cush.position.set(1.6, 0.66, 0.2);
  cush.rotation.z = 0.2;
  const cush2 = new THREE.Mesh(rbox(0.46, 0.42, 0.15, 0.07), new THREE.MeshStandardMaterial({ color: '#9a6a48', roughness: 1 }));
  cush2.position.set(-1.9, 0.64, 0.2);
  cush2.rotation.z = -0.15;
  sofa.add(sSeat, sBack, sArm, sArmB, cush, cush2);
  sofa.position.set(0.6, 0, -9.3);
  g.add(sofa);
  const ct = new THREE.Mesh(rbox(1.8, 0.36, 0.95, 0.03), M.walnut);
  ct.position.set(0.5, 0.18, -11.6);
  g.add(ct);
  for (const x of [-2.6, 3.6]) {
    const ch = new THREE.Group();
    const seat = new THREE.Mesh(rbox(0.95, 0.4, 0.95, 0.09), M.fabricDark);
    seat.position.y = 0.2;
    const back = new THREE.Mesh(rbox(0.95, 0.75, 0.22, 0.09), M.fabricDark);
    back.position.set(0, 0.45, 0.4);
    ch.add(seat, back);
    ch.position.set(x, 0, -13.2);
    ch.rotation.y = x < 0 ? -2.3 : 2.3;
    g.add(ch);
  }
  // vasos com plantas
  const plant = (x, z, s = 1) => {
    const p = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.26 * s, 0.6 * s, 18), M.pot);
    pot.position.y = 0.3 * s;
    p.add(pot);
    for (let i = 0; i < 9; i++) {
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.28 * s * (0.7 + r() * 0.6), 10, 8), M.leaf);
      lf.position.set((r() - 0.5) * 0.7 * s, (0.9 + r() * 1.3) * s, (r() - 0.5) * 0.7 * s);
      lf.scale.set(1, 0.7, 1);
      p.add(lf);
    }
    p.position.set(x, 0, z);
    g.add(p);
  };
  plant(-6.2, -15.1, 1.2);
  plant(6.2, -15.1, 1.1);
  plant(6.3, -0.9, 0.9);
  // lustre de anéis
  const rings = new THREE.Group();
  [1.5, 1.05, 0.62].forEach((rad, i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.035, 8, 64), M.glow);
    t.rotation.x = Math.PI / 2;
    t.position.y = -i * 0.42;
    rings.add(t);
  });
  rings.position.set(0.3, 6.4, -9.5);
  g.add(rings);
  for (const a of [0, 2.1, 4.2]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3.5), M.steel);
    cable.position.set(0.3 + Math.cos(a) * 1.5, 8.15, -9.5 + Math.sin(a) * 1.5);
    g.add(cable);
  }
  // quadro na parede direita
  const art = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.5), new THREE.MeshStandardMaterial({ map: T.toTexture(T.painting(4)), roughness: 0.9 }));
  art.rotation.y = -Math.PI / 2;
  art.position.set(6.98, 2.7, -2.2);
  g.add(art);
  const artFrame = new THREE.Mesh(box(0.06, 2.6, 2.1), M.black);
  artFrame.position.set(7.0, 2.7, -2.2);
  g.add(artFrame);
  const art2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.0), new THREE.MeshStandardMaterial({ map: T.toTexture(T.painting(11, ['#151515', '#d8d0c0', '#8a6a3e'])), roughness: 0.9 }));
  art2.position.set(-1.1, 3.3, -15.39);
  art2.visible = false;
  g.add(art2);

  // objetos do salão: livros na mesa de centro, luminária de piso, mesa lateral
  [['#2f4858', 0.42], ['#c9b79c', 0.38]].forEach(([c, w], i) => {
    const b = new THREE.Mesh(rbox(w, 0.05, 0.3, 0.01), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    b.position.set(0.2 + i * 0.05, 0.385 + i * 0.05, -11.55);
    b.rotation.y = 0.2 - i * 0.35;
    g.add(b);
  });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2724', roughness: 0.4, side: THREE.DoubleSide }));
  bowl.position.set(0.95, 0.52, -11.6);
  g.add(bowl);
  const fl = new THREE.Group();
  const flStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 8), M.steel);
  flStem.position.y = 0.8;
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 20), M.steel);
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.32, 24, 1, true), M.glowSoft);
  flShade.position.y = 1.7;
  fl.add(flStem, flBase, flShade);
  fl.position.set(-3.5, 0, -8.4);
  g.add(fl);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 24), M.walnut);
  side.position.set(-3.1, 0.25, -9.4);
  g.add(side);

  // ======== COZINHA / JANTAR x[7,25] z[-14,-2] ========
  const KH = 4.2;
  addFloor(7, 25, -14, -2);
  const kFront = { u0: 8.4, u1: 23.6, v0: 0.5, v1: 3.7 };
  wall(g, M.plaster, 'x', -1.85, 7, 25, KH, [kFront]);
  mullions(g, M.steel, 'x', -1.8, kFront, 6, 1, M.glass);
  wall(g, M.plaster, 'x', -14.15, 7, 25, KH);
  const kCeil = new THREE.Mesh(new THREE.PlaneGeometry(18, 12).rotateX(Math.PI / 2), M.plasterWarm);
  kCeil.position.set(16, KH, -8);
  g.add(kCeil);
  for (let x = 8.5; x < 25; x += 2.6) {
    const b = new THREE.Mesh(box(0.28, 0.38, 12), M.beam);
    b.position.set(x, KH - 0.19, -8);
    g.add(b);
  }
  // marcenaria ao fundo
  const cab = new THREE.Mesh(box(13, 0.9, 0.65), M.walnut);
  cab.position.set(17.5, 0.45, -13.6);
  g.add(cab);
  const ctop = new THREE.Mesh(box(13, 0.05, 0.7), M.quartz);
  ctop.position.set(17.5, 0.92, -13.6);
  g.add(ctop);
  const splash = new THREE.Mesh(box(13, 0.8, 0.05), M.stone);
  splash.position.set(17.5, 1.35, -13.95);
  g.add(splash);
  const upper = new THREE.Mesh(box(13, 1.6, 0.4), M.walnut);
  upper.position.set(17.5, 2.6, -13.8);
  g.add(upper);
  const led = new THREE.Mesh(box(12.6, 0.02, 0.04), M.glow);
  led.position.set(17.5, 1.79, -13.6);
  g.add(led);
  const tall = new THREE.Mesh(box(3.2, KH - 0.4, 0.7), M.walnut);
  tall.position.set(9.4, (KH - 0.4) / 2, -13.6);
  g.add(tall);
  const niche = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.36, 0.2) }));
  niche.position.set(9.4, 1.9, -13.24);
  g.add(niche);
  for (let k = 0; k < 3; k++) {
    const sh = new THREE.Mesh(box(2.2, 0.04, 0.3), M.walnut);
    sh.position.set(9.4, 1.35 + k * 0.5, -13.15);
    g.add(sh);
  }
  // ilha
  const island = new THREE.Mesh(rbox(6, 0.9, 1.3, 0.02), M.walnut);
  island.position.set(18.5, 0.45, -10.4);
  g.add(island);
  const itop = new THREE.Mesh(rbox(6.1, 0.07, 1.4, 0.015), M.quartz);
  itop.position.set(18.5, 0.93, -10.4);
  g.add(itop);
  for (let k = 0; k < 4; k++) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.72, 16), M.oak);
    stool.position.set(16.4 + k * 1.4, 0.36, -9.4);
    g.add(stool);
  }
  const bar = new THREE.Mesh(box(4.2, 0.05, 0.06), M.glow);
  bar.position.set(18.5, 2.75, -10.4);
  g.add(bar);
  const barBody = new THREE.Mesh(box(4.3, 0.08, 0.12), M.steel);
  barBody.position.set(18.5, 2.8, -10.4);
  g.add(barBody);
  // mesa de jantar
  const table = new THREE.Mesh(rbox(5.6, 0.08, 1.15, 0.02), M.walnut);
  table.position.set(13, 0.76, -4.2);
  g.add(table);
  for (const x of [10.6, 15.4]) {
    const leg = new THREE.Mesh(box(0.1, 0.72, 0.9), M.steel);
    leg.position.set(x, 0.36, -4.2);
    g.add(leg);
  }
  for (let k = 0; k < 5; k++) {
    for (const s of [-1, 1]) {
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(rbox(0.48, 0.06, 0.46, 0.02), M.oak);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(rbox(0.48, 0.5, 0.05, 0.02), M.oak);
      back.position.set(0, 0.72, 0.22 * s);
      chair.add(seat, back);
      chair.position.set(11 + k * 1.0, 0, -4.2 + s * 0.85);
      g.add(chair);
    }
  }
  for (let k = 0; k < 5; k++) {
    const pend = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), M.glow);
    pend.position.set(11 + k * 1.0, 2.35 + (k % 2) * 0.18, -4.2);
    g.add(pend);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, KH - 2.4), M.steel);
    cable.position.set(11 + k * 1.0, (KH + 2.4) / 2, -4.2);
    g.add(cable);
  }
  // objetos da cozinha: tapete sob a mesa, vasos com galhos, fruteira
  const krug = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.toTexture(T.rug(15, ['#cbbfae', '#a89a85', '#4f4234'])), roughness: 1 }));
  krug.position.set(13, 0.012, -4.2);
  g.add(krug);
  for (const [x, h] of [[12.2, 0.34], [13.6, 0.26]]) {
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, h, 20), new THREE.MeshStandardMaterial({ color: '#d9d2c6', roughness: 0.35 }));
    vase.position.set(x, 0.8 + h / 2, -4.2);
    g.add(vase);
    for (let k = 0; k < 4; k++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.7, 5), M.beam);
      br.position.set(x + (r() - 0.5) * 0.1, 0.8 + h + 0.3, -4.2 + (r() - 0.5) * 0.1);
      br.rotation.set((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
      g.add(br);
    }
  }
  const fbowl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.5, side: THREE.DoubleSide }));
  fbowl.position.set(17.6, 1.18, -10.4);
  g.add(fbowl);
  ['#d98b2b', '#c4452b', '#e0b03a', '#8aa23a'].forEach((c, i) => {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));
    fruit.position.set(17.52 + (i % 2) * 0.12, 1.02 + 0.05 * Math.floor(i / 2), -10.45 + (i % 3) * 0.06);
    g.add(fruit);
  });
  plant(23.6, -2.7, 1.0);

  // divisória de aço e vidro para o estúdio
  const door = { u0: -9.4, u1: -6.6, v0: 0, v1: 2.7 };
  const partO = { u0: -14, u1: -2, v0: 0, v1: KH };
  mullions(g, M.steel, 'z', 25, { u0: -14, u1: -9.4, v0: 0, v1: 3.4 }, 3, 2, M.glass);
  mullions(g, M.steel, 'z', 25, { u0: -6.6, u1: -2, v0: 0, v1: 3.4 }, 3, 2, M.glass);
  mullions(g, M.steel, 'z', 25, { u0: door.u0, u1: door.u1, v0: door.v1, v1: 3.4 }, 2, 1, M.glass);
  // testeira entre o forro da cozinha (4,2 m) e o do estúdio (3,4 m)
  const header = new THREE.Mesh(box(0.3, KH - 3.4 + 0.02, 12.6), M.plasterWarm);
  header.position.set(25, (KH + 3.4) / 2, -8);
  g.add(header);
  void partO;

  // ======== ESTÚDIO x[25,33] z[-14,-2] ========
  const SH = 3.4;
  addFloor(25, 33, -14, -2);
  const sWin = { u0: -10, u1: -6, v0: 0.85, v1: 3.0 };
  wall(g, M.plaster, 'z', 33.15, -14, -2, SH, [sWin], 0.3, 0.3, 0.3);
  mullions(g, M.steel, 'z', 33.05, sWin, 2, 1, M.glass);
  wall(g, M.plaster, 'x', -14.15, 25, 33, SH, [], 0.3, 0, 0.3);
  wall(g, M.plaster, 'x', -1.85, 25, 33, SH, [], 0.3, 0, 0.3);
  const sCeil = new THREE.Mesh(new THREE.PlaneGeometry(8, 12).rotateX(Math.PI / 2), M.plasterWarm);
  sCeil.position.set(29, SH, -8);
  g.add(sCeil);
  const sBeam = new THREE.Mesh(box(8, 0.3, 0.3), M.beam);
  sBeam.position.set(29, SH - 0.15, -8);
  g.add(sBeam);
  // estantes ao lado da janela
  for (const [z0, z1] of [[-14, -10.25], [-5.75, -2]]) {
    const sh = new THREE.Mesh(box(0.42, SH, z1 - z0), M.walnut);
    sh.position.set(32.75, SH / 2, (z0 + z1) / 2);
    g.add(sh);
    for (let k = 0; k < 6; k++) {
      const shelf = new THREE.Mesh(box(0.44, 0.04, z1 - z0 - 0.1), M.oak);
      shelf.position.set(32.5, 0.3 + k * 0.5, (z0 + z1) / 2);
      g.add(shelf);
    }
    books(g, z0 + 0.1, z1 - 0.1, 32.45, 0.32, 6, 0.5, 'x-', r);
  }
  // mesa, luminária, livros, notebook
  const desk = new THREE.Mesh(rbox(1.2, 0.05, 2.4, 0.015), M.walnut);
  desk.position.set(31.15, 0.75, -8);
  g.add(desk);
  for (const z of [-9.1, -6.9]) {
    const leg = new THREE.Mesh(box(1.0, 0.72, 0.05), M.steel);
    leg.position.set(31.15, 0.36, z);
    g.add(leg);
  }
  const lampBase = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: '#b0582c', roughness: 0.4 }));
  lampBase.scale.y = 1.25;
  lampBase.position.set(31.35, 0.91, -9.05);
  g.add(lampBase);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.2, 20, 1, true), M.glowSoft);
  shade.position.set(31.35, 1.17, -9.05);
  g.add(shade);
  const stack = [['#2f4858', 0.3], ['#c9b79c', 0.28], ['#7a3b2e', 0.26]];
  stack.forEach(([c, w], i) => {
    const b = new THREE.Mesh(box(w, 0.045, 0.22), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    b.position.set(31.25, 0.8 + i * 0.047, -6.95);
    b.rotation.y = (i - 1) * 0.12;
    g.add(b);
  });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 16), new THREE.MeshStandardMaterial({ color: '#f2efe9', roughness: 0.3 }));
  mug.position.set(30.85, 0.82, -9.0);
  g.add(mug);
  // computador: monitor de 27" voltado para -x, teclado e mouse
  const alu = new THREE.MeshStandardMaterial({ color: '#a9adb3', roughness: 0.32, metalness: 0.85 });
  const MW = 0.6, MH = 0.3375; // tela 16:9
  const MX = 31.5, MY = 1.08, MZ = -8.0;
  const bezel = new THREE.Mesh(rbox(0.03, MH + 0.026, MW + 0.026, 0.006), new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.4 }));
  bezel.position.set(MX + 0.017, MY, MZ);
  g.add(bezel);
  const housing = new THREE.Mesh(rbox(0.04, MH * 0.78, MW * 0.78, 0.015), alu);
  housing.position.set(MX + 0.045, MY, MZ);
  g.add(housing);
  const neck = new THREE.Mesh(rbox(0.03, 0.27, 0.08, 0.01), alu);
  neck.position.set(MX + 0.09, 0.905, MZ);
  neck.rotation.z = -0.12;
  g.add(neck);
  const foot = new THREE.Mesh(rbox(0.21, 0.012, 0.25, 0.005), alu);
  foot.position.set(MX + 0.05, 0.782, MZ);
  g.add(foot);
  // tela: B = página do projeto (embaixo), A = navegador com os projetos (em cima, some ao "clicar")
  const SCW = 2560, SCH = 1440, CHROME = 84;
  const screenCanvas = T.canvas(SCW, SCH);
  const sctx = screenCanvas.getContext('2d');
  sctx.fillStyle = '#0b1622';
  sctx.fillRect(0, 0, SCW, SCH);
  const screenTex = T.toTexture(screenCanvas);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), screenMat);
  screen.rotation.y = -Math.PI / 2;
  screen.position.set(MX - 0.001, MY, MZ);
  g.add(screen);
  const listCanvas = T.canvas(2048, 1152);
  const lctx = listCanvas.getContext('2d');
  lctx.fillStyle = '#0b1622';
  lctx.fillRect(0, 0, 2048, 1152);
  const listTex = T.toTexture(listCanvas);
  const listMat = new THREE.MeshBasicMaterial({ map: listTex, transparent: true, toneMapped: false });
  const listScreen = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), listMat);
  listScreen.rotation.y = -Math.PI / 2;
  listScreen.position.set(MX - 0.0025, MY, MZ);
  listScreen.renderOrder = 4;
  g.add(listScreen);
  const screenGlow = new THREE.PointLight('#a8ccff', 0.45, 2.2, 2);
  screenGlow.position.set(MX - 0.4, MY, MZ);
  scene.add(screenGlow);
  const kb = new THREE.Mesh(rbox(0.13, 0.012, 0.4, 0.005), alu);
  kb.position.set(30.92, 0.782, MZ);
  g.add(kb);
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.11).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.toTexture(T.keyboard()), color: '#9a9c9e', roughness: 0.7 }));
  keys.position.set(30.92, 0.7885, MZ);
  g.add(keys);
  const mouse = new THREE.Mesh(rbox(0.1, 0.028, 0.058, 0.02), new THREE.MeshStandardMaterial({ color: '#b9b7b3', roughness: 0.45 }));
  mouse.position.set(30.95, 0.79, -7.62);
  g.add(mouse);

  // cadeira ergonômica (de frente para +x); começa encostada na mesa
  const chair = new THREE.Group();
  const mesh = new THREE.MeshStandardMaterial({ color: '#25282c', roughness: 0.85 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 16), M.steel);
  hub.position.y = 0.09;
  chair.add(hub);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(rbox(0.32, 0.035, 0.05, 0.012), M.steel);
    leg.position.set(Math.cos(a) * 0.16, 0.085, Math.sin(a) * 0.16);
    leg.rotation.y = -a;
    chair.add(leg);
    const caster = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), M.black);
    caster.position.set(Math.cos(a) * 0.31, 0.03, Math.sin(a) * 0.31);
    chair.add(caster);
  }
  const gas = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 12), M.steel);
  gas.position.y = 0.27;
  chair.add(gas);
  const seat = new THREE.Mesh(rbox(0.5, 0.08, 0.5, 0.035), mesh);
  seat.position.set(0.02, 0.48, 0);
  chair.add(seat);
  const spine = new THREE.Mesh(rbox(0.035, 0.34, 0.06, 0.01), M.steel);
  spine.position.set(-0.25, 0.62, 0);
  chair.add(spine);
  const back = new THREE.Mesh(rbox(0.05, 0.58, 0.46, 0.03), mesh);
  back.position.set(-0.27, 0.88, 0);
  back.rotation.z = 0.12;
  chair.add(back);
  const head = new THREE.Mesh(rbox(0.05, 0.14, 0.26, 0.03), mesh);
  head.position.set(-0.33, 1.25, 0);
  head.rotation.z = 0.12;
  chair.add(head);
  for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(rbox(0.03, 0.2, 0.03, 0.01), M.steel);
    post.position.set(-0.02, 0.6, sz * 0.27);
    chair.add(post);
    const pad = new THREE.Mesh(rbox(0.26, 0.03, 0.07, 0.012), mesh);
    pad.position.set(0.0, 0.71, sz * 0.27);
    chair.add(pad);
  }
  const CHAIR = { tucked: [30.18, -8.0, 0], pulled: [29.28, -8.62, 0.62], seated: [29.8, -8.0, 0] };
  chair.position.set(CHAIR.tucked[0], 0, CHAIR.tucked[1]);
  g.add(chair);
  const prug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.toTexture(T.persian()), roughness: 1 }));
  prug.position.set(30.4, 0.012, -8);
  g.add(prug);
  plant(26, -13.2, 0.9);
  const art3 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.6), new THREE.MeshStandardMaterial({ map: T.toTexture(T.painting(23, ['#1c1c1c', '#cbbfa9', '#5f7487'])), roughness: 0.9 }));
  art3.position.set(28.4, 1.8, -13.98);
  g.add(art3);

  // ======== paisagens atrás das janelas ========
  const placeholder = T.canvas(256, 128);
  const pctx = placeholder.getContext('2d');
  const pg = pctx.createLinearGradient(0, 0, 0, 128);
  pg.addColorStop(0, '#0a2340');
  pg.addColorStop(1, '#3f86ad');
  pctx.fillStyle = pg;
  pctx.fillRect(0, 0, 256, 128);
  const phTex = T.toTexture(placeholder);
  const backMat = new THREE.MeshBasicMaterial({ map: phTex });
  const lakeMat = new THREE.MeshBasicMaterial({ map: phTex });
  const studyMat = new THREE.MeshBasicMaterial({ map: phTex });
  const bdBack = new THREE.Mesh(new THREE.PlaneGeometry(90, 45), backMat);
  bdBack.position.set(0, 9, -42);
  scene.add(bdBack);
  const bdFront = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), lakeMat);
  bdFront.rotation.y = Math.PI;
  bdFront.position.set(16, 6, 24);
  scene.add(bdFront);
  const bdStudy = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), studyMat);
  bdStudy.rotation.y = -Math.PI / 2;
  bdStudy.position.set(52, 4.5, -8);
  scene.add(bdStudy);

  // ======== luzes ========
  scene.add(new THREE.HemisphereLight('#ffe2c4', '#3a2a1e', 0.32));
  const lights = [
    ['#ffbe7e', 42, [0.3, 5.6, -9.5], 22],
    ['#ff8a3a', 12, [0, 1.3, -14.2], 9],
    ['#ffc98c', 14, [13, 2.9, -4.2], 9],
    ['#ffd2a0', 12, [18.5, 2.5, -10.4], 8],
    ['#ffc78a', 10, [17, 3.6, -7], 14],
    ['#ffb870', 5, [31.3, 1.25, -9.0], 5],
    ['#ffcd96', 7, [28.6, 3.0, -7], 9],
  ];
  const lightRefs = lights.map(([c, i, p, d]) => {
    const L = new THREE.PointLight(c, i, d, 1.7);
    L.position.set(...p);
    scene.add(L);
    return L;
  });
  const fireLight = lightRefs[1];

  // Sombras: usadas só nas imagens pré-renderizadas.
  function enableShadows() {
    [0, 2, 3, 5, 6].forEach((i) => {
      const L = lightRefs[i];
      L.castShadow = true;
      L.shadow.mapSize.set(2048, 2048);
      L.shadow.bias = -0.0015;
      L.shadow.normalBias = 0.02;
      L.shadow.radius = 6;
      L.shadow.camera.near = 0.1;
      L.shadow.camera.far = 30;
    });
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const lit = m && m.isMeshStandardMaterial;
      o.castShadow = !!lit && !m.transparent;
      o.receiveShadow = !!lit;
    });
  }

  scene.updateMatrixWorld(true);

  function setBackdrops({ mountain, lake }) {
    if (mountain) {
      backMat.map = mountain;
      studyMat.map = mountain;
      backMat.needsUpdate = studyMat.needsUpdate = true;
    }
    if (lake) {
      lakeMat.map = lake;
      lakeMat.needsUpdate = true;
    }
  }

  // Barra do navegador desenhada no topo das telas.
  function chrome(ctx, W, H, ch, url) {
    ctx.fillStyle = '#e7ecee';
    ctx.fillRect(0, 0, W, ch);
    ctx.fillStyle = '#cfd6d9';
    ctx.fillRect(0, ch - 2, W, 2);
    ['#ff6159', '#ffbd2e', '#28c941'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(ch * 0.45 + i * ch * 0.32, ch / 2, ch * 0.1, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(W * 0.3, ch * 0.2, W * 0.4, ch * 0.6, ch * 0.3);
    ctx.fill();
    ctx.fillStyle = '#4b5a63';
    ctx.font = `500 ${Math.round(ch * 0.3)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(url, W / 2, ch / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Região da tela que vira a janela do navegador: área abaixo da barra, na proporção da janela.
  function region(aspect) {
    const cw = SCW, chh = SCH - CHROME;
    let rw = cw, rh = cw / aspect;
    if (rh > chh) {
      rh = chh;
      rw = chh * aspect;
    }
    return { x: (cw - rw) / 2, y: CHROME + (chh - rh) / 2, w: rw, h: rh };
  }
  function screenRegion(aspect) {
    const r = region(aspect);
    const u = (r.x + r.w / 2) / SCW, v = (r.y + r.h / 2) / SCH;
    // plano da tela: largura em z (+z à direita de quem olha para +x), altura em y
    const center = new THREE.Vector3(MX - 0.001, MY + (0.5 - v) * MH, MZ + (u - 0.5) * MW);
    return { center, height: (r.h / SCH) * MH };
  }

  // A tela mostra a página do projeto exatamente como no navegador: imagem (object-fit: cover)
  // e o sombreado do CSS, na região com a proporção da janela.
  function setScreen(img, aspect = 16 / 10, mobile = false) {
    const W = SCW, H = SCH;
    const r = region(aspect);
    const cover = (x, y, w, h) => {
      if (!img) return;
      const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      sctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    };
    sctx.fillStyle = '#0a1622';
    sctx.fillRect(0, 0, W, H);
    chrome(sctx, W, H, CHROME, 'mirante.arq.br/casa-lume');
    // fora da região (quando a janela é mais estreita que o monitor) a imagem continua, escurecida
    cover(0, CHROME, W, H - CHROME);
    sctx.fillStyle = 'rgba(6,16,26,0.72)';
    sctx.fillRect(0, CHROME, W, H - CHROME);
    sctx.save();
    sctx.beginPath();
    sctx.rect(r.x, r.y, r.w, r.h);
    sctx.clip();
    cover(r.x, r.y, r.w, r.h);
    const grad = (x0, y0, x1, y1, stops) => {
      const gr = sctx.createLinearGradient(x0, y0, x1, y1);
      stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(5,15,24,${a})`));
      sctx.fillStyle = gr;
      sctx.fillRect(r.x, r.y, r.w, r.h);
    };
    if (mobile) {
      grad(0, r.y, 0, r.y + r.h, [[0, 0.88], [0.46, 0.55], [0.7, 0.15], [1, 0.55]]);
    } else {
      grad(0, r.y, 0, r.y + r.h, [[0, 0.6], [0.2, 0]]);
      grad(r.x, 0, r.x + r.w, 0, [[0, 0.86], [0.34, 0.5], [0.58, 0]]);
    }
    sctx.restore();
    screenTex.needsUpdate = true;
  }

  // Página "Projetos" com as fichas das casas; o cursor está sobre a Casa Lume.
  function setPortfolio(imgs = []) {
    const W = 2048, H = 1152, ch = 68;
    const c = lctx;
    c.fillStyle = '#07131e';
    c.fillRect(0, 0, W, H);
    chrome(c, W, H, ch, 'mirante.arq.br/projetos');
    c.fillStyle = '#f2f7f7';
    c.font = '900 30px Archivo, sans-serif';
    if ('fontStretch' in c) c.fontStretch = 'expanded';
    c.fillText('MIRANTE', 70, ch + 70);
    c.font = '500 18px "JetBrains Mono", monospace';
    c.fillStyle = 'rgba(242,247,247,0.7)';
    ['PROJETOS', 'ESTÚDIO', 'CONTATO'].forEach((t, i) => c.fillText(t, W - 520 + i * 170, ch + 66));
    c.fillStyle = '#f2f7f7';
    c.font = '900 92px Archivo, sans-serif';
    c.fillText('PROJETOS', 70, ch + 230);
    c.font = '400 22px Archivo, sans-serif';
    c.fillStyle = 'rgba(242,247,247,0.75)';
    c.fillText('Casas de montanha, de praia e de campo. 2019 — 2026', 72, ch + 280);
    const cards = [
      { t: 'CASA LUME', tags: ['Serra da Mantiqueira', '680 m²', '2026'], img: imgs[0], on: true },
      { t: 'CASA BRISA', tags: ['Ubatuba', '420 m²', '2024'], img: imgs[1] },
      { t: 'REFÚGIO PEDRA', tags: ['Campos do Jordão', '510 m²', '2023'], img: imgs[2] },
    ];
    const gx = 70, gy = ch + 330, gw = (W - 140 - 2 * 40) / 3, gh = gw * 0.66;
    cards.forEach((cd, i) => {
      const x = gx + i * (gw + 40);
      c.save();
      c.beginPath();
      c.roundRect(x, gy, gw, gh, 14);
      c.clip();
      c.fillStyle = '#16324a';
      c.fillRect(x, gy, gw, gh);
      if (cd.img) {
        const s = Math.max(gw / cd.img.naturalWidth, gh / cd.img.naturalHeight);
        const iw = cd.img.naturalWidth * s, ih = cd.img.naturalHeight * s;
        c.globalAlpha = cd.on ? 1 : 0.55;
        c.drawImage(cd.img, x + (gw - iw) / 2, gy + (gh - ih) / 2, iw, ih);
        c.globalAlpha = 1;
      }
      c.restore();
      if (cd.on) {
        c.strokeStyle = '#ffb65c';
        c.lineWidth = 6;
        c.beginPath();
        c.roundRect(x - 3, gy - 3, gw + 6, gh + 6, 16);
        c.stroke();
      }
      c.fillStyle = cd.on ? '#f2f7f7' : 'rgba(242,247,247,0.6)';
      c.font = '900 38px Archivo, sans-serif';
      c.fillText(cd.t, x, gy + gh + 62);
      let tx = x;
      c.font = '500 17px "JetBrains Mono", monospace';
      cd.tags.forEach((tg) => {
        const tw = c.measureText(tg.toUpperCase()).width + 30;
        c.strokeStyle = cd.on ? 'rgba(255,182,92,0.9)' : 'rgba(242,247,247,0.35)';
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(tx, gy + gh + 88, tw, 38, 19);
        c.stroke();
        c.fillStyle = cd.on ? '#ffb65c' : 'rgba(242,247,247,0.6)';
        c.fillText(tg.toUpperCase(), tx + 15, gy + gh + 113);
        tx += tw + 12;
      });
    });
    // cursor sobre a Casa Lume
    const px = gx + gw * 0.62, py = gy + gh * 0.55;
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#111';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px, py + 58);
    c.lineTo(px + 15, py + 45);
    c.lineTo(px + 27, py + 70);
    c.lineTo(px + 37, py + 65);
    c.lineTo(px + 25, py + 41);
    c.lineTo(px + 44, py + 41);
    c.closePath();
    c.fill();
    c.stroke();
    listTex.needsUpdate = true;
  }
  setPortfolio();

  // 0 = lista de projetos, 1 = página da Casa Lume aberta
  function setScreenPhase(k) {
    listMat.opacity = 1 - k;
    listScreen.visible = k < 0.999;
  }

  // cadeira: puxada para o lado, depois a pessoa senta e encosta na mesa
  const ease = (t) => t * t * (3 - 2 * t);
  function setChair(p, camX = 0) {
    const kp = ease(Math.min(1, Math.max(0, (p - 0.83) / 0.028)));
    const ks = ease(Math.min(1, Math.max(0, (p - 0.86) / 0.032)));
    const L = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    let pose = L(CHAIR.tucked, CHAIR.pulled, kp);
    pose = L(pose, CHAIR.seated, ks);
    if (ks >= 1) pose[0] += Math.min(0.12, Math.max(0, camX - 29.88));
    chair.position.set(pose[0], 0, pose[1]);
    chair.rotation.y = pose[2];
  }

  function update(time) {
    const f = 1 + Math.sin(time * 8.1) * 0.1 + Math.sin(time * 13.7) * 0.07;
    fireLight.intensity = 12 * f;
  }

  const views = {
    great: { pos: new THREE.Vector3(4.2, 1.6, -1.2), look: new THREE.Vector3(-1.2, 3.4, -15) },
    kitchen: { pos: new THREE.Vector3(8.2, 1.7, -12.6), look: new THREE.Vector3(18, 1.3, -4.6) },
    study: { pos: new THREE.Vector3(26.2, 1.55, -3.2), look: new THREE.Vector3(32, 1.25, -8.8) },
  };

  return { scene, screen, setBackdrops, setScreen, setPortfolio, setScreenPhase, setChair, screenRegion, update, views, enableShadows };
}
