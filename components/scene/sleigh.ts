import * as THREE from "three";

/* ------------------------------------------------------------------ */
/* Sparkle particle system (sleigh trail + reveal burst)               */
/* ------------------------------------------------------------------ */
export class Sparkles {
  readonly points: THREE.Points;
  private pos: Float32Array; private vel: Float32Array; private col: Float32Array;
  private alpha: Float32Array; private size: Float32Array; private age: Float32Array; private life: Float32Array;
  private head = 0;
  private grav: Float32Array;
  constructor(private max: number, pr: number) {
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.alpha = new Float32Array(max); this.size = new Float32Array(max);
    this.age = new Float32Array(max).fill(1); this.life = new Float32Array(max).fill(1); this.grav = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPR: { value: pr }, uScale: { value: 300 } },
      vertexShader: `
        attribute vec3 aColor; attribute float aAlpha; attribute float aSize; uniform float uPR; uniform float uScale;
        varying vec3 vC; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix*vec4(position,1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = aSize*uPR*uScale/(-mv.z);
          vC = aColor; vA = aAlpha;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA;
        void main(){
          vec2 c = gl_PointCoord-0.5; float d = length(c);
          float core = pow(smoothstep(0.5,0.0,d), 2.4);
          float star = max(0.0, 1.0 - abs(c.x)*9.0) * max(0.0, 1.0 - abs(c.y)*1.6) + max(0.0, 1.0 - abs(c.y)*9.0) * max(0.0, 1.0 - abs(c.x)*1.6);
          float a = (core + star*0.45) * vA;
          gl_FragColor = vec4(vC*(0.6+a), a);
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }
  emit(p: THREE.Vector3, v: THREE.Vector3, life: number, size: number, c: THREE.Color, gravity = 0) {
    const i = this.head; this.head = (this.head + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.size[i] = size; this.age[i] = 0; this.life[i] = life; this.alpha[i] = 1; this.grav[i] = gravity;
  }
  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) { this.alpha[i] = 0; continue; }
      this.age[i] += dt;
      const k = 1 - this.age[i] / this.life[i];
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      const damp = 1 - dt * 0.9;
      this.vel[i * 3] *= damp; this.vel[i * 3 + 1] *= damp; this.vel[i * 3 + 2] *= damp;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = Math.max(0, k * k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */
const M = {
  paint: () => new THREE.MeshPhysicalMaterial({ color: 0xc8102e, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15 }),
  gold: () => new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.28, metalness: 0.9 }),
  fur: () => new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.88 }),
  furLight: () => new THREE.MeshStandardMaterial({ color: 0xd9b88f, roughness: 0.9 }),
  white: () => new THREE.MeshStandardMaterial({ color: 0xf6f8ff, roughness: 0.95 }),
  skin: () => new THREE.MeshStandardMaterial({ color: 0xf0bd98, roughness: 0.7 }),
  dark: () => new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.6 }),
  antler: () => new THREE.MeshStandardMaterial({ color: 0xcdb08a, roughness: 0.8 }),
  leather: () => new THREE.MeshStandardMaterial({ color: 0x6b3a22, roughness: 0.8 }),
};

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}

/* ------------------------------------------------------------------ */
/* Reindeer                                                            */
/* ------------------------------------------------------------------ */
function makeDeer(lead = false) {
  const g = new THREE.Group();
  const fur = M.fur(), light = M.furLight();
  const body = mesh(new THREE.CapsuleGeometry(0.36, 0.95, 6, 14), fur, 0, 1.15, 0);
  body.rotation.z = Math.PI / 2; body.scale.set(1, 1, 0.92); g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.34, 12, 10), light, 0.35, 1.05, 0)); // chest patch
  const neck = mesh(new THREE.CapsuleGeometry(0.17, 0.55, 5, 10), fur, 0.72, 1.55, 0);
  neck.rotation.z = -0.62; g.add(neck);
  const head = new THREE.Group(); head.position.set(1.02, 1.96, 0); g.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.25, 14, 12), fur); skull.scale.set(1.25, 1, 0.95); head.add(skull);
  const snout = mesh(new THREE.SphereGeometry(0.15, 12, 10), light, 0.27, -0.07, 0); snout.scale.set(1.3, 0.95, 0.95); head.add(snout);
  const noseMat = lead
    ? new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1010, emissiveIntensity: 3.2, roughness: 0.3 })
    : M.dark();
  head.add(mesh(new THREE.SphereGeometry(lead ? 0.1 : 0.065, 12, 10), noseMat, 0.45, -0.05, 0));
  [0.12, -0.12].forEach((z) => {
    head.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), M.dark(), 0.15, 0.08, z * 1.6));
    const ear = mesh(new THREE.ConeGeometry(0.07, 0.24, 8), fur, -0.08, 0.2, z * 2.1);
    ear.rotation.x = z > 0 ? -0.9 : 0.9; head.add(ear);
    // antlers
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, 0.18, z * 1.2), new THREE.Vector3(-0.18, 0.5, z * 2.0),
      new THREE.Vector3(-0.1, 0.82, z * 2.6), new THREE.Vector3(0.1, 1.0, z * 2.5),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.028, 6), M.antler()));
    [0.45, 0.72].forEach((tt, k) => {
      const p = curve.getPoint(tt);
      const br = new THREE.CatmullRomCurve3([p, p.clone().add(new THREE.Vector3(0.14, 0.14 + k * 0.04, z * 0.4)), p.clone().add(new THREE.Vector3(0.28, 0.3, z * 0.5))]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(br, 8, 0.02, 5), M.antler()));
    });
  });
  head.rotation.z = -0.08;
  g.add(mesh(new THREE.SphereGeometry(0.15, 10, 8), M.white(), -0.72, 1.28, 0)); // tail
  // harness collar
  const collar = mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 18), new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }), 0.62, 1.42, 0);
  collar.rotation.set(0, Math.PI / 2, -0.62); g.add(collar);
  const bell = mesh(new THREE.SphereGeometry(0.06, 10, 8), M.gold(), 0.66, 1.2, 0); g.add(bell);
  // legs: pivots swing for the gallop
  const legs: THREE.Group[] = [];
  [[0.5, 0.17], [0.5, -0.17], [-0.5, 0.17], [-0.5, -0.17]].forEach(([x, z]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.95, z);
    const upper = mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.55, 8), fur, 0, -0.27, 0);
    const lower = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8), fur, 0, -0.74, 0);
    const hoof = mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.12, 8), M.dark(), 0, -1.0, 0);
    pivot.add(upper, lower, hoof); g.add(pivot); legs.push(pivot);
  });
  g.userData.legs = legs;
  g.userData.head = head;
  return g;
}

/* ------------------------------------------------------------------ */
/* Santa                                                               */
/* ------------------------------------------------------------------ */
function makeSanta() {
  const g = new THREE.Group();
  const red = M.paint(); red.clearcoat = 0.2; red.roughness = 0.65;
  const white = M.white();
  const body = mesh(new THREE.SphereGeometry(0.58, 20, 16), red, -0.1, 0.95, 0); body.scale.set(0.95, 1.2, 1.05); g.add(body);
  const belt = mesh(new THREE.TorusGeometry(0.56, 0.07, 10, 28), M.dark(), -0.1, 0.9, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(0.97, 1.05, 1); g.add(belt);
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.2, 0.22), M.gold(), 0.44, 0.9, 0));
  const head = new THREE.Group(); head.position.set(0.0, 1.85, 0); g.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.31, 20, 16), M.skin()));
  head.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe8908a, roughness: 0.6 }), 0.3, -0.02, 0));
  [0.11, -0.11].forEach((z) => {
    head.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), M.dark(), 0.27, 0.07, z));
    const brow = mesh(new THREE.CapsuleGeometry(0.018, 0.12, 4, 6), white, 0.27, 0.15, z); brow.rotation.x = Math.PI / 2; head.add(brow);
    head.add(mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf0a090, roughness: 0.8 }), 0.25, -0.03, z * 1.5));
  });
  const beard = mesh(new THREE.SphereGeometry(0.32, 18, 14), white, 0.1, -0.2, 0); beard.scale.set(0.85, 1.15, 1.05); head.add(beard);
  const mus = mesh(new THREE.CapsuleGeometry(0.06, 0.26, 5, 8), white, 0.3, -0.07, 0); mus.rotation.x = Math.PI / 2; head.add(mus);
  const hat = mesh(new THREE.ConeGeometry(0.34, 0.85, 16), red, -0.12, 0.62, 0); hat.rotation.z = 0.62; head.add(hat);
  const brim = mesh(new THREE.TorusGeometry(0.33, 0.09, 10, 24), white, 0, 0.22, 0); brim.rotation.x = Math.PI / 2; head.add(brim);
  head.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), white, -0.52, 0.86, 0));
  // arms: one holds reins, one waves
  const rein = new THREE.Group(); rein.position.set(0.2, 1.3, 0.5); g.add(rein);
  const armA = mesh(new THREE.CapsuleGeometry(0.14, 0.55, 5, 10), red, 0.22, -0.1, 0); armA.rotation.z = -1.15; rein.add(armA);
  rein.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), white, 0.55, -0.34, 0));
  const wave = new THREE.Group(); wave.position.set(0.1, 1.35, -0.5); g.add(wave);
  const armB = mesh(new THREE.CapsuleGeometry(0.14, 0.55, 5, 10), red, 0.0, 0.3, 0); wave.add(armB);
  wave.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), white, 0, 0.68, 0));
  g.userData.wave = wave; g.userData.head = head;
  return g;
}

/* ------------------------------------------------------------------ */
/* Sleigh + team                                                       */
/* ------------------------------------------------------------------ */
export function createSleigh() {
  const root = new THREE.Group();
  const paint = M.paint(), gold = M.gold();

  const s = new THREE.Shape();
  s.moveTo(-1.5, 0.1);
  s.lineTo(1.4, 0.1);
  s.bezierCurveTo(2.0, 0.1, 2.25, 0.5, 2.05, 1.05);
  s.bezierCurveTo(1.9, 0.78, 1.6, 0.68, 1.3, 0.68);
  s.lineTo(-1.1, 0.68);
  s.bezierCurveTo(-1.3, 0.85, -1.5, 1.15, -1.75, 1.4);
  s.bezierCurveTo(-1.9, 0.95, -1.75, 0.5, -1.5, 0.1);
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: 1.15, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 4, curveSegments: 24 });
  bodyGeo.translate(0, 0, -0.575);
  root.add(new THREE.Mesh(bodyGeo, paint));

  // gold trim strip along the side
  const trim = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.45, 0.4, 0), new THREE.Vector3(1.5, 0.4, 0), new THREE.Vector3(2.1, 0.9, 0)]);
  [0.665, -0.665].forEach((z) => {
    const t = trim.clone(); t.points.forEach((p) => (p.z = z));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(t, 30, 0.04, 6), gold));
  });

  // runners
  [0.5, -0.5].forEach((z) => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.0, -0.2, z), new THREE.Vector3(-1.2, -0.42, z), new THREE.Vector3(1.4, -0.42, z),
      new THREE.Vector3(2.2, -0.3, z), new THREE.Vector3(2.65, 0.25, z), new THREE.Vector3(2.5, 0.75, z),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.055, 8), gold));
    [-0.8, 0.9].forEach((x) => root.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), gold, x, -0.15, z)));
  });

  // Santa + gifts + sack
  const santa = makeSanta(); santa.position.set(0.05, 0.1, 0); root.add(santa);
  const sack = mesh(new THREE.SphereGeometry(0.62, 18, 14), new THREE.MeshStandardMaterial({ color: 0xb08a58, roughness: 0.95 }), -1.0, 0.95, 0);
  sack.scale.set(1, 1.15, 1.1); root.add(sack);
  const tie = mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 14), gold, -1.0, 1.55, 0); tie.rotation.x = Math.PI / 2; root.add(tie);
  const giftSpecs: [number, number, number, number, number, number][] = [
    [-1.35, 0.4, 0.38, 0x2f6fe0, 0.55, 0.5], [-0.85, 0.4, -0.4, 0xf2c14e, 0.5, 0.45], [-1.45, 0.45, -0.3, 0x1f9d6b, 0.45, 0.4],
  ];
  giftSpecs.forEach(([x, y, z, col, sx, sy]) => {
    const b = mesh(new THREE.BoxGeometry(sx, sy, sx), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }), x, y, z);
    b.rotation.y = x * 2;
    root.add(b);
    const rb = mesh(new THREE.BoxGeometry(sx * 1.04, sy * 1.04, sx * 0.16), M.white(), x, y, z); rb.rotation.y = x * 2; root.add(rb);
  });

  // reindeer team
  const team = new THREE.Group(); root.add(team);
  const deer: THREE.Group[] = [];
  const slots: [number, number][] = [[4.6, 0.62], [4.6, -0.62], [7.5, 0.62], [7.5, -0.62], [10.6, 0]];
  slots.forEach(([x, z], i) => {
    const d = makeDeer(i === 4); d.position.set(x, 0, z); d.scale.setScalar(1.05); team.add(d); deer.push(d);
  });
  // harness lines
  const rope = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.4, metalness: 0.6 });
  const line = (a: THREE.Vector3, b: THREE.Vector3) => {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 5), rope);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    root.add(m);
  };
  [0.62, -0.62].forEach((z) => {
    line(new THREE.Vector3(2.0, 0.95, z * 0.9), new THREE.Vector3(4.9, 1.3, z));
    line(new THREE.Vector3(4.9, 1.3, z), new THREE.Vector3(7.8, 1.3, z));
    line(new THREE.Vector3(7.8, 1.3, z), new THREE.Vector3(10.8, 1.25, 0));
  });
  // reins from Santa's hand to the lead deer
  line(new THREE.Vector3(0.9, 1.15, 0.5), new THREE.Vector3(10.8, 1.5, 0.05));

  const noseWorld = new THREE.Vector3(11.7, 1.9, 0);

  const tail = new THREE.Object3D(); tail.position.set(-2.1, 0.2, 0); root.add(tail);
  const nose = new THREE.Object3D(); nose.position.copy(noseWorld); root.add(nose);

  // centre the whole rig so the path position is roughly its middle
  // warm magical glow around the sleigh (feeds the bloom pass)
  const gc = document.createElement("canvas"); gc.width = gc.height = 128;
  const gx = gc.getContext("2d")!; const gr = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,214,120,0.9)"); gr.addColorStop(0.35, "rgba(255,190,90,0.3)"); gr.addColorStop(1, "rgba(255,190,90,0)");
  gx.fillStyle = gr; gx.fillRect(0, 0, 128, 128);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.32 }));
  aura.scale.set(30, 14, 1); aura.position.set(5, 1.2, 0); root.add(aura);

  const rig = new THREE.Group(); rig.add(root); root.position.x = -5.5;

  function update(t: number) {
    deer.forEach((d, i) => {
      const legs = d.userData.legs as THREE.Group[];
      const ph = t * 8.5 + i * 0.7;
      legs[0].rotation.z = Math.sin(ph) * 0.75 - 0.15;
      legs[1].rotation.z = Math.sin(ph + 0.5) * 0.75 - 0.15;
      legs[2].rotation.z = Math.sin(ph + 2.6) * 0.7 + 0.1;
      legs[3].rotation.z = Math.sin(ph + 3.1) * 0.7 + 0.1;
      d.position.y = Math.sin(ph * 2 + 0.5) * 0.07 + Math.sin(t * 1.7 + i) * 0.06;
      d.rotation.z = Math.sin(ph) * 0.045;
      (d.userData.head as THREE.Group).rotation.z = -0.08 + Math.sin(ph + 1) * 0.06;
    });
    (santa.userData.wave as THREE.Group).rotation.z = -0.35 + Math.sin(t * 5) * 0.42;
    (santa.userData.head as THREE.Group).rotation.z = Math.sin(t * 1.5) * 0.05;
    sack.scale.y = 1.15 + Math.sin(t * 8.5) * 0.015;
  }
  return { rig, update, tail, nose };
}
