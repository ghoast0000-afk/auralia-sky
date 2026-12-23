import * as THREE from "three";
import { FLOORS, PODIUM, PODIUM_LEVELS, PODIUM_Y, ROOF_Y, TOWER, TYPE_ORDER, type Room } from "../data/hotel";
import { lampMaterial, makeFacadeMaterial, makeStoneMaterial, type FacadeUniforms } from "./materials";

export const CROWN_TOP = ROOF_Y + 9.5;
const CORE_TOP = ROOF_Y + 12;
const SHAFT_X = TOWER.width / 2 + 2.7;

export interface TowerParts {
  group: THREE.Group;
  hitboxes: THREE.Mesh[];
  lift: THREE.Mesh;
  beacons: THREE.Mesh;
}

/** Places many copies of a unit box in one draw call. */
class BoxBatch {
  private items: THREE.Matrix4[] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number) {
    this.items.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    return this;
  }
  build(mat: THREE.Material, cast = true, receive = true) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, this.items.length);
    this.items.forEach((it, i) => m.setMatrixAt(i, it));
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.computeBoundingSphere();
    return m;
  }
}

function buildFacade(uniforms: FacadeUniforms) {
  const pos: number[] = [];
  const nor: number[] = [];
  const tan: number[] = [];
  const met: number[] = [];
  const dim: number[] = [];
  const inf: number[] = [];

  const quad = (
    o: THREE.Vector3,
    T: THREE.Vector3,
    N: THREE.Vector3,
    len: number,
    h: number,
    cell: number,
    depth: number,
    room: Room,
    open: boolean,
  ) => {
    const corners = [
      [0, 0],
      [len, 0],
      [len, h],
      [0, 0],
      [len, h],
      [0, h],
    ];
    for (const [u, v] of corners) {
      pos.push(o.x + T.x * u, o.y + v, o.z + T.z * u);
      nor.push(N.x, N.y, N.z);
      tan.push(T.x, T.y, T.z);
      met.push(u, v);
      dim.push(cell, h, depth, len);
      inf.push(room.index, TYPE_ORDER.indexOf(room.type), room.floor, open ? 1 : 0);
    }
  };

  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const nX = X.clone().negate();
  const nZ = Z.clone().negate();

  for (const f of FLOORS) {
    if (f.isRoof) continue;
    const { width: W, depth: D, height: h, baseY: y } = f;
    const open = f.rooms.length === 1;
    for (const r of f.rooms) {
      const [x0, z0, x1, z1] = r.rect;
      const ax = (x0 - 0.5) * W;
      const bx = (x1 - 0.5) * W;
      const az = (z0 - 0.5) * D;
      const bz = (z1 - 0.5) * D;
      const cellOf = (len: number) => (open ? len / Math.max(1, Math.round(len / 12)) : len);
      const lx = bx - ax;
      const lz = bz - az;
      const dz = open ? 10 : lz;
      const dx = open ? 10 : Math.min(lx, 8);
      if (z1 === 1) quad(new THREE.Vector3(ax, y, D / 2), X, Z, lx, h, cellOf(lx), dz, r, open);
      if (z0 === 0) quad(new THREE.Vector3(bx, y, -D / 2), nX, nZ, lx, h, cellOf(lx), dz, r, open);
      if (x1 === 1) quad(new THREE.Vector3(W / 2, y, bz), nZ, X, lz, h, cellOf(lz), dx, r, open);
      if (x0 === 0) quad(new THREE.Vector3(-W / 2, y, az), Z, nX, lz, h, cellOf(lz), dx, r, open);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aTangent", new THREE.Float32BufferAttribute(tan, 3));
  g.setAttribute("aMetres", new THREE.Float32BufferAttribute(met, 2));
  g.setAttribute("aDim", new THREE.Float32BufferAttribute(dim, 4));
  g.setAttribute("aInfo", new THREE.Float32BufferAttribute(inf, 4));
  const mesh = new THREE.Mesh(g, makeFacadeMaterial(uniforms));
  mesh.receiveShadow = true;
  return mesh;
}

function signTexture(text: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = "#fff";
    g.font = "400 96px Marcellus, 'Times New Roman', serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.letterSpacing = "34px";
    g.fillText(text, 512 + 17, 70);
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  document.fonts
    ?.load("400 96px Marcellus")
    .then(() => {
      draw();
      t.needsUpdate = true;
    })
    .catch(() => undefined);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildTower(uniforms: FacadeUniforms): TowerParts {
  const group = new THREE.Group();
  const W = TOWER.width;
  const D = TOWER.depth;
  const PW = PODIUM.width;
  const PD = PODIUM.depth;

  const bronze = new THREE.MeshStandardMaterial({ color: "#a98a5c", metalness: 0.88, roughness: 0.3, envMapIntensity: 1.7 });
  const frame = new THREE.MeshStandardMaterial({ color: "#1c1f23", metalness: 0.7, roughness: 0.42 });
  const edge = new THREE.MeshStandardMaterial({ color: "#b9aea0", metalness: 0.3, roughness: 0.5, envMapIntensity: 1.3 });
  const limestone = makeStoneMaterial("#c9bca8", "lime", [2.5, 1.2]);
  const paving = makeStoneMaterial("#77716a", "pave", [1.2, 1.2]);
  const glow = lampMaterial(2.6, 1.55, 0.78, 0.2);
  const softGlow = lampMaterial(1.25, 0.8, 0.44, 0.35);
  const railGlass = new THREE.MeshPhysicalMaterial({
    color: "#9fb4bd",
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    ior: 1.6,
    depthWrite: false,
  });

  group.add(buildFacade(uniforms));

  // ---- floor edges
  const ledges = new BoxBatch();
  for (const f of FLOORS) {
    if (f.index === 0) continue;
    const podium = f.index <= PODIUM_LEVELS;
    const w = podium ? PW : W;
    const d = podium ? PD : D;
    const t = podium ? 0.5 : 0.26;
    const out = podium ? 1.5 : 0.62;
    ledges.add(0, f.baseY - t / 2 + 0.05, 0, w + out, t, d + out);
  }
  group.add(ledges.build(edge));

  // ---- tower mullions and bronze fins, continuous up into the crown
  const fins = new BoxBatch();
  const mullions = new BoxBatch();
  const finH = CROWN_TOP - PODIUM_Y;
  const finY = PODIUM_Y + finH / 2;
  const bodyH = ROOF_Y - PODIUM_Y;
  const bodyY = PODIUM_Y + bodyH / 2;
  for (let i = 0; i <= 16; i++) {
    const x = -W / 2 + i * 1.75;
    for (const s of [-1, 1]) {
      if (i % 2 === 0) fins.add(x, finY, s * (D / 2 + 0.26), 0.13, finH, 0.62);
      else mullions.add(x, bodyY, s * (D / 2 + 0.05), 0.07, bodyH, 0.16);
    }
  }
  const sideStops = [0, 1.875, 3.75, 5.625, 7.5];
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      sideStops.forEach((z, i) => {
        const zz = e * (D / 2 - z);
        if (i % 2 === 0) fins.add(s * (W / 2 + 0.26), finY, zz, 0.62, finH, 0.13);
        else mullions.add(s * (W / 2 + 0.05), bodyY, zz, 0.16, bodyH, 0.07);
      });
  group.add(fins.build(bronze), mullions.build(frame));

  // crown ring
  const ring = new BoxBatch();
  for (const s of [-1, 1]) {
    ring.add(0, CROWN_TOP, s * (D / 2 + 0.26), W + 1.2, 0.5, 0.75);
    ring.add(s * (W / 2 + 0.26), CROWN_TOP, 0, 0.75, 0.5, D + 1.2);
  }
  group.add(ring.build(bronze));
  const crownLight = new BoxBatch();
  for (const s of [-1, 1]) {
    crownLight.add(0, ROOF_Y + 0.14, s * (D / 2 - 0.3), W - 1, 0.1, 0.14);
    crownLight.add(0, CROWN_TOP - 0.3, s * (D / 2 + 0.05), W, 0.07, 0.12);
  }
  group.add(crownLight.build(glow, false, false));

  // ---- stone cores on both ends
  const cores = new BoxBatch();
  const coreH = CORE_TOP;
  cores.add(-(W / 2 + 0.55), coreH / 2, 0, 1.3, coreH, 5.0);
  cores.add(W / 2 + 0.55, coreH / 2, 0, 1.3, coreH, 5.0);
  group.add(cores.build(limestone));

  // ---- panoramic lift
  const shaftH = ROOF_Y + 5 - PODIUM_Y;
  const shaftY = PODIUM_Y + shaftH / 2;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(3, shaftH, 3.2), railGlass);
  shaft.position.set(SHAFT_X, shaftY, 0);
  group.add(shaft);
  const shaftFrame = new BoxBatch();
  for (const sz of [-1, 1]) {
    shaftFrame.add(SHAFT_X + 1.5, shaftY, sz * 1.6, 0.16, shaftH, 0.16);
    shaftFrame.add(SHAFT_X - 1.4, shaftY, sz * 1.6, 0.16, shaftH, 0.16);
  }
  for (let y = PODIUM_Y + 3.6; y < PODIUM_Y + shaftH; y += 3.6) {
    shaftFrame.add(SHAFT_X + 1.5, y, 0, 0.1, 0.12, 3.2);
    for (const sz of [-1, 1]) shaftFrame.add(SHAFT_X, y, sz * 1.6, 3, 0.12, 0.1);
  }
  shaftFrame.add(SHAFT_X, PODIUM_Y + shaftH, 0, 3.3, 0.35, 3.5);
  group.add(shaftFrame.build(frame));
  const shaftLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, shaftH, 0.1), softGlow);
  shaftLine.position.set(W / 2 + 1.25, shaftY, 0);
  group.add(shaftLine);
  const lift = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 2.7, 2.5),
    new THREE.MeshStandardMaterial({ color: "#c9b08a", emissive: "#ffbf78", emissiveIntensity: 1.5, roughness: 0.4 }),
  );
  lift.position.set(SHAFT_X, PODIUM_Y + 2, 0);
  group.add(lift);

  // ---- podium colonnade
  const columns = new BoxBatch();
  const podiumFrame = new BoxBatch();
  for (let i = 0; i <= 8; i++) {
    const x = -PW / 2 + i * 5.5;
    for (const s of [-1, 1]) {
      if (s === 1 && i === 4) continue;
      columns.add(x, PODIUM_Y / 2, s * (PD / 2 + 0.3), 0.85, PODIUM_Y, 0.95);
    }
  }
  for (let i = 1; i < 6; i++) {
    const z = -PD / 2 + i * (PD / 6);
    for (const s of [-1, 1]) columns.add(s * (PW / 2 + 0.3), PODIUM_Y / 2, z, 0.95, PODIUM_Y, 0.85);
  }
  for (let i = 0; i < 32; i++) {
    if (i % 4 === 0) continue;
    const x = -PW / 2 + i * 1.375;
    for (const s of [-1, 1]) podiumFrame.add(x, PODIUM_Y / 2, s * (PD / 2 + 0.05), 0.07, PODIUM_Y, 0.16);
  }
  for (const s of [-1, 1]) {
    podiumFrame.add(0, 4.2, s * (PD / 2 + 0.05), PW, 0.1, 0.16);
    for (let i = 1; i < 24; i++)
      if (i % 4) podiumFrame.add(s * (PW / 2 + 0.05), PODIUM_Y / 2, -PD / 2 + i * (PD / 24), 0.16, PODIUM_Y, 0.07);
  }
  group.add(columns.build(limestone), podiumFrame.build(frame));

  // ---- podium terrace
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(PW - 0.6, 0.12, PD - 0.6), paving);
  terrace.position.y = PODIUM_Y + 0.06;
  terrace.receiveShadow = true;
  group.add(terrace);
  const rails = new BoxBatch();
  const caps = new BoxBatch();
  const addRail = (w: number, d: number, y: number, h: number) => {
    for (const s of [-1, 1]) {
      rails.add(0, y + h / 2, (s * d) / 2, w, h, 0.04);
      rails.add((s * w) / 2, y + h / 2, 0, 0.04, h, d);
      caps.add(0, y + h, (s * d) / 2, w, 0.06, 0.1);
      caps.add((s * w) / 2, y + h, 0, 0.1, 0.06, d);
    }
  };
  addRail(PW + 0.4, PD + 0.4, PODIUM_Y + 0.05, 1.2);
  addRail(W - 1.2, D - 1.2, ROOF_Y + 0.05, 1.3);
  const railMesh = rails.build(railGlass, false, false);
  group.add(railMesh, caps.build(frame, false));

  const planters = new BoxBatch();
  for (const s of [-1, 1]) {
    planters.add(0, PODIUM_Y + 0.4, s * (PD / 2 - 1.3), PW - 6, 0.7, 1.1);
    planters.add(s * (PW / 2 - 1.3), PODIUM_Y + 0.4, 0, 1.1, 0.7, PD - 8);
  }
  group.add(planters.build(limestone));

  // ---- entrance
  const canopy = new BoxBatch();
  canopy.add(0, 5.0, PD / 2 + 4.2, 15, 0.34, 8);
  for (const s of [-1, 1]) canopy.add(s * 6.6, 2.45, PD / 2 + 7.4, 0.2, 4.9, 0.2);
  group.add(canopy.build(bronze));
  const canopyUnder = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.05, 7.2), softGlow);
  canopyUnder.position.set(0, 4.8, PD / 2 + 4.2);
  group.add(canopyUnder);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 1.5),
    new THREE.MeshBasicMaterial({
      map: signTexture("AURELIA"),
      color: new THREE.Color(2.0, 1.7, 1.3),
      transparent: true,
      depthWrite: false,
    }),
  );
  sign.position.set(0, 6.05, PD / 2 + 8.1);
  group.add(sign);

  // ---- sky bar
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.6, 0.12, D - 0.6),
    new THREE.MeshStandardMaterial({ color: "#5c4432", roughness: 0.75 }),
  );
  deck.position.y = ROOF_Y + 0.08;
  deck.receiveShadow = true;
  group.add(deck);
  const barTop = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.35, 48), bronze);
  barTop.position.set(0, ROOF_Y + 3.7, 0);
  barTop.castShadow = true;
  const barUnder = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.06, 48), softGlow);
  barUnder.position.set(0, ROOF_Y + 3.5, 0);
  const barStock = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.3, 24), softGlow);
  barStock.position.set(0, ROOF_Y + 1.8, 0);
  const barFront = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.0, 1.1, 48, 1, true), bronze);
  barFront.position.set(0, ROOF_Y + 0.7, 0);
  const barLine = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 8, 64), glow);
  barLine.rotation.x = Math.PI / 2;
  barLine.position.set(0, ROOF_Y + 1.2, 0);
  group.add(barTop, barUnder, barStock, barFront, barLine);
  const sofas = new BoxBatch();
  const lamps = new BoxBatch();
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      sofas.add(sx * 9, ROOF_Y + 0.5, sz * 7, 4.6, 0.6, 1.1).add(sx * 11, ROOF_Y + 0.5, sz * 4.6, 1.1, 0.6, 3.4);
      lamps.add(sx * 9, ROOF_Y + 0.42, sz * 4.8, 0.7, 0.45, 0.7);
    }
  group.add(sofas.build(new THREE.MeshStandardMaterial({ color: "#59483e", roughness: 0.9 })));
  group.add(lamps.build(glow, false, false));

  // aviation lights
  const beacons = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: "#ff2a18" }));
  beacons.position.set(W / 2 + 0.55, CORE_TOP + 0.3, 0);
  const second = beacons.clone();
  second.position.set(-(W + 1.1), 0, 0);
  beacons.add(second);
  group.add(beacons);

  // ---- invisible volumes for pointing at rooms
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeo = new THREE.BoxGeometry(1, 1, 1);
  const hitboxes: THREE.Mesh[] = [];
  for (const f of FLOORS)
    for (const r of f.rooms) {
      const [x0, z0, x1, z1] = r.rect;
      const m = new THREE.Mesh(hitGeo, hitMat);
      m.scale.set((x1 - x0) * f.width + 0.6, f.height, (z1 - z0) * f.depth + 0.6);
      m.position.set(((x0 + x1) / 2 - 0.5) * f.width, f.baseY + f.height / 2, ((z0 + z1) / 2 - 0.5) * f.depth);
      m.userData.room = r;
      m.updateMatrixWorld();
      hitboxes.push(m);
      group.add(m);
    }

  return { group, hitboxes, lift, beacons };
}
