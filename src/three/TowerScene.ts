import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { GradeShader } from "./grade";
import { ALL_ROOMS, FLOORS, PODIUM, PODIUM_Y, ROOF_Y, TOWER, firstRoomOf, type Room } from "../data/hotel";
import { QUAY, lampMaterials, loadSky, makeInteriorTexture, makeSkyDome, shared, turnSky, type FacadeUniforms } from "./materials";
import { buildTower, type TowerParts } from "./buildTower";
import { NO_REFLECTION, buildHarbour, type Harbour } from "./buildHarbour";
import { DUSK, daylightAt, localHour } from "./daylight";
import { ARROWS, EYE, MOVE_KEYS, Roam, type MoveMode } from "./roam";
import { Traffic, buildCity, buildGround, buildLamps, buildTrees } from "./buildCity";

export type SceneMode = "hero" | "explore";

export interface TowerCallbacks {
  onHover: (room: Room | null, x: number, y: number) => void;
  onSelect: (room: Room) => void;
  onReady: () => void;
  /** Several times a second: where the visitor is and what time it is. */
  onTick?: (state: LiveState) => void;
  onMove?: (mode: MoveMode) => void;
  onKeys?: (held: string[]) => void;
}

export interface LiveState {
  hour: number;
  height: number;
  /** Compass heading in degrees; the harbour is south. */
  heading: number;
  /** Close enough to the doors to go in. */
  atDoor: boolean;
}

interface Pose {
  /** Horizontal angle, distance from the tower's axis, and height. */
  angle: number;
  radius: number;
  y: number;
  target: THREE.Vector3;
}

interface Tween {
  from: Pose;
  to: Pose;
  t: number;
  duration: number;
  fov: number;
  onDone?: () => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function makeRoomTexture() {
  const data = new Uint8Array(256 * 4).fill(150);
  for (let i = 1; i < data.length; i += 4) data[i] = 0;
  const t = new THREE.DataTexture(data, 256, 1);
  t.needsUpdate = true;
  return t;
}

const FOV = { orbit: 32, fly: 50, walk: 62 };
const HERO_ANGLE = Math.atan2(112, 205);

export class TowerScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private sun!: THREE.DirectionalLight;
  private skyFill!: THREE.DirectionalLight;
  private surroundings: THREE.Object3D[] = [];
  private spin = 0.35;
  private harbour: Harbour;
  private roam: Roam;
  private move: MoveMode = "orbit";
  /** Where to put the visitor back after a visit made on foot. */
  private resume: { mode: MoveMode; position: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private keys = new Set<string>();
  private lastPointer = { x: 0, y: 0 };
  private aim = new THREE.Vector2();
  private sway = new THREE.Vector3();
  private live = false;
  private hour = DUSK;
  private hourTo = this.hour;
  private probe: { scene: THREE.Scene; dark: THREE.MeshBasicMaterial; maker: THREE.PMREMGenerator; target?: THREE.WebGLRenderTarget } | null = null;
  private bakedHour = -99;
  private bakedAt = 0;
  private entrance!: THREE.PointLight;
  private bar!: THREE.PointLight;
  private qualityLocked = false;
  private lastReport = 0;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private lastTime = performance.now();
  private elapsed = 0;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private tower: TowerParts;
  private traffic = new Traffic();
  private uniforms: FacadeUniforms;
  private rooms = makeRoomTexture();
  private pickTo = 0;
  private hovered: Room | null = null;
  private floorTarget = 0;
  private hoverTarget = 0;
  private mode: SceneMode = "hero";
  private tween: Tween | null = null;
  private frame = 0;
  private active = true;
  private pointerDown = false;
  private downAt = { x: 0, y: 0 };
  private lastInteraction = -1e9;
  private autoRotate = true;
  private shift = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private ready = false;
  private slowFrames = 0;
  private frameCount = 0;
  private quality = 2;
  private coarse = window.matchMedia("(pointer: coarse)").matches;
  private still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(
    private container: HTMLElement,
    private cb: TowerCallbacks,
  ) {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(FOV.orbit, w / h, 0.5, 5000);
    this.camera.layers.enable(NO_REFLECTION);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.55;
    this.controls.minDistance = 34;
    this.controls.maxDistance = 520;
    this.controls.addEventListener("start", () => {
      this.lastInteraction = performance.now();
      if (this.tween && !this.tween.onDone) this.tween = null;
    });
    this.controls.addEventListener("end", () => (this.lastInteraction = performance.now()));

    this.uniforms = {
      uRooms: { value: null as unknown as THREE.DataArrayTexture },
      uHover: { value: -1 },
      uHoverAmt: { value: 0 },
      uSelected: { value: -1 },
      uFloor: { value: -1 },
      uFloorAmt: { value: 0 },
      uState: { value: this.rooms },
      uPick: { value: 0 },
    };
    let interiorsReady = false;
    let skyReady = false;
    const maybeReady = () => {
      if (interiorsReady && skyReady && !this.disposed) this.start();
    };
    this.uniforms.uRooms.value = makeInteriorTexture(() => {
      interiorsReady = true;
      maybeReady();
    });

    this.tower = buildTower(this.uniforms);
    const city = buildCity();
    const trees = buildTrees();
    const lamps = buildLamps();
    this.surroundings = [city.mesh, trees, lamps, this.traffic.group];
    this.harbour = buildHarbour();
    this.roam = new Roam([
      ...city.solids,
      { x0: -PODIUM.width / 2 - 0.9, x1: PODIUM.width / 2 + 0.9, z0: -PODIUM.depth / 2 - 0.9, z1: PODIUM.depth / 2 + 3.4, top: PODIUM_Y + 1.3 },
      { x0: -TOWER.width / 2 - 1.4, x1: TOWER.width / 2 + 4.4, z0: -TOWER.depth / 2 - 0.6, z1: TOWER.depth / 2 + 0.6, top: ROOF_Y + 10 },
    ]);
    // leaves are too fine to matter in the water
    trees.traverse((o) => o.layers.set(NO_REFLECTION));
    this.scene.add(this.harbour.group);
    this.scene.add(makeSkyDome(4200), buildGround(), city.mesh, trees, lamps, this.tower.group, this.traffic.group);
    this.addLights();

    loadSky()
      .then(() => {
        if (this.disposed) return;
        this.probe = this.makeProbe();
        this.applyDaylight();
        this.bakeLight();
        skyReady = true;
        maybeReady();
      })
      .catch(() => {
        skyReady = true;
        maybeReady();
      });

    const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    const el = this.renderer.domElement;
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerdown", this.onPointerDown);
    el.addEventListener("pointerup", this.onPointerUp);
    el.addEventListener("pointerleave", this.onPointerLeave);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("pointermove", this.onAim, { passive: true });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.releaseKeys);

    this.applyDaylight();
    this.applyPose(this.heroPose());
    this.applyMode();
    this.shift = this.shiftTarget();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
  }

  private addLights() {
    const sun = (this.sun = new THREE.DirectionalLight("#ffb27a", 1.9));
    sun.target.position.set(0, 40, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -110;
    c.right = 110;
    c.top = 110;
    c.bottom = -90;
    c.near = 50;
    c.far = 640;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.08;
    this.scene.add(sun, sun.target);

    // soft skylight from the open side of the sky
    const skyFill = (this.skyFill = new THREE.DirectionalLight("#b9c6e6", 0.5));
    skyFill.position.set(120, 160, 200);
    this.scene.add(skyFill);

    const entrance = (this.entrance = new THREE.PointLight("#ffbe7a", 260, 34, 1.8));
    entrance.position.set(0, 4.2, 21);
    this.scene.add(entrance);
    const bar = (this.bar = new THREE.PointLight("#ffae66", 240, 26, 1.8));
    bar.position.set(0, ROOF_Y + 3, 0);
    this.scene.add(bar);
  }

  /** The glass reflects the photographed sky plus a dark skyline. */
  private makeProbe() {
    const env = new THREE.Scene();
    env.add(makeSkyDome(900));
    const dark = new THREE.MeshBasicMaterial({ color: "#14161a" });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(880, 32), dark);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -12;
    env.add(floor);
    const block = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2;
      const r = 330 + ((i * 37) % 90);
      const b = new THREE.Mesh(block, dark);
      const h = 26 + ((i * 53) % 61);
      b.scale.set(26, h, 26);
      b.position.set(Math.cos(a) * r, h / 2 - 12, Math.sin(a) * r);
      env.add(b);
    }
    return { scene: env, dark, maker: new THREE.PMREMGenerator(this.renderer) };
  }

  /** Re-captures reflections and shadows for the current hour. */
  private bakeLight() {
    if (!this.probe) return;
    const old = this.probe.target;
    this.probe.target = this.probe.maker.fromScene(this.probe.scene, 0, 1, 1000, { size: 256 });
    this.scene.environment = this.probe.target.texture;
    old?.dispose();
    this.renderer.shadowMap.needsUpdate = true;
    this.bakedHour = this.hour;
    this.bakedAt = performance.now();
  }

  private start() {
    if (this.ready) return;
    this.ready = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderOnce();
    this.cb.onReady();
    this.loop();
  }

  // ---------------------------------------------------------------- poses
  private get aspect() {
    return this.container.clientWidth / Math.max(1, this.container.clientHeight);
  }

  private get portrait() {
    return this.aspect < 0.8;
  }

  /** Step back on narrow screens so the whole tower stays in frame. */
  private fit(r: number) {
    return THREE.MathUtils.clamp(r * Math.max(1, 0.98 / this.aspect), this.controls.minDistance, this.controls.maxDistance);
  }

  private heroPose(): Pose {
    return { angle: HERO_ANGLE, radius: this.portrait ? 330 : this.fit(268), y: 9, target: new THREE.Vector3(0, 48.5, 0) };
  }

  private explorePose(): Pose {
    return { angle: this.currentPose().angle, radius: this.fit(236), y: 74, target: new THREE.Vector3(0, 55, 0) };
  }

  private currentPose(): Pose {
    const p = this.camera.position;
    return { angle: Math.atan2(p.x, p.z), radius: Math.hypot(p.x, p.z), y: p.y, target: this.controls.target.clone() };
  }

  private applyPose(p: Pose) {
    this.camera.position.set(Math.sin(p.angle) * p.radius, p.y, Math.cos(p.angle) * p.radius);
    this.controls.target.copy(p.target);
    this.camera.lookAt(p.target);
  }

  private flyTo(to: Pose, duration: number, onDone?: () => void, fov = FOV.orbit) {
    this.changeMove("orbit");
    this.sway.set(0, 0, 0);
    const from = this.currentPose();
    // go the short way round
    while (to.angle - from.angle > Math.PI) to.angle -= Math.PI * 2;
    while (to.angle - from.angle < -Math.PI) to.angle += Math.PI * 2;
    if (this.still) duration = 0.01;
    this.lastInteraction = performance.now();
    this.controls.enabled = false;
    this.tween = { from, to, t: 0, duration, fov, onDone };
  }

  // ---------------------------------------------------------------- public API
  setMode(mode: SceneMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.resume = null;
    this.releaseKeys();
    this.applyMode();
    this.applyShift();
    this.setHovered(null);
    if (mode === "hero") {
      this.uniforms.uSelected.value = -1;
      this.focusFloor(null, false);
      this.live = false;
      this.hourTo = DUSK;
      this.setPick(false);
      this.setIsolate(false);
      this.setSpin(0.35);
      this.flyTo(this.heroPose(), 1.8);
    } else {
      this.flyTo(this.explorePose(), 1.8);
    }
  }

  private applyMode() {
    const explore = this.mode === "explore";
    this.controls.enableZoom = explore;
    // in the hero, swipes on touch screens belong to the page
    this.renderer.domElement.style.touchAction = !explore && this.coarse ? "pan-y" : "none";
    this.controls.enabled = this.move === "orbit" && (explore || !this.coarse);
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = explore ? 1.52 : 1.75;
    this.controls.minAzimuthAngle = explore ? -Infinity : HERO_ANGLE - 0.75;
    this.controls.maxAzimuthAngle = explore ? Infinity : HERO_ANGLE + 0.6;
  }

  setSelected(room: Room | null) {
    this.uniforms.uSelected.value = room ? room.index : -1;
  }

  /** Highlight a room from the UI, for example while hovering the floor plan. */
  setHovered(room: Room | null) {
    this.hovered = room;
    if (room) this.uniforms.uHover.value = room.index;
    this.hoverTarget = room ? 1 : 0;
  }

  /** Tells the windows who is in: each room is "off", "empty", "in" or "on". */
  setRooms(state: (room: Room) => { here: "off" | "empty" | "in" | "on"; free: boolean }) {
    const data = this.rooms.image.data as Uint8Array;
    for (const r of ALL_ROOMS) {
      const s = state(r);
      data[r.index * 4] = s.here === "on" ? 255 : s.here === "in" ? 150 : s.here === "empty" ? 60 : 0;
      data[r.index * 4 + 1] = s.free ? 255 : 0;
    }
    this.rooms.needsUpdate = true;
  }

  /** Lights only the rooms that are free for the chosen dates. */
  setPick(on: boolean) {
    this.pickTo = on ? 1 : 0;
  }

  setAutoRotate(on: boolean) {
    this.autoRotate = on;
    this.lastInteraction = -1e9;
  }

  focusFloor(index: number | null, move = true) {
    this.floorTarget = index === null ? 0 : 1;
    if (index !== null) this.uniforms.uFloor.value = index;
    if (!move) return;
    if (index === null) return this.flyTo(this.explorePose(), 1.5);
    const f = FLOORS[index];
    const y = f.baseY + f.height / 2;
    const radius = this.fit(index < 3 ? 96 : 78);
    this.flyTo({ angle: this.currentPose().angle, radius, y: y + (f.isRoof ? 26 : 13), target: new THREE.Vector3(0, y, 0) }, 1.5);
  }

  /** Brings the camera right up to a room's window. */
  flyToRoom(room: Room, onDone: () => void) {
    const f = FLOORS[room.floor];
    const [x0, z0, x1, z1] = room.rect;
    const cx = ((x0 + x1) / 2 - 0.5) * f.width;
    const y = f.baseY + f.height * 0.48;
    this.resume =
      this.move === "orbit"
        ? null
        : { mode: this.move, position: this.camera.position.clone(), look: this.camera.getWorldDirection(new THREE.Vector3()) };
    this.setHovered(null);
    this.setSelected(room);
    if (f.isRoof) {
      const angle = this.currentPose().angle;
      this.flyTo({ angle, radius: 30, y: y + 12, target: new THREE.Vector3(0, y, 0) }, 2.2, onDone);
      return;
    }
    const front = z1 === 1 && (z0 !== 0 || Math.cos(this.currentPose().angle) > 0);
    const side = front ? 1 : -1;
    const wallZ = side * (f.depth / 2);
    const dist = f.index < 3 ? 17 : 10;
    // offset public floors so the canopy does not block the view
    const px = f.index === 0 ? 13.8 : f.index < 3 ? 6 : cx;
    const pz = wallZ + side * dist;
    this.flyTo(
      {
        angle: Math.atan2(px, pz),
        radius: Math.hypot(px, pz),
        y: y + 0.4,
        target: new THREE.Vector3(px === cx ? cx : px * 0.96, y, wallZ),
      },
      2.4,
      onDone,
    );
  }

  /** After a visit, pull back so the visitor can see where the room was. */
  leaveRoom(room: Room): boolean {
    if (this.resume) {
      // back to the exact spot the visitor left
      const { mode, position, look } = this.resume;
      this.resume = null;
      this.setSelected(null);
      this.camera.position.copy(position);
      this.camera.lookAt(position.clone().add(look));
      this.camera.fov = FOV[mode];
      this.camera.updateProjectionMatrix();
      this.startRoam(mode);
      return false;
    } else if (this.mode === "hero") {
      this.setSelected(null);
      this.flyTo(this.heroPose(), 2.2);
    } else {
      this.focusFloor(room.floor);
    }
    return true;
  }

  // ---------------------------------------------------------------- view controls
  /** Follow the real clock (null) or hold a chosen hour. `jump` skips the sweep. */
  setHour(hour: number | null, jump = false) {
    this.live = hour === null;
    if (hour === null) return;
    this.hourTo = hour;
    if (jump) {
      this.hour = hour;
      this.applyDaylight();
    }
  }

  private applyDaylight() {
    const d = daylightAt(this.hour);
    shared.uNight.value = d.night;
    shared.uDay.value = d.day;
    shared.uLit.value = d.lit;
    shared.uLamp.value = d.lamps;
    shared.uKey.value.copy(d.key);
    shared.uKeyColor.value.copy(d.keyColor).multiplyScalar(d.keyIntensity);
    turnSky(d.sun);
    this.sun.position.copy(d.key).multiplyScalar(320).add(this.sun.target.position);
    this.sun.color.copy(d.keyColor);
    this.sun.intensity = d.keyIntensity;
    this.skyFill.intensity = d.fill;
    const glow = Math.min(1, d.lamps);
    this.entrance.intensity = 260 * glow;
    this.bar.intensity = 240 * glow;
    for (const l of lampMaterials) l.material.color.copy(l.base).multiplyScalar(Math.max(l.day, glow));
    this.probe?.dark.color.set("#14161a").lerp(new THREE.Color("#7f8892"), d.day);
    this.renderer.toneMappingExposure = d.exposure;
    this.scene.environmentIntensity = d.environment;
    this.grade.uniforms.uContrast.value = d.day * 0.07;
    this.grade.uniforms.uVignette.value = THREE.MathUtils.lerp(0.42, 0.3, d.day);
  }

  /** Moves the hour toward where it should be, and refreshes light when it has shifted. */
  private keepTime(dt: number, now: number) {
    if (this.live) this.hourTo = localHour();
    let gap = this.hourTo - this.hour;
    if (gap > 12) gap -= 24;
    if (gap < -12) gap += 24;
    if (Math.abs(gap) > 0.0008) {
      this.hour += Math.abs(gap) < 0.01 ? gap : gap * (1 - Math.exp(-2.6 * dt));
      this.hour = (this.hour + 24) % 24;
      this.applyDaylight();
    }
    const drift = Math.abs(this.hour - this.bakedHour);
    if (drift > 0.03 && now - this.bakedAt > 260) this.bakeLight();
  }

  // ---------------------------------------------------------------- moving about
  private changeMove(mode: MoveMode) {
    if (this.move === mode) return;
    this.move = mode;
    this.applyMode();
    this.cb.onMove?.(mode);
  }

  private startRoam(mode: MoveMode) {
    this.tween = null;
    this.roam.begin(this.camera);
    this.changeMove(mode);
  }

  setMove(mode: MoveMode) {
    if (this.mode !== "explore" || mode === this.move || this.tween?.onDone) return;
    this.setHovered(null);
    if (mode === "orbit") return this.flyTo(this.explorePose(), 1.6);
    this.focusFloor(null, false);
    this.setSelected(null);
    const p = this.camera.position;
    if (mode === "walk" && !(this.move === "fly" && p.y < 14 && p.z < QUAY - 2)) {
      // set the visitor down on the quay, facing the doors
      this.flyTo(
        { angle: Math.atan2(9, 58), radius: Math.hypot(9, 58), y: EYE, target: new THREE.Vector3(0, 12, 16) },
        2.4,
        () => this.startRoam("walk"),
        FOV.walk,
      );
      return;
    }
    this.startRoam(mode);
  }

  /** Press or release a movement key from on-screen buttons. */
  press(code: string, down: boolean) {
    if (down === this.keys.has(code)) return;
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    this.lastInteraction = performance.now();
    if (down && this.move === "orbit" && MOVE_KEYS.includes(code)) this.setMove("fly");
    this.cb.onKeys?.([...this.keys]);
  }

  private releaseKeys = () => {
    if (!this.keys.size) return;
    this.keys.clear();
    this.cb.onKeys?.([]);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.mode !== "explore" || !this.active || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement | null;
    const tag = el?.tagName;
    const range = tag === "INPUT" && (el as HTMLInputElement).type === "range";
    if ((tag === "INPUT" && !range) || tag === "TEXTAREA" || tag === "SELECT") return;
    const arrow = ARROWS.includes(e.code);
    if (arrow && range) return;
    if (e.code === "Escape" && this.move !== "orbit") {
      e.preventDefault();
      return this.setMove("orbit");
    }
    if (e.code === "KeyF" || (e.code === "Enter" && tag !== "BUTTON" && tag !== "A")) {
      const room = this.atDoor ? firstRoomOf("lobby") : this.hovered;
      if (room && !this.tween) this.cb.onSelect(room);
      return;
    }
    const space = e.code === "Space" && this.move === "fly" && tag !== "BUTTON" && tag !== "A";
    const shift = e.code.startsWith("Shift");
    if (!arrow && !space && !shift && !MOVE_KEYS.includes(e.code)) return;
    if (!shift) e.preventDefault();
    this.press(e.code, true);
  };

  private onKeyUp = (e: KeyboardEvent) => this.press(e.code, false);

  private onAim = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.aim.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  };

  private onWheel = (e: WheelEvent) => {
    if (this.move === "orbit") return;
    e.preventDefault();
    this.roam.push(THREE.MathUtils.clamp(-e.deltaY, -160, 160) * (this.move === "walk" ? 0.03 : 0.22));
  };

  private get atDoor() {
    const p = this.camera.position;
    return this.move === "walk" && Math.abs(p.x) < 10 && p.z > 15 && p.z < 28;
  }

  setSpin(v: number) {
    this.spin = v;
    this.autoRotate = v > 0.001;
    this.lastInteraction = -1e9;
  }

  setGlow(v: number) {
    this.bloom.strength = v;
  }

  setQuality(q: "high" | "balanced" | "fast") {
    this.qualityLocked = true;
    const dpr = window.devicePixelRatio;
    this.quality = q === "high" ? 2 : q === "balanced" ? 1 : 0;
    this.renderer.setPixelRatio(q === "high" ? Math.min(dpr, 1.75) : q === "balanced" ? Math.min(dpr, 1.25) : 1);
    this.bloom.enabled = q !== "fast";
    this.grade.uniforms.uGrain.value = q === "fast" ? 0 : 0.026;
    this.harbour.setMirror(q !== "fast");
    this.resize();
  }

  /** Lift the tower out of its city. */
  setIsolate(on: boolean) {
    this.surroundings.forEach((o) => (o.visible = !on));
  }

  /** A still of the current frame, for saving. */
  capture(): string {
    this.composer.render(0);
    return this.renderer.domElement.toDataURL("image/png");
  }

  resetView() {
    this.live = false;
    this.hourTo = DUSK;
    this.setGlow(0.3);
    this.setSpin(0.35);
    this.setIsolate(false);
    this.uniforms.uSelected.value = -1;
    this.focusFloor(null, false);
    this.flyTo(this.mode === "hero" ? this.heroPose() : this.explorePose(), 1.5);
  }

  setActive(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    if (!on) this.releaseKeys();
    if (on && this.ready) {
      this.lastTime = performance.now();
      this.frameCount = 0;
      this.loop();
    } else cancelAnimationFrame(this.frame);
  }

  // ---------------------------------------------------------------- input
  private pick(e: PointerEvent): Room | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.tower.hitboxes, false)[0];
    return hit ? (hit.object.userData.room as Room) : null;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.pointerDown && this.move !== "orbit") {
      this.roam.look(e.clientX - this.lastPointer.x, e.clientY - this.lastPointer.y, this.camera.fov);
      this.lastPointer = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.tween || this.pointerDown || e.pointerType === "touch") return;
    const room = this.pick(e);
    if (room !== this.hovered) this.setHovered(room);
    this.renderer.domElement.style.cursor = room ? "pointer" : "grab";
    const r = this.renderer.domElement.getBoundingClientRect();
    this.cb.onHover(room, e.clientX - r.left, e.clientY - r.top);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDown = true;
    this.downAt = { x: e.clientX, y: e.clientY };
    this.lastPointer = { x: e.clientX, y: e.clientY };
    // so keys go to the tower, not the last control that was used
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (this.move !== "orbit") this.renderer.domElement.setPointerCapture(e.pointerId);
    this.cb.onHover(null, 0, 0);
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointerDown = false;
    if (this.tween) return;
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) return;
    const room = this.pick(e);
    if (room) this.cb.onSelect(room);
  };

  private onPointerLeave = () => {
    this.pointerDown = false;
    this.setHovered(null);
    this.cb.onHover(null, 0, 0);
  };

  // ---------------------------------------------------------------- frame
  private loop = () => {
    if (this.disposed || !this.active) return;
    this.frame = requestAnimationFrame(this.loop);
    this.renderOnce();
  };

  private renderOnce() {
    const now = performance.now();
    const raw = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(raw, 0.05);
    const t = (this.elapsed += dt);
    shared.uTime.value = t;
    this.watchPerformance(raw);
    this.keepTime(Math.min(raw, 1), now);

    if (this.tween) {
      const tw = this.tween;
      // follow the clock, so moves take the same time on slow machines
      tw.t = Math.min(1, tw.t + Math.min(raw, 0.4) / tw.duration);
      const k = ease(tw.t);
      const L = THREE.MathUtils.lerp;
      this.applyPose({
        angle: L(tw.from.angle, tw.to.angle, k),
        radius: L(tw.from.radius, tw.to.radius, k),
        y: L(tw.from.y, tw.to.y, k),
        target: tw.from.target.clone().lerp(tw.to.target, k),
      });
      if (tw.t >= 1) {
        this.tween = null;
        this.lastInteraction = performance.now();
        this.applyMode();
        tw.onDone?.();
      }
    } else if (this.move !== "orbit") {
      this.roam.step(this.camera, Math.min(raw, 0.1), this.keys, this.move === "walk", QUAY);
      this.roam.ahead(this.camera.position, 40, this.controls.target);
    } else {
      this.camera.position.sub(this.sway);
      const right = Number(this.keys.has("ArrowRight")) - Number(this.keys.has("ArrowLeft"));
      const rise = Number(this.keys.has("ArrowUp")) - Number(this.keys.has("ArrowDown"));
      if (right || rise) {
        const p = this.currentPose();
        const go = Math.min(raw, 0.1);
        this.applyPose({ ...p, angle: p.angle + right * go * 0.8, y: THREE.MathUtils.clamp(p.y + rise * go * 45, 5, 260) });
        this.lastInteraction = now;
      }
      const idle = performance.now() - this.lastInteraction > 4000;
      this.controls.autoRotate = idle && this.autoRotate && !this.still && !this.hovered;
      // a slow drift in the hero, a full turn while exploring
      this.controls.autoRotateSpeed = this.mode === "hero" ? this.spin * 0.6 * Math.sin(t * 0.12) : this.spin;
      this.controls.update(dt);
      if (this.camera.position.y < 4) this.camera.position.y = 4;
      // the opening view leans gently toward the mouse
      const lean = this.mode === "hero" && !this.still && !this.pointerDown ? 1 : 0;
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const to = side.multiplyScalar(this.aim.x * 11 * lean);
      to.y -= this.aim.y * 4.5 * lean;
      this.sway.lerp(to, 1 - Math.exp(-2.4 * dt));
      if (this.sway.lengthSq() > 1e-5) {
        this.camera.position.add(this.sway);
        this.camera.lookAt(this.controls.target);
      }
    }

    const fov = this.tween ? this.tween.fov : FOV[this.move];
    if (Math.abs(fov - this.camera.fov) > 0.02) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-3.4 * dt));
      this.camera.updateProjectionMatrix();
    }

    const step = Math.min(1, dt * 7);
    this.uniforms.uHoverAmt.value += (this.hoverTarget - this.uniforms.uHoverAmt.value) * step;
    this.uniforms.uPick.value += (this.pickTo - this.uniforms.uPick.value) * step;
    this.uniforms.uFloorAmt.value += (this.floorTarget - this.uniforms.uFloorAmt.value) * step;

    const want = this.shiftTarget();
    if (Math.abs(want - this.shift) > 0.0005) {
      this.shift += (want - this.shift) * (1 - Math.exp(-3 * Math.min(raw, 0.5)));
      this.applyShift();
    }

    if (!this.still) {
      const travel = ROOF_Y - PODIUM_Y - 3;
      const phase = (Math.sin(t * 0.16) + 1) / 2;
      this.tower.lift.position.y = PODIUM_Y + 2 + ease(phase) * travel;
      this.traffic.update(dt);
      this.harbour.update(t);
      const blink = Math.pow(Math.max(0, Math.sin(t * 2.1)), 4);
      const red = (this.tower.beacons.material as THREE.MeshBasicMaterial).color;
      red.setRGB(0.5 + blink * 4, 0.05 + blink * 0.2, 0.03 + blink * 0.1);
    }

    this.grade.uniforms.uTime.value = t;

    if (this.cb.onTick && now - this.lastReport > 120) {
      this.lastReport = now;
      const d = this.camera.getWorldDirection(new THREE.Vector3());
      this.cb.onTick({
        hour: this.hour,
        height: this.camera.position.y,
        heading: (THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)) + 360) % 360,
        atDoor: this.atDoor,
      });
    }

    this.composer.render(dt);
  }

  /** Drops detail in two steps if the device cannot keep up. */
  private watchPerformance(dt: number) {
    if (++this.frameCount < 8 || this.quality === 0 || dt > 4 || this.qualityLocked || this.pointerDown) return;
    // very slow frames count for more, so weak machines settle quickly
    this.slowFrames = dt > 0.034 ? this.slowFrames + Math.min(12, dt / 0.034) : Math.max(0, this.slowFrames - 1);
    if (this.slowFrames < 60) return;
    this.slowFrames = 0;
    this.frameCount = 0;
    this.quality--;
    this.renderer.setPixelRatio(this.quality === 1 ? Math.min(1.25, window.devicePixelRatio) : 1);
    if (this.quality === 0) {
      this.bloom.enabled = false;
      this.harbour.setMirror(false);
    }
    this.resize();
  }

  // ---------------------------------------------------------------- framing
  /** Slides the picture sideways to leave room for the headline or the side panel. */
  private shiftTarget() {
    const w = this.container.clientWidth;
    if (w < 1024) return 0;
    if (this.tween?.onDone || this.move !== "orbit") return 0;
    return this.mode === "hero" ? -0.2 : Math.min(0.14, 200 / w);
  }

  private applyShift() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    // on phones the headline sits above the tower, or the level list below it
    const lift = !this.portrait ? 0 : this.mode === "hero" ? -0.2 : 0.12;
    this.camera.setViewOffset(w, h, this.shift * w, lift * h, w, h);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.harbour.resize(w, h);
    this.applyShift();
    if (this.mode === "hero") this.sway.set(0, 0, 0);
    if (this.mode === "hero" && !this.tween) this.applyPose(this.heroPose());
    if (this.ready) this.composer.render(0);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointerleave", this.onPointerLeave);
    el.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("pointermove", this.onAim);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.releaseKeys);
    lampMaterials.length = 0;
    this.harbour.dispose();
    this.probe?.target?.dispose();
    this.probe?.maker.dispose();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.uniforms.uRooms.value.dispose();
    this.rooms.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    el.remove();
  }
}

