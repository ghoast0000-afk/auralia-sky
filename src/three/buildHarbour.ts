import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { HASH_GLSL, SHORE, QUAY, SKY_GLSL, lampMaterial, makeStoneMaterial, shared } from "./materials";

export const WATER_Y = -1.6;
/** Objects on this layer are left out of the water's reflection. */
export const NO_REFLECTION = 1;

export interface Harbour {
  group: THREE.Group;
  update: (t: number) => void;
  setMirror: (on: boolean) => void;
  resize: (w: number, h: number) => void;
  dispose: () => void;
}

/** Real planar reflection, broken up by moving ripples. */
function makeWater() {
  const depth = SHORE - QUAY;
  const water = new Reflector(new THREE.PlaneGeometry(5200, depth), {
    textureWidth: 768,
    textureHeight: 432,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      name: "Harbour",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uMirror: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWP;
        void main() {
          vUv = textureMatrix * vec4(position, 1.0);
          vWP = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uMirror, uTime; uniform vec3 uKey, uKeyColor;
        varying vec4 vUv; varying vec3 vWP;
        ${SKY_GLSL}${HASH_GLSL}
        vec3 noised(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
          float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), d = hash2(i + vec2(1, 1));
          return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
            du * vec2(b - a + (a - b - c + d) * u.y, c - a + (a - b - c + d) * u.x));
        }
        void main() {
          vec3 toP = vWP - cameraPosition;
          float dist = length(toP);
          vec3 V = toP / dist;
          vec2 p = vWP.xz;
          vec2 s = vec2(0.0);
          float near = 1.0 / (1.0 + dist * 0.010);
          s += noised(p * 0.05 + vec2(uTime * 0.05, uTime * 0.09)).yz * 0.30;
          s += noised(p * 0.21 + vec2(-uTime * 0.16, uTime * 0.21)).yz * 0.42;
          s += noised(p * 0.74 + vec2(uTime * 0.42, -uTime * 0.31)).yz * 0.34 * near;
          s += noised(p * 2.3 + vec2(-uTime * 0.7, uTime * 0.9)).yz * 0.20 * near * near;
          s *= 0.62 + 0.38 * noised(p * 0.011 + uTime * 0.006).x;
          vec3 N = normalize(vec3(-s.x * 0.11, 1.0, -s.y * 0.11));

          vec2 uv = vUv.xy / vUv.w;
          vec2 k = vec2(0.010, 0.040) * (0.35 + 0.65 * near);
          // reflections on water smear toward the viewer
          vec3 m = vec3(0.0);
          for (int i = -2; i <= 2; i++)
            m += min(texture2D(tDiffuse, uv + s * k + vec2(0.0, float(i) * 0.0032 * (1.0 + length(s)))).rgb, vec3(6.0));
          m *= 0.2;
          vec3 R = reflect(V, N);
          vec3 open = skySample(normalize(vec3(R.x, abs(R.y) + 0.02, R.z)), 3.0);
          vec3 refl = mix(open, m, uMirror);

          float facing = clamp(dot(-V, N), 0.0, 1.0);
          float fres = 0.03 + 0.97 * pow(1.0 - facing, 4.2);
          vec3 deep = mix(vec3(0.006, 0.014, 0.022), vec3(0.020, 0.075, 0.090), uDay);
          vec3 c = mix(deep, refl, clamp(fres, 0.0, 0.93));
          c += uKeyColor * pow(max(dot(R, uKey), 0.0), 420.0) * 2.6;

          float hz = 1.0 - exp(-pow(dist * 0.00105, 1.6));
          c = mix(c, skyHaze(V), hz);
          gl_FragColor = vec4(c, 1.0);
        }`,
    },
  });
  const mat = water.material as THREE.ShaderMaterial;
  Object.assign(mat.uniforms, shared);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, QUAY + depth / 2);

  const render = water.onBeforeRender;
  let on = true;
  water.onBeforeRender = function (this: THREE.Object3D, ...args) {
    if (on) render.apply(this, args);
  };
  return {
    water,
    setMirror(v: boolean) {
      on = v;
      mat.uniforms.uMirror.value = v ? 1 : 0;
    },
  };
}

function hullGeometry(len: number, beam: number, height: number) {
  const s = new THREE.Shape();
  s.moveTo(-len / 2, -beam / 2);
  s.lineTo(len * 0.12, -beam / 2);
  s.quadraticCurveTo(len * 0.38, -beam * 0.42, len / 2, 0);
  s.quadraticCurveTo(len * 0.38, beam * 0.42, len * 0.12, beam / 2);
  s.lineTo(-len / 2, beam / 2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, steps: 3, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  // draw the hull in toward the keel
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.lerp(0.55, 1, Math.sqrt(THREE.MathUtils.clamp(p.getY(i) / height, 0, 1)));
    p.setZ(i, p.getZ(i) * k);
    p.setX(i, p.getX(i) * THREE.MathUtils.lerp(0.9, 1, p.getY(i) / height));
  }
  g.computeVertexNormals();
  return g;
}

export function buildHarbour(): Harbour {
  const group = new THREE.Group();
  const { water, setMirror } = makeWater();
  group.add(water);

  // quay wall with a granite coping
  const wall = new THREE.Mesh(new THREE.BoxGeometry(5200, 5, 1.2), makeStoneMaterial("#6d675f", "quay", [2.4, 0.8]));
  wall.position.set(0, -2.5, QUAY - 0.6);
  const coping = new THREE.Mesh(new THREE.BoxGeometry(900, 0.22, 0.9), makeStoneMaterial("#9a9184", "coping", [2.4, 0.9]));
  coping.position.set(0, 0.11, QUAY - 0.45);
  coping.receiveShadow = true;
  const farWall = wall.clone();
  farWall.position.z = SHORE + 0.6;
  group.add(wall, coping, farWall);

  // railing
  const steel = new THREE.MeshStandardMaterial({ color: "#2a2d31", metalness: 0.75, roughness: 0.38 });
  const posts: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  for (let x = -240; x <= 240; x += 2) posts.push(m.clone().makeScale(0.06, 1.05, 0.06).setPosition(x, 0.74, QUAY - 0.45));
  for (const y of [0.5, 0.78, 1.26])
    posts.push(m.clone().makeScale(480, y > 1 ? 0.07 : 0.025, y > 1 ? 0.09 : 0.025).setPosition(0, y, QUAY - 0.45));
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, posts.length);
  posts.forEach((q, i) => rail.setMatrixAt(i, q));
  rail.frustumCulled = false;
  group.add(rail);

  // benches facing the water
  const timber = new THREE.MeshStandardMaterial({ color: "#7a5636", roughness: 0.7 });
  const planks: THREE.Matrix4[] = [];
  for (let x = -112; x <= 112; x += 14) {
    if (x === 0) continue;
    planks.push(m.clone().makeScale(2.4, 0.09, 0.55).setPosition(x, 0.47, QUAY - 5.6));
    planks.push(m.clone().makeScale(2.4, 0.42, 0.07).setPosition(x, 0.78, QUAY - 5.9));
    for (const s of [-1, 1]) planks.push(m.clone().makeScale(0.12, 0.45, 0.5).setPosition(x + s * 0.95, 0.22, QUAY - 5.6));
  }
  const benches = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), timber, planks.length);
  planks.forEach((q, i) => benches.setMatrixAt(i, q));
  benches.castShadow = true;
  benches.frustumCulled = false;
  group.add(benches);

  // pontoon
  const deck = new THREE.MeshStandardMaterial({ color: "#6b5a49", roughness: 0.85 });
  for (const x of [-118, 142]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 44), deck);
    p.position.set(x, WATER_Y + 0.55, QUAY + 22);
    group.add(p);
  }

  // moored yachts
  const white = new THREE.MeshPhysicalMaterial({ color: "#e9e7e1", roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12 });
  const navy = new THREE.MeshPhysicalMaterial({ color: "#121b2b", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const teak = new THREE.MeshStandardMaterial({ color: "#96683f", roughness: 0.7 });
  const alloy = new THREE.MeshStandardMaterial({ color: "#c7ccd1", metalness: 0.85, roughness: 0.3 });
  const canvas = new THREE.MeshStandardMaterial({ color: "#2b3a52", roughness: 0.9 });
  const cabinLight = lampMaterial(2.2, 1.35, 0.68, 0.1);
  const hull = hullGeometry(13, 3.9, 1.7);
  const floating: { o: THREE.Object3D; phase: number; y: number; roll: number }[] = [];
  const yacht = (x: number, z: number, turn: number, dark: boolean, size: number, seed: number) => {
    const b = new THREE.Group();
    const h = new THREE.Mesh(hull, dark ? navy : white);
    const top = new THREE.Mesh(hullGeometry(12.5, 3.6, 0.08), teak);
    top.position.y = 1.7;
    const cabin = new THREE.Mesh(hullGeometry(6, 2.3, 0.75), white);
    cabin.position.set(0.4, 1.74, 0);
    const glass = new THREE.Mesh(hullGeometry(5.2, 2.36, 0.26), cabinLight);
    glass.position.set(0.3, 1.98, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 17, 8), alloy);
    mast.position.set(1.3, 10.2, 0);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.6, 8), canvas);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(-1.6, 3.6, 0);
    b.add(h, top, cabin, glass, mast, boom);
    for (const s of [-0.24, 0.24]) {
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 2.4), alloy);
      spreader.position.set(1.3, 9 + s * 14, 0);
      b.add(spreader);
    }
    b.scale.setScalar(size);
    b.position.set(x, WATER_Y - 0.45, z);
    b.rotation.y = turn;
    b.traverse((o) => (o.castShadow = true));
    group.add(b);
    floating.push({ o: b, phase: seed * 1.7, y: b.position.y, roll: 0.016 });
  };
  const H = Math.PI / 2;
  [-118, 142].forEach((x, k) => {
    for (let i = 0; i < 4; i++) {
      yacht(x - 9, QUAY + 8 + i * 10, Math.PI + 0.02 * i, (i + k) % 3 === 0, 0.86 + ((i * 7 + k) % 4) * 0.06, i + k * 5);
      if (i % 3 !== 2) yacht(x + 9, QUAY + 9 + i * 10, 0, (i + k) % 3 === 1, 0.82 + ((i * 5 + k) % 4) * 0.07, i + 9 + k * 5);
    }
  });
  yacht(-24, QUAY + 210, H * 0.7, true, 1.25, 31);

  // river ferry on its round
  const ferry = new THREE.Group();
  const body = new THREE.Mesh(hullGeometry(38, 9, 3), navy);
  const deckHouse = new THREE.Mesh(new THREE.BoxGeometry(25, 2.5, 7.2), white);
  deckHouse.position.set(-3, 4.2, 0);
  const windows = new THREE.Mesh(new THREE.BoxGeometry(23.6, 1.1, 7.3), lampMaterial(2.4, 1.6, 0.9, 0.12));
  windows.position.set(-3, 4.4, 0);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(12, 2.1, 5.4), white);
  upper.position.set(1, 6.5, 0);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(12.1, 0.8, 5.5), windows.material);
  bridge.position.set(1, 6.7, 0);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 2.6, 14), new THREE.MeshStandardMaterial({ color: "#c4954a", roughness: 0.5 }));
  funnel.position.set(-8, 6.7, 0);
  ferry.add(body, deckHouse, windows, upper, bridge, funnel);
  group.add(ferry);

  // buoys that blink in turn
  const buoys: THREE.MeshBasicMaterial[] = [];
  [[-150, 230, 1], [120, 210, 0], [-70, 340, 1], [230, 330, 0]].forEach(([x, z, red]) => {
    const mat = new THREE.MeshBasicMaterial({ color: red ? "#ff2a18" : "#24ff7a" });
    const b = new THREE.Group();
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 2.4, 10), new THREE.MeshStandardMaterial({ color: red ? "#8f2018" : "#1d6b3c", roughness: 0.6 }));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat);
    eye.position.y = 1.6;
    b.add(can, eye);
    b.position.set(x, WATER_Y + 0.7, z);
    group.add(b);
    floating.push({ o: b, phase: x, y: b.position.y, roll: 0.07 });
    buoys.push(mat);
  });
  const buoyBase = buoys.map((b) => b.color.clone());

  return {
    group,
    setMirror,
    update(t) {
      for (const f of floating) {
        f.o.position.y = f.y + Math.sin(t * 0.8 + f.phase) * 0.09;
        f.o.rotation.x = Math.sin(t * 0.62 + f.phase * 1.3) * f.roll;
        f.o.rotation.z = Math.sin(t * 0.47 + f.phase) * f.roll * 0.5;
      }
      // a long loop up and down the river
      const a = t * 0.012 + 0.6;
      ferry.position.set(Math.cos(a) * 560, WATER_Y - 0.8 + Math.sin(t * 0.7) * 0.06, 262 + Math.sin(a) * 92);
      ferry.rotation.y = -Math.atan2(Math.cos(a) * 92, -Math.sin(a) * 560);
      buoys.forEach((b, i) => b.color.copy(buoyBase[i]).multiplyScalar((t * 0.5 + i * 0.27) % 1 < 0.18 ? 5 : 0.12));
    },
    resize(w, h) {
      const k = Math.min(1, 900 / w);
      water.getRenderTarget().setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
    },
    dispose: () => water.dispose(),
  };
}
