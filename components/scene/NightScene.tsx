"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  heightAt, makeSky, makeStars, makeMoon, makeAurora, makeRidge, makeTerrain, makeForest, makeCabin,
  makeLightMaterial, makeLightPoints, treeLightPositions, rng,
} from "./world";
import { createSleigh, Sparkles } from "./sleigh";

export type ScenePhase = "form" | "loading" | "opening" | "revealed";
type Api = { setPhase: (p: ScenePhase) => void };

export default function NightScene({ phase, onFail }: { phase: ScenePhase; onFail?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const failRef = useRef(onFail);
  failRef.current = onFail;

  useEffect(() => {
    const el = host.current!;
    const small = window.matchMedia("(max-width: 700px)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pr = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    } catch {
      failRef.current?.();
      return;
    }
    renderer.setPixelRatio(pr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1a3a86, 0.0062);
    const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 1200);
    scene.add(camera);

    /* ---- world ---- */
    const sky = makeSky(); scene.add(sky);
    const stars = makeStars(pr, small ? 900 : 1700); scene.add(stars);
    const moon = makeMoon(); moon.position.set(105, 150, -360); scene.add(moon);
    const aurora = makeAurora(); scene.add(aurora.group);
    scene.add(makeRidge({ z: -300, width: 900, y: 6, height: 120, seed: 2.3, top: 0x5a7fd6, bottom: 0x2a4a9a, freq: 0.008 }));
    scene.add(makeRidge({ z: -245, width: 800, y: 0, height: 80, seed: 6.1, top: 0x3f63bd, bottom: 0x213f88, freq: 0.011 }));
    scene.add(makeRidge({ z: -200, width: 700, y: -4, height: 52, seed: 9.7, top: 0x2d4fa6, bottom: 0x17306f, freq: 0.014 }));
    const terrain = makeTerrain(); scene.add(terrain);
    const forest = makeForest(small ? 190 : 330); scene.add(forest.mesh);
    const cabin = makeCabin(-24, -34); scene.add(cabin);

    // lighting: cold moonlight + soft sky fill
    scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x1c2c66, 1.7));
    const key = new THREE.DirectionalLight(0xbcd4ff, 2.6);
    key.position.set(60, 90, -120); scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fa6ff, 0.8);
    rim.position.set(-50, 30, 60); scene.add(rim);
    const front = new THREE.DirectionalLight(0xd8e6ff, 1.5);
    front.position.set(10, 40, 90); scene.add(front);

    // tree fairy lights
    const lightMat = makeLightMaterial(pr, 300);
    const treeLights = makeLightPoints(treeLightPositions(forest.spots, small ? 14 : 26), 1.7, lightMat, 5);
    scene.add(treeLights);

    // hanging garland, rebuilt on resize so it always spans the screen
    const garlandMat = makeLightMaterial(pr, 300);
    const garland = new THREE.Group(); camera.add(garland);
    let garlandPts: THREE.Points | null = null;
    let garlandWire: THREE.Mesh | null = null;
    function buildGarland() {
      if (garlandPts) { garlandPts.geometry.dispose(); garland.remove(garlandPts); }
      if (garlandWire) { garlandWire.geometry.dispose(); garland.remove(garlandWire); }
      const d = 14;
      const h = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const w = h * camera.aspect;
      const swags = Math.max(2, Math.min(6, Math.round(w / 6.5)));
      const per = small ? 8 : 12;
      const pts: THREE.Vector3[] = [], wire: THREE.Vector3[] = [];
      const top = h / 2 - 0.2;
      for (let s = 0; s < swags; s++) {
        const x0 = -w / 2 + (w * s) / swags, x1 = -w / 2 + (w * (s + 1)) / swags;
        for (let i = 0; i <= per * 3; i++) {
          const f = i / (per * 3);
          const x = x0 + (x1 - x0) * f;
          const y = top - Math.sin(f * Math.PI) * (h * 0.045) - 0.05;
          wire.push(new THREE.Vector3(x, y, -d));
          if (i % 3 === 1) pts.push(new THREE.Vector3(x, y - 0.12, -d));
        }
      }
      const wireCurve = new THREE.CatmullRomCurve3(wire);
      garlandWire = new THREE.Mesh(
        new THREE.TubeGeometry(wireCurve, wire.length, 0.012, 4),
        new THREE.MeshBasicMaterial({ color: 0x0a2a2e, fog: false })
      );
      garland.add(garlandWire);
      garlandPts = makeLightPoints(pts, 1.1, garlandMat, 13);
      garland.add(garlandPts);
    }

    /* ---- snow ---- */
    const flakeCount = small ? 1100 : 2600;
    const fr = rng(99);
    const fpos = new Float32Array(flakeCount * 3), fsz = new Float32Array(flakeCount), fph = new Float32Array(flakeCount);
    for (let i = 0; i < flakeCount; i++) {
      fpos.set([(fr() - 0.5) * 90, fr() * 46, 38 - fr() * 95], i * 3);
      fsz[i] = 0.5 + Math.pow(fr(), 2.2) * 1.7;
      fph[i] = fr() * 6.28;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
    fg.setAttribute("aSize", new THREE.BufferAttribute(fsz, 1));
    fg.setAttribute("aPhase", new THREE.BufferAttribute(fph, 1));
    const snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uPR: { value: pr }, uCamY: { value: 0 } },
      vertexShader: `
        attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uPR; uniform float uCamY; varying float vA;
        void main(){
          vec3 p = position;
          float fall = 1.6 + aSize*1.7;
          p.y = mod(p.y - uTime*fall, 46.0) + uCamY - 6.0;
          p.x += sin(uTime*0.6 + aPhase*6.28)*1.4 + uTime*0.35;
          p.x = mod(p.x + 45.0, 90.0) - 45.0;
          p.z += cos(uTime*0.5 + aPhase*5.0)*0.8;
          vec4 mv = modelViewMatrix*vec4(p,1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = clamp(aSize*uPR*130.0/(-mv.z), 1.0, 26.0*uPR);
          vA = clamp(0.35 + aSize*0.4, 0.0, 0.9) * smoothstep(1.5, 8.0, -mv.z);
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          float d = length(gl_PointCoord-0.5);
          float a = smoothstep(0.5, 0.18, d);
          gl_FragColor = vec4(vec3(0.88,0.94,1.0), a*vA);
        }`,
    });
    const snow = new THREE.Points(fg, snowMat);
    snow.frustumCulled = false; snow.renderOrder = 5;
    scene.add(snow);

    /* ---- sleigh ---- */
    const sleigh = createSleigh();
    sleigh.rig.scale.setScalar(small ? 1.5 : 2.1);
    scene.add(sleigh.rig);
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-180, 80, -130), new THREE.Vector3(-85, 72, -92), new THREE.Vector3(-6, 76, -74),
      new THREE.Vector3(66, 83, -88), new THREE.Vector3(180, 100, -135),
    ], false, "catmullrom", 0.5);
    const sparkles = new Sparkles(2600, pr); scene.add(sparkles.points);

    /* ---- post ---- */
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.75, 0.78);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    /* ---- sizing ---- */
    function resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      camera.aspect = w / h;
      // portrait phones need a wider lens to keep the sleigh in frame
      camera.fov = w / h < 0.8 ? 66 : 52;
      camera.updateProjectionMatrix();
      buildGarland();
      if (reduced) draw(8);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    /* ---- interaction ---- */
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const baseY = heightAt(0, 40) + 6.5;
    const camTarget = new THREE.Vector3(0, baseY + 24, -40);

    /* ---- celebration ---- */
    let pulse = 0; // bloom / garland boost, decays to 0
    const gold = new THREE.Color(0xffd76a), ice = new THREE.Color(0xa8d8ff), pink = new THREE.Color(0xff9ec4), white = new THREE.Color(0xffffff);
    const palette = [gold, gold, ice, white, pink];
    const tmpV = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpD = new THREE.Vector3();
    function burst(count: number, speed: number) {
      const fwd = camera.getWorldDirection(tmpD);
      const origin = camera.position.clone().addScaledVector(fwd, 30);
      origin.y -= 1;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
        const sp = speed * (0.35 + Math.random() * 0.9);
        tmpV.set(Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a) * 0.9 + 0.35, Math.sin(b) * Math.sin(a) * 0.5).multiplyScalar(sp);
        sparkles.emit(origin, tmpV, 1.6 + Math.random() * 1.8, 0.7 + Math.random() * 1.4, palette[i % palette.length], 3);
      }
    }
    let lastPhase: ScenePhase = "form";
    api.current = {
      setPhase(p) {
        if (p === lastPhase) return;
        lastPhase = p;
        if (p === "opening") { pulse = Math.max(pulse, 0.6); burst(120, 14); }
        if (p === "revealed") { pulse = 0.8; burst(420, 26); setTimeout(() => burst(160, 16), 280); }
      },
    };

    /* ---- loop ---- */
    const clock = new THREE.Clock();
    let t = 0, raf = 0, intro = reduced ? 1 : 0, running = true;
    const CYCLE = 34; // seconds per sleigh pass (including an off-screen gap)
    const FLY = 24;

    function draw(dtRaw: number) {
      const dt = Math.min(dtRaw, 0.05);
      t += dt;
      intro = Math.min(1, intro + dt / 3.2);
      const ease = 1 - Math.pow(1 - intro, 3);

      // camera: slow dolly-in + pointer parallax + gentle breathing
      pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 2.5);
      pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 2.5);
      camera.position.set(
        pointer.sx * 3.2 + Math.sin(t * 0.13) * 1.2,
        baseY - pointer.sy * 1.2 + Math.sin(t * 0.21) * 0.35 + (1 - ease) * 5,
        40 + (1 - ease) * 14
      );
      camera.lookAt(camTarget.x + pointer.sx * 2, camTarget.y + (1 - ease) * -5 - pointer.sy * 1.5, camTarget.z);

      // sleigh flight
      const phaseT = ((t + 3) % CYCLE) / FLY;
      if (phaseT <= 1) {
        const u = phaseT;
        path.getPoint(u, tmpP);
        path.getTangent(u, tmpV);
        sleigh.rig.visible = true;
        sleigh.rig.position.copy(tmpP);
        sleigh.rig.position.y += Math.sin(t * 1.3) * 0.5;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), tmpV.clone().normalize());
        const bank = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(t * 0.9) * 0.05 - tmpV.y * 0.2);
        sleigh.rig.quaternion.copy(q).multiply(bank);
        sleigh.update(t);
        // sparkle trail
        sleigh.rig.updateMatrixWorld(true);
        const rate = 170 * dt;
        for (let i = 0; i < rate + Math.random(); i++) {
          sleigh.tail.getWorldPosition(tmpP);
          tmpP.x += (Math.random() - 0.5) * 1.2; tmpP.y += (Math.random() - 0.5) * 1.4; tmpP.z += (Math.random() - 0.5) * 1.4;
          tmpV.set((Math.random() - 0.5) * 2, -Math.random() * 2.2, (Math.random() - 0.5) * 2);
          sparkles.emit(tmpP, tmpV, 1.3 + Math.random() * 1.3, 0.35 + Math.random() * 0.7, palette[(Math.random() * palette.length) | 0], 0.2);
        }
        sleigh.nose.getWorldPosition(tmpP);
        if (Math.random() < 0.5) {
          tmpV.set((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5));
          sparkles.emit(tmpP, tmpV, 0.5, 1.4, new THREE.Color(0xff3a3a), 0);
        }
      } else {
        sleigh.rig.visible = false;
      }

      // ambient animation
      (stars.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      aurora.materials.forEach((m) => (m.uniforms.uTime.value = t));
      snowMat.uniforms.uTime.value = t;
      snowMat.uniforms.uCamY.value = camera.position.y;
      lightMat.uniforms.uTime.value = t;
      garlandMat.uniforms.uTime.value = t;
      pulse = Math.max(0, pulse - dt * 0.55);
      lightMat.uniforms.uBoost.value = 1 + pulse * 0.6;
      garlandMat.uniforms.uBoost.value = 1 + pulse * 0.8;
      bloom.strength = 0.7 + pulse * 0.3;
      sparkles.update(dt);
      composer.render();
    }

    function loop() {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      draw(clock.getDelta());
    }
    resize();
    // first frame, then fade the canvas in
    draw(0.016);
    requestAnimationFrame(() => el.classList.add("ready"));
    if (!reduced) loop();

    const onLost = (e: Event) => { e.preventDefault(); running = false; failRef.current?.(); };
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      });
      composer.dispose();
      target.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => { api.current?.setPhase(phase); }, [phase]);

  return <div ref={host} className="scene3d" aria-hidden />;
}
