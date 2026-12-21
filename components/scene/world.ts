import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* ------------------------------------------------------------------ */
/* Deterministic randomness + value noise                              */
/* ------------------------------------------------------------------ */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; }
  return s;
}
const sstep = THREE.MathUtils.smoothstep;

/** Terrain height shared by the ground mesh and everything placed on it. */
export function heightAt(x: number, z: number) {
  const rolling = (fbm(x * 0.017 + 10, z * 0.017 + 4) - 0.42) * 20;
  const rise = sstep(-z, 5, 150) * (10 + 16 * fbm(x * 0.03, z * 0.03 + 7));
  const valley = -Math.exp(-(x * x) / 700) * 5 * sstep(-z, -20, 40);
  const nearFlat = sstep(z, 10, 40); // keep foreground low and calm
  return (rolling + rise + valley) * (1 - nearFlat * 0.85) - nearFlat * 1.5;
}

/* ------------------------------------------------------------------ */
/* Textures                                                            */
/* ------------------------------------------------------------------ */
export function glowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.25, inner.replace(/[\d.]+\)$/, "0.55)"));
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* Sky, stars, moon, aurora                                            */
/* ------------------------------------------------------------------ */
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x02061a) },
      mid: { value: new THREE.Color(0x0b2260) },
      low: { value: new THREE.Color(0x2f67d6) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
      void main(){
        float h = clamp(vP.y, -0.1, 1.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.32, h));
        c = mix(c, top, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), mat);
  m.renderOrder = -10;
  return m;
}

export function makeStars(pr: number, count: number) {
  const r = rng(11);
  const pos = new Float32Array(count * 3), size = new Float32Array(count), phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = r(), v = r() * 0.92 + 0.04;
    const th = u * Math.PI * 2, y = v; // upper hemisphere only
    const rad = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * rad * 420, y * 420, Math.sin(th) * rad * 420 - 60], i * 3);
    size[i] = 1.2 + Math.pow(r(), 5) * 4.5;
    phase[i] = r() * 6.28;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uPR: { value: pr } },
    vertexShader: `
      attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uPR; varying float vA;
      void main(){
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
        float tw = 0.5 + 0.5*sin(uTime*(1.2+aPhase*0.15) + aPhase*5.0);
        gl_PointSize = aSize*uPR*(0.75+0.35*tw);
        vA = 0.35 + 0.65*tw;
      }`,
    fragmentShader: `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord-0.5);
        float a = pow(smoothstep(0.5,0.0,d), 2.2);
        gl_FragColor = vec4(vec3(0.8,0.9,1.0)*(0.7+a), a*vA);
      }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = -9;
  return p;
}

export function makeMoon() {
  const grp = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(11, 64),
    new THREE.ShaderMaterial({
      fog: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `
        varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 p = vUv-0.5; float d = length(p)*2.0;
          float craters = n(p*9.0)*0.55 + n(p*22.0)*0.25;
          vec3 c = mix(vec3(1.0,0.97,0.86), vec3(0.78,0.84,0.95), craters*0.9);
          c *= 1.0 - 0.18*smoothstep(0.55,1.0,d);
          gl_FragColor = vec4(c*1.25, smoothstep(1.0,0.97,d));
        }`,
      transparent: true,
    })
  );
  grp.add(disc);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture("rgba(190,215,255,0.9)"), color: 0xffffff, blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false, fog: false, opacity: 0.28,
  }));
  glow.scale.set(120, 120, 1);
  grp.add(glow);
  return grp;
}

export function makeAurora() {
  const grp = new THREE.Group();
  const defs = [
    { a: 0x2bffb0, b: 0x3a7bff, y: 78, z: -250, rot: 0.06, w: 520, off: 0 },
    { a: 0x66ffd2, b: 0x9a6bff, y: 92, z: -280, rot: -0.05, w: 560, off: 2.4 },
    { a: 0x1fd6ff, b: 0x5b8bff, y: 64, z: -230, rot: 0.1, w: 480, off: 4.8 },
  ];
  const mats: THREE.ShaderMaterial[] = [];
  defs.forEach((d) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(d.a) }, uB: { value: new THREE.Color(d.b) }, uOff: { value: d.off } },
      vertexShader: `
        varying vec2 vUv; uniform float uTime; uniform float uOff;
        void main(){
          vUv = uv; vec3 p = position;
          p.y += sin(p.x*0.03 + uTime*0.35 + uOff)*8.0 + sin(p.x*0.085 - uTime*0.6)*2.5;
          p.z += sin(p.x*0.018 + uOff)*30.0;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uOff;
        void main(){
          float rays = 0.5 + 0.5*sin(vUv.x*70.0 + sin(vUv.x*13.0 + uTime*0.4 + uOff)*3.0 + uTime*0.5);
          float rays2 = 0.5 + 0.5*sin(vUv.x*31.0 - uTime*0.3 + uOff);
          float v = pow(1.0 - vUv.y, 1.7);
          float edge = smoothstep(0.0, 0.05, vUv.y);
          float lateral = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float a = v*edge*lateral*(0.2 + 0.55*rays*rays2);
          vec3 col = mix(uA, uB, pow(vUv.y, 0.8));
          gl_FragColor = vec4(col*a*1.6, a*0.8);
        }`,
    });
    mats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, 75, 120, 1), mat);
    m.position.set(0, d.y, d.z);
    m.rotation.set(-0.1, d.rot, 0);
    m.renderOrder = -8;
    grp.add(m);
  });
  return { group: grp, materials: mats };
}

/* ------------------------------------------------------------------ */
/* Mountains (layered silhouettes) and snowy terrain                   */
/* ------------------------------------------------------------------ */
export function makeRidge(o: { z: number; width: number; y: number; height: number; seed: number; top: number; bottom: number; freq?: number }) {
  const N = 160, w = o.width;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const top = new THREE.Color(o.top), bot = new THREE.Color(o.bottom);
  const f = o.freq ?? 0.012;
  for (let i = 0; i <= N; i++) {
    const x = (i / N - 0.5) * w;
    const n = fbm(x * f + o.seed, o.seed * 0.7, 5);
    const peaks = Math.pow(Math.max(0, n * 1.7 - 0.25), 1.5);
    const y = o.y + peaks * o.height;
    pos.push(x, y, 0, x, o.y - 40, 0);
    col.push(top.r, top.g, top.b, bot.r, bot.g, bot.b);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.position.z = o.z;
  return m;
}

export function makeTerrain() {
  const geo = new THREE.PlaneGeometry(340, 250, 170, 125);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -55);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const snow = new THREE.Color(0xe6f0ff), shade = new THREE.Color(0x7d9fe0), deep = new THREE.Color(0x5577c4);
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const y = heightAt(x, z);
    p.setY(i, y);
    const grain = fbm(x * 0.09, z * 0.09, 3);
    tmp.copy(snow).lerp(shade, THREE.MathUtils.clamp(0.25 + (0.5 - grain) * 0.9, 0, 1) * 0.55);
    tmp.lerp(deep, sstep(-z, 60, 200) * 0.45);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  return new THREE.Mesh(geo, mat);
}

/* ------------------------------------------------------------------ */
/* Forest                                                              */
/* ------------------------------------------------------------------ */
function treeGeometry() {
  const green = new THREE.Color(0x0e4a3a), greenLo = new THREE.Color(0x082e2a), snow = new THREE.Color(0xdbe9ff);
  const parts: THREE.BufferGeometry[] = [];
  const tiers = [
    { r: 1.7, h: 2.8, y: 1.9 },
    { r: 1.3, h: 2.5, y: 3.3 },
    { r: 0.9, h: 2.2, y: 4.6 },
  ];
  tiers.forEach((t) => {
    const g = new THREE.ConeGeometry(t.r, t.h, 10, 3, false);
    const pos = g.attributes.position;
    const c = new Float32Array(pos.count * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const k = (pos.getY(i) + t.h / 2) / t.h; // 0 base .. 1 tip
      const ang = Math.atan2(pos.getZ(i), pos.getX(i));
      const drift = 0.5 + 0.5 * Math.sin(ang * 3 + t.y);
      tmp.copy(greenLo).lerp(green, k);
      tmp.lerp(snow, THREE.MathUtils.clamp(sstep(k, 0.25, 0.75) * (0.55 + 0.45 * drift) + (k < 0.08 ? 0.15 : 0), 0, 1));
      c.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.translate(0, t.y, 0);
    parts.push(g);
  });
  const trunk = new THREE.CylinderGeometry(0.22, 0.3, 1.2, 6);
  trunk.translate(0, 0.5, 0);
  const tc = new Float32Array(trunk.attributes.position.count * 3);
  for (let i = 0; i < tc.length; i += 3) { tc[i] = 0.16; tc[i + 1] = 0.1; tc[i + 2] = 0.08; }
  trunk.setAttribute("color", new THREE.BufferAttribute(tc, 3));
  parts.push(trunk);
  return mergeGeometries(parts)!;
}

export type TreeSpot = { x: number; y: number; z: number; s: number };

export function makeForest(count: number) {
  const r = rng(7);
  const geo = treeGeometry();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const spots: TreeSpot[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const tint = new THREE.Color();
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 40) {
    const x = (r() - 0.5) * 300;
    const z = 8 - r() * 175;
    if (z > -30 && Math.abs(x) < 32) continue; // open snowy meadow in the foreground
    const patch = fbm(x * 0.045 + 3, z * 0.045 + 9);
    if (patch < 0.5 && r() < 0.92) continue;
    const y = heightAt(x, z) - 0.2;
    const sc = (0.7 + r() * 0.8) * (1 + Math.max(0, -z) / 140);
    e.set((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06);
    q.setFromEuler(e);
    v.set(x, y, z);
    s.set(sc, sc * (0.9 + r() * 0.3), sc);
    m.compose(v, q, s);
    mesh.setMatrixAt(n, m);
    tint.setHSL(0.45 + (r() - 0.5) * 0.06, 0.2, 0.75 + r() * 0.25);
    mesh.setColorAt(n, tint);
    spots.push({ x, y, z, s: sc });
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return { mesh, spots };
}

/* ------------------------------------------------------------------ */
/* Twinkling light points (tree lights + garland)                      */
/* ------------------------------------------------------------------ */
const LIGHT_PALETTE = [0xffc766, 0x7fc4ff, 0xff7aa8, 0xfff2cf, 0x9cffd2].map((h) => new THREE.Color(h));

export function makeLightMaterial(pr: number, scale = 300) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: pr }, uScale: { value: scale }, uBoost: { value: 1 } },
    vertexShader: `
      attribute vec3 aColor; attribute float aPhase; attribute float aSize;
      uniform float uTime; uniform float uPR; uniform float uScale; uniform float uBoost;
      varying vec3 vC;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.0);
        gl_Position = projectionMatrix*mv;
        float tw = 0.5 + 0.5*sin(uTime*(1.6+aPhase*0.25) + aPhase*6.28);
        gl_PointSize = aSize*uPR*uScale/(-mv.z)*(0.85+0.3*tw);
        vC = aColor*(0.55+0.9*tw)*uBoost;
      }`,
    fragmentShader: `
      varying vec3 vC;
      void main(){
        float d = length(gl_PointCoord-0.5);
        float a = pow(smoothstep(0.5,0.0,d), 2.0);
        gl_FragColor = vec4(vC*(0.5+a*1.5), a);
      }`,
  });
}

export function makeLightPoints(positions: THREE.Vector3[], sizeBase: number, mat: THREE.ShaderMaterial, seed = 3) {
  const r = rng(seed);
  const n = positions.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n);
  positions.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    const c = LIGHT_PALETTE[Math.floor(r() * LIGHT_PALETTE.length)];
    col.set([c.r, c.g, c.b], i * 3);
    ph[i] = r(); sz[i] = sizeBase * (0.8 + r() * 0.5);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
  g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/** Fairy lights spiralling round the nearest trees. */
export function treeLightPositions(spots: TreeSpot[], maxTrees: number) {
  const r = rng(21);
  const near = spots.filter((t) => t.z > -75).sort((a, b) => b.s - a.s).slice(0, maxTrees);
  const out: THREE.Vector3[] = [];
  near.forEach((t) => {
    const k = 16;
    for (let i = 0; i < k; i++) {
      const f = i / k;
      const ang = f * Math.PI * 5 + r() * 0.5;
      const rad = (1.65 - f * 1.25) * t.s * 0.92;
      out.push(new THREE.Vector3(t.x + Math.cos(ang) * rad, t.y + (1.5 + f * 4.0) * t.s, t.z + Math.sin(ang) * rad));
    }
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Cosy cabin with glowing windows                                     */
/* ------------------------------------------------------------------ */
export function makeCabin(x: number, z: number) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe9f1ff, roughness: 0.85 });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffb85c });
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), wood);
  body.position.y = 1.5; g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 2.2, 4), roofMat);
  roof.position.y = 4.05; roof.rotation.y = Math.PI / 4; roof.scale.set(1.18, 1, 0.98); g.add(roof);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), new THREE.MeshStandardMaterial({ color: 0x3a2a30, roughness: 0.9 }));
  chim.position.set(1.4, 4.6, 0.6); g.add(chim);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.85), roofMat);
  cap.position.set(1.4, 5.45, 0.6); g.add(cap);
  [[-1.2, 0], [1.2, 0]].forEach(([wx]) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.1), warm);
    w.position.set(wx, 1.7, 2.02); g.add(w);
  });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), new THREE.MeshBasicMaterial({ color: 0xff9d3c }));
  door.position.set(0, 0.85, 2.02); g.add(door);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture("rgba(255,170,70,0.9)"), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55,
  }));
  glow.scale.set(14, 9, 1); glow.position.set(0, 1.8, 3); g.add(glow);
  g.position.set(x, heightAt(x, z) - 0.1, z);
  g.rotation.y = 0.35;
  g.scale.setScalar(1.25);
  return g;
}
