import * as THREE from "three";
import { PODIUM_Y } from "../data/hotel";
import { GRID, QUAY, SHORE, lampMaterial, makeCityMaterial, makeGroundMaterial, makeLeafMaterial, patch } from "./materials";
import type { Solid } from "./roam";

/** Repeatable randomness, so the city looks the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function buildGround() {
  const mat = makeGroundMaterial();
  const group = new THREE.Group();
  for (const [from, to] of [
    [-3000, QUAY],
    [SHORE, 3000],
  ]) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, to - from), mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = (from + to) / 2;
    ground.receiveShadow = true;
    group.add(ground);
  }
  return group;
}

export function buildCity() {
  const rnd = seeded(4211);
  const mats: THREE.Matrix4[] = [];
  const seeds: number[] = [];
  const solids: Solid[] = [];
  const box = (x: number, z: number, w: number, h: number, d: number, y = 0, seed?: number[]) => {
    mats.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y + h / 2, z));
    const s = seed ?? [rnd(), rnd(), rnd(), rnd()];
    seeds.push(...s);
    if (y === 0) solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: h });
    return s;
  };

  for (let i = -13; i <= 13; i++)
    for (let j = -15; j <= 19; j++) {
      if (i === 0 && j === 0) continue;
      const cx = i * GRID.x;
      const cz = j * GRID.z;
      // open water
      if (cz > 60 && cz < SHORE + 40) continue;
      // usable block once the roads and pavements are taken out
      const bw = GRID.x - 2 * GRID.road - 9;
      const bd = GRID.z - 2 * GRID.road - 9;
      const dist = Math.hypot(cx, cz);
      const nx = dist > 700 ? 2 : rnd() < 0.4 ? 3 : 2;
      const nz = 2;
      // two business districts give the skyline a shape
      const downtown =
        Math.exp(-((cx + 430) ** 2 + (cz + 620) ** 2) / 90000) + 0.75 * Math.exp(-((cx - 760) ** 2 + (cz + 380) ** 2) / 70000) +
        0.8 * Math.exp(-((cx + 180) ** 2 + (cz - 1150) ** 2) / 120000);
      for (let a = 0; a < nx; a++)
        for (let b = 0; b < nz; b++) {
          if (rnd() < 0.05) continue;
          const lw = bw / nx;
          const ld = bd / nz;
          const w = lw * (0.78 + rnd() * 0.2);
          const d = ld * (0.78 + rnd() * 0.2);
          const x = cx - bw / 2 + lw * (a + 0.5);
          const z = cz - bd / 2 + ld * (b + 0.5);
          let h = 11 + rnd() * 13;
          if (dist > 300) h += rnd() * 16;
          if (dist > 330 && rnd() < 0.12 + downtown * 0.6) h = 38 + rnd() * 40 + downtown * rnd() * 130;
          const s = box(x, z, w, h, d);
          // setbacks, a mast on the tallest, plant on the low roofs
          if (h > 60) {
            const k = 0.6 + rnd() * 0.22;
            const step = h * (0.14 + rnd() * 0.2);
            box(x, z, w * k, step, d * k, h, s);
            const mast = [s[0], 0.1, 0, -1];
            if (rnd() < 0.55) box(x, z, w * k * 0.5, step * 0.4, d * k * 0.5, h + step, s);
            if (h > 95 && rnd() < 0.6) box(x, z, 0.9, h * 0.22, 0.9, h + step, mast);
          } else if (dist < 520) {
            const dull = [s[0], 0.1, 0.0, -1];
            box(x + (rnd() - 0.5) * w * 0.4, z + (rnd() - 0.5) * d * 0.4, 3 + rnd() * 5, 1.6 + rnd() * 1.8, 3 + rnd() * 4, h, dull);
          }
        }
    }

  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  const mesh = new THREE.InstancedMesh(geo, makeCityMaterial(), mats.length);
  mats.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.frustumCulled = false;
  return { mesh, solids };
}

export function buildTrees() {
  const rnd = seeded(977);
  const spots: { x: number; y: number; z: number; s: number; up: number }[] = [];
  const put = (x: number, z: number, s: number, up = 0, y = 0) => spots.push({ x, y, z, s, up });

  // plaza rows
  for (let x = -34; x <= 34; x += 8.5) {
    if (Math.abs(x) > 12) put(x, 27.5, 0.82, 1);
    put(x, -27, 0.85, 0.7);
  }
  for (let z = -18; z <= 19; z += 9) {
    put(-31, z, 0.85, 1);
    put(31, z, 0.85, 1);
  }
  // street trees
  for (let x = -230; x <= 230; x += 12.5) {
    if (Math.abs(((x + 250) % 100) - 0) < 14 || Math.abs(((x + 250) % 100) - 100) < 14) continue;
    if (Math.abs(x) > 42) put(x, 33.5, 0.7 + rnd() * 0.25);
    put(x, -54.5, 0.7 + rnd() * 0.25);
  }
  // a row of planes along the promenade, open in front of the entrance
  for (let x = -231; x <= 231; x += 14) if (Math.abs(x) > 15) put(x, 57.6, 0.95 + rnd() * 0.2, 0.8);
  // podium terrace planting
  for (let x = -18; x <= 18; x += 3) {
    put(x, 14.7, 0.3, 0.8, PODIUM_Y + 0.3);
    put(x, -14.7, 0.3, 0.8, PODIUM_Y + 0.3);
  }
  for (let z = -11; z <= 11; z += 2.8) {
    put(20.7, z, 0.3, 0.8, PODIUM_Y + 0.3);
    put(-20.7, z, 0.3, 0.8, PODIUM_Y + 0.3);
  }

  const CARDS = 30;
  const leafGeo = new THREE.PlaneGeometry(2.5, 2.5);
  const count = spots.length * CARDS;
  const centre = new Float32Array(count * 4);
  const leaves = new THREE.InstancedMesh(leafGeo, makeLeafMaterial(), count);
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.15, 1, 9),
    patch(new THREE.MeshStandardMaterial({ color: "#6b5a4b", roughness: 0.95 }), "trunk", {
      color: `
        float bark = hash2(floor(vec2((vWP.x + vWP.z) * 46.0 + sin(vWP.y * 5.0), vWP.y * 2.2 + floor((vWP.x + vWP.z) * 46.0) * 0.37)));
        diffuseColor.rgb *= 0.62 + 0.55 * bark;`,
      haze: true,
    }),
    spots.length * 5,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let k = 0;
  spots.forEach((t, i) => {
    const th = 3.4 * t.s;
    m.makeScale(t.s, th, t.s).setPosition(t.x, t.y + th / 2, t.z);
    trunks.setMatrixAt(i * 5, m);
    // limbs reaching up into the crown
    for (let b = 0; b < 4; b++) {
      const turn = (b / 4) * Math.PI * 2 + i;
      const len = (2.1 + (b % 2) * 0.5) * t.s;
      q.setFromEuler(e.set(0.62, turn, 0, "YXZ"));
      const up = new THREE.Vector3(0, len / 2, 0).applyQuaternion(q);
      m.compose(v.set(t.x, t.y + th * 0.94, t.z).add(up), q, sc.set(t.s * 0.5, len, t.s * 0.5));
      trunks.setMatrixAt(i * 5 + 1 + b, m);
    }
    e.order = "XYZ";
    const cy = t.y + 5.1 * t.s;
    for (let c = 0; c < CARDS; c++) {
      const a = rnd() * Math.PI * 2;
      const b = Math.acos(2 * rnd() - 1);
      const r = Math.cbrt(rnd()) * 2.3 * t.s;
      v.set(t.x + Math.sin(b) * Math.cos(a) * r, cy + Math.cos(b) * r * 1.1, t.z + Math.sin(b) * Math.sin(a) * r);
      q.setFromEuler(e.set(rnd() * Math.PI, rnd() * Math.PI * 2, rnd() * Math.PI));
      m.compose(v, q, sc.setScalar(t.s * (0.8 + rnd() * 0.45)));
      leaves.setMatrixAt(k, m);
      centre.set([t.x, cy, t.z, t.up], k * 4);
      k++;
    }
  });
  leafGeo.setAttribute("aCentre", new THREE.InstancedBufferAttribute(centre, 4));
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  leaves.frustumCulled = false;
  trunks.castShadow = true;
  trunks.frustumCulled = false;
  const g = new THREE.Group();
  g.add(leaves, trunks);
  return g;
}

export function buildLamps() {
  const spots: [number, number, number][] = [];
  for (let x = -237.5; x <= 237.5; x += 25)
    for (const z of [35.5, -35.5, -52.5]) {
      const near = Math.abs(Math.abs(x) - 50) < 12 || Math.abs(Math.abs(x) - 150) < 12;
      if (!near) spots.push([x, z, 7]);
    }
  for (let x = -238; x <= 238; x += 14) spots.push([x, 62.5, 4.4]);
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.05, 0.08, 1, 6),
    new THREE.MeshStandardMaterial({ color: "#23262a", metalness: 0.6, roughness: 0.5 }),
    spots.length,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    lampMaterial(5, 3.1, 1.5, 0.06),
    spots.length,
  );
  const m = new THREE.Matrix4();
  spots.forEach(([x, z, h], i) => {
    poles.setMatrixAt(i, m.makeScale(1, h, 1).setPosition(x, h / 2, z));
    heads.setMatrixAt(i, m.makeScale(1, 0.6, 1).setPosition(x, h, z));
  });
  poles.frustumCulled = heads.frustumCulled = false;
  const g = new THREE.Group();
  g.add(poles, heads);
  return g;
}

interface Car {
  alongX: boolean;
  lane: number;
  dir: number;
  pos: number;
  /** Roads toward the water stop at the quay. */
  end: number;
  speed: number;
}

/** Evening traffic on the surrounding streets. */
export class Traffic {
  group = new THREE.Group();
  private cars: Car[] = [];
  private bodies: THREE.InstancedMesh;
  private roofs: THREE.InstancedMesh;
  private glass: THREE.InstancedMesh;
  private wheels: THREE.InstancedMesh;
  private hubs: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private tails: THREE.InstancedMesh;
  private beams: THREE.InstancedMesh;
  private beamMaterial!: THREE.MeshBasicMaterial;
  private m = new THREE.Matrix4();
  private o = new THREE.Object3D();

  constructor() {
    const rnd = seeded(58);
    const roads: { alongX: boolean; at: number; n: number }[] = [
      { alongX: true, at: 44, n: 13 },
      { alongX: true, at: -44, n: 13 },
      { alongX: true, at: -132, n: 10 },
      { alongX: false, at: -150, n: 10 },
      { alongX: false, at: 250, n: 9 },
    ];
    for (const r of roads)
      for (let i = 0; i < r.n; i++) {
        const dir = i % 2 ? 1 : -1;
        const side = r.alongX ? dir : -dir;
        this.cars.push({
          alongX: r.alongX,
          lane: r.at + side * (rnd() < 0.6 ? 2.2 : 5.9),
          dir,
          pos: -420 + ((i + rnd() * 0.6) / r.n) * (r.alongX ? 840 : 456),
          end: r.alongX ? 420 : 36,
          speed: 7 + rnd() * 4,
        });
      }

    // a saloon in three parts: painted shell, glasshouse and wheels
    const profile = (pts: [number, number][], width: number, bevel: number) => {
      const s = new THREE.Shape();
      const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      s.moveTo(pts[0][0], 0.34);
      curve.getPoints(40).forEach((q) => s.lineTo(q.x, q.y));
      s.lineTo(pts[pts.length - 1][0], 0.34);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
      g.translate(0, 0, -width / 2);
      return g;
    };
    const body = profile([[-2.22, 0.5], [-2.24, 0.82], [-1.9, 0.95], [-0.8, 0.96], [0.7, 0.93], [1.7, 0.83], [2.2, 0.66], [2.24, 0.45]], 1.52, 0.13);
    const cabin = profile([[-1.75, 0.9], [-1.1, 1.3], [-0.45, 1.43], [0.2, 1.4], [0.75, 1.15], [1.15, 0.9]], 1.22, 0.1);
    const roof = profile([[-0.95, 1.4], [-0.45, 1.475], [0.12, 1.455]], 1.16, 0.05);
    const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20).rotateX(Math.PI / 2);
    const n = this.cars.length;
    this.bodies = new THREE.InstancedMesh(body, new THREE.MeshPhysicalMaterial({ roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 }), n);
    this.roofs = new THREE.InstancedMesh(roof, this.bodies.material, n);
    this.glass = new THREE.InstancedMesh(cabin, new THREE.MeshPhysicalMaterial({ color: "#07090b", roughness: 0.06, ior: 2 }), n);
    this.wheels = new THREE.InstancedMesh(wheel, new THREE.MeshStandardMaterial({ color: "#0d0d0e", roughness: 0.8 }), n * 4);
    this.hubs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.27, 12).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#9da2a6", metalness: 0.9, roughness: 0.3 }),
      n * 4,
    );
    const colors = ["#16181b", "#d6d6d2", "#5c6166", "#232d3c", "#8e8f8c", "#3a1614"];
    for (let i = 0; i < n; i++) {
      const paint = new THREE.Color(colors[Math.floor(rnd() * colors.length)]);
      this.bodies.setColorAt(i, paint);
      this.roofs.setColorAt(i, paint);
    }
    const lampGeo = new THREE.BoxGeometry(0.05, 0.1, 0.42);
    this.heads = new THREE.InstancedMesh(lampGeo, lampMaterial(6, 5.2, 4, 0.2), n * 2);
    this.tails = new THREE.InstancedMesh(lampGeo, lampMaterial(3.4, 0.12, 0.06, 0.2), n * 2);

    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(20, 32, 0, 20, 32, 32);
    grd.addColorStop(0, "rgba(255,226,180,0.5)");
    grd.addColorStop(1, "rgba(255,226,180,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    this.beamMaterial = lampMaterial(1, 1, 1, 0);
    Object.assign(this.beamMaterial, { map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const beamGeo = new THREE.PlaneGeometry(11, 4.5).rotateX(-Math.PI / 2);
    this.beams = new THREE.InstancedMesh(
      beamGeo,
      this.beamMaterial,
      n,
    );
    for (const x of [this.bodies, this.roofs, this.glass, this.wheels, this.hubs, this.heads, this.tails, this.beams]) {
      x.frustumCulled = false;
      this.group.add(x);
    }
    this.update(0);
  }

  update(dt: number) {
    this.cars.forEach((c, i) => {
      c.pos += c.dir * c.speed * dt;
      if (c.pos > c.end) c.pos = -420;
      if (c.pos < -420) c.pos = c.end;
      const o = this.o;
      o.position.set(c.alongX ? c.pos : c.lane, 0, c.alongX ? c.lane : c.pos);
      o.rotation.y = c.alongX ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      o.scale.setScalar(THREE.MathUtils.clamp(Math.min(c.pos + 420, c.end - c.pos) / 6, 0.001, 1));
      o.updateMatrix();
      this.bodies.setMatrixAt(i, o.matrix);
      this.glass.setMatrixAt(i, o.matrix);
      this.roofs.setMatrixAt(i, o.matrix);
      const at = (mesh: THREE.InstancedMesh, k: number, x: number, y: number, z: number) =>
        mesh.setMatrixAt(k, this.m.makeTranslation(x, y, z).premultiply(o.matrix));
      [-1, 1].forEach((s, k) => {
        at(this.heads, i * 2 + k, 2.35, 0.66, s * 0.56);
        at(this.tails, i * 2 + k, -2.36, 0.78, s * 0.56);
        [1.4, -1.38].forEach((x, j) => {
          at(this.wheels, i * 4 + k * 2 + j, x, 0.34, s * 0.8);
          at(this.hubs, i * 4 + k * 2 + j, x, 0.34, s * 0.8);
        });
      });
      at(this.beams, i, 7, 0.06, 0);
    });
    for (const x of [this.bodies, this.roofs, this.glass, this.wheels, this.hubs, this.heads, this.tails, this.beams]) x.instanceMatrix.needsUpdate = true;
  }
}
