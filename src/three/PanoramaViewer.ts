import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

interface Layer {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  fade: number;
  target: number;
}

export interface Marker {
  u: number;
  v: number;
  el: HTMLElement;
}

interface Look {
  fromAz: number;
  toAz: number;
  fromPol: number;
  toPol: number;
  t: number;
}

/** Sharper than the default blur when a photo is seen from close up. */
const FINE_SAMPLING = /* glsl */ `
  vec4 catmull(sampler2D t, vec2 uv) {
    vec2 size = vec2(textureSize(t, 0));
    vec2 p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
    vec2 t0 = (c - 1.0) / size, t3 = (c + 2.0) / size, t12 = (c + w2 / w12) / size;
    vec4 r = textureLod(t, vec2(t12.x, t0.y), 0.0) * w12.x * w0.y + textureLod(t, vec2(t0.x, t12.y), 0.0) * w0.x * w12.y
      + textureLod(t, t12, 0.0) * w12.x * w12.y + textureLod(t, vec2(t3.x, t12.y), 0.0) * w3.x * w12.y
      + textureLod(t, vec2(t12.x, t3.y), 0.0) * w12.x * w3.y;
    return max(r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
  }`;

/**
 * A photograph wrapped around the visitor. The image is shown as it was taken —
 * no tone mapping — with a slow drift, damped drag and marks fixed to the walls.
 */
export class PanoramaViewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private loader = new THREE.TextureLoader();
  private layers: Layer[] = [];
  private cache = new Map<string, THREE.Texture>();
  private markers: Marker[] = [];
  private frame = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private targetFov = 72;
  private exposure = 1;
  private look: Look | null = null;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private lastInteraction = 0;
  private autoRotate = true;
  private keys = new Set<string>();
  private glide = new THREE.Vector2();
  private dust!: THREE.Points;
  private projected = new THREE.Vector3();
  private forward = new THREE.Vector3();
  onLoaded?: () => void;

  constructor(private container: HTMLElement) {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cursor = "grab";

    this.camera = new THREE.PerspectiveCamera(88, w / h, 0.1, 1200);
    this.camera.position.set(0, 0, 0.1);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableZoom = false;
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = -0.3;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.22;
    this.controls.minPolarAngle = 0.42;
    this.controls.maxPolarAngle = Math.PI - 0.42;
    this.controls.addEventListener("start", () => {
      this.controls.autoRotate = false;
      this.look = null;
      this.lastInteraction = performance.now();
      this.renderer.domElement.style.cursor = "grabbing";
    });
    this.controls.addEventListener("end", () => {
      this.lastInteraction = performance.now();
      this.renderer.domElement.style.cursor = "grab";
    });

    this.renderer.domElement.addEventListener("wheel", this.onWheel, { passive: false });
    this.buildDust();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.animate();
  }

  private buildDust() {
    const n = 110;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 6 + Math.random() * 26;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.55;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, "rgba(255,238,206,1)");
    grd.addColorStop(1, "rgba(255,238,206,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.22,
        map: new THREE.CanvasTexture(c),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dust.renderOrder = 100;
    this.scene.add(this.dust);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoom(e.deltaY * 0.035);
  };

  /** Arrow keys or WASD turn the visitor's head. */
  press(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  releaseKeys() {
    this.keys.clear();
  }

  zoom(delta: number) {
    this.targetFov = THREE.MathUtils.clamp(this.targetFov + delta, 34, 92);
    this.lastInteraction = performance.now();
  }

  /** Turns the lamps up or down in the room. */
  setExposure(v: number) {
    this.exposure = v;
    this.layers.forEach((l) => l.mesh.material.color.setScalar(v));
  }

  setAutoRotate(on: boolean) {
    this.autoRotate = on;
    this.controls.autoRotate = on;
    this.lastInteraction = on ? -1e9 : performance.now();
  }

  setMarkers(markers: Marker[]) {
    this.markers = markers;
  }

  /** Turns the visitor toward a point in the image. */
  lookAt(u: number, v: number) {
    const top = this.layers[this.layers.length - 1];
    if (!top) return;
    const theta = v * Math.PI;
    const phi = u * Math.PI * 2;
    // the direction the sphere puts this texel in, before its own rotation
    const local = new THREE.Vector3(Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), top.mesh.rotation.y);
    const toAz = Math.atan2(-local.x, -local.z);
    const toPol = Math.acos(THREE.MathUtils.clamp(-local.y, -1, 1));
    const fromAz = this.controls.getAzimuthalAngle();
    let d = toAz - fromAz;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.controls.autoRotate = false;
    this.lastInteraction = performance.now();
    this.look = {
      fromAz,
      toAz: fromAz + d,
      fromPol: this.controls.getPolarAngle(),
      toPol: THREE.MathUtils.clamp(toPol, this.controls.minPolarAngle, this.controls.maxPolarAngle),
      t: 0,
    };
    this.targetFov = Math.min(this.targetFov, 66);
  }

  load(url: string, facing = 0.5) {
    const apply = (tex: THREE.Texture) => {
      if (this.disposed) return;
      const radius = 600 - this.layers.length * 6;
      const geo = new THREE.SphereGeometry(radius, 72, 40);
      geo.scale(-1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
      mat.color.setScalar(this.exposure);
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", `#include <common>\n${FINE_SAMPLING}`)
          .replace(
            "#include <map_fragment>",
            `vec4 fine = catmull(map, vMapUv);
             float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
             fine.rgb = max(fine.rgb * (1.0 + g * 0.035), 0.0);
             diffuseColor *= fine;`,
          );
      };
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = facing * Math.PI * 2 + Math.PI / 2 + this.controls.getAzimuthalAngle();
      mesh.renderOrder = this.layers.length;
      this.layers.forEach((l) => (l.target = 0));
      this.layers.push({ mesh, fade: 0, target: 1 });
      this.scene.add(mesh);
      // the small settle of stepping through a doorway
      this.camera.fov = 88;
      this.targetFov = 72;
      this.camera.updateProjectionMatrix();
      this.onLoaded?.();
    };
    const cached = this.cache.get(url);
    if (cached) return apply(cached);
    this.loader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      this.cache.set(url, tex);
      apply(tex);
    });
  }

  private animate = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const t = (this.elapsed += dt);

    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i];
      l.fade += (l.target - l.fade) * Math.min(1, dt * 2.6);
      l.mesh.material.opacity = l.fade;
      if (l.target === 0 && l.fade < 0.01) {
        this.scene.remove(l.mesh);
        l.mesh.geometry.dispose();
        l.mesh.material.dispose();
        this.layers.splice(i, 1);
      }
    }
    this.layers.forEach((l, i) => (l.mesh.renderOrder = i));

    if (this.look) {
      this.look.t = Math.min(1, this.look.t + dt / 1.15);
      const k = 1 - Math.pow(1 - this.look.t, 3);
      const az = THREE.MathUtils.lerp(this.look.fromAz, this.look.toAz, k);
      const pol = THREE.MathUtils.lerp(this.look.fromPol, this.look.toPol, k);
      this.camera.position.setFromSphericalCoords(0.1, pol, az);
      if (this.look.t >= 1) this.look = null;
    }

    const on = (...c: string[]) => (c.some((k) => this.keys.has(k)) ? 1 : 0);
    const turn = on("ArrowLeft", "KeyA") - on("ArrowRight", "KeyD");
    const tilt = on("ArrowUp", "KeyW") - on("ArrowDown", "KeyS");
    const ease = 1 - Math.exp(-7 * dt);
    this.glide.x += (turn * 1.05 - this.glide.x) * ease;
    this.glide.y += (tilt * 0.75 - this.glide.y) * ease;
    if (turn || tilt) {
      this.look = null;
      this.controls.autoRotate = false;
      this.lastInteraction = now;
    }
    if (this.glide.lengthSq() > 1e-5) {
      const pol = THREE.MathUtils.clamp(
        this.controls.getPolarAngle() + this.glide.y * dt,
        this.controls.minPolarAngle,
        this.controls.maxPolarAngle,
      );
      this.camera.position.setFromSphericalCoords(0.1, pol, this.controls.getAzimuthalAngle() + this.glide.x * dt);
    }

    if (Math.abs(this.camera.fov - this.targetFov) > 0.01) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 2.4);
      this.camera.updateProjectionMatrix();
      this.controls.rotateSpeed = -0.3 * (this.camera.fov / 72);
    }

    if (this.autoRotate && !this.controls.autoRotate && !this.look && now - this.lastInteraction > 5000) {
      this.controls.autoRotate = true;
    }

    this.dust.rotation.y = t * 0.008;
    this.dust.position.y = Math.sin(t * 0.25) * 0.4;

    this.controls.update();
    this.placeMarkers();
    this.renderer.render(this.scene, this.camera);
  };

  /** Pins the marks to the walls without going through React each frame. */
  private placeMarkers() {
    const top = this.layers[this.layers.length - 1];
    if (!top || !this.markers.length) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.getWorldDirection(this.forward);
    for (const m of this.markers) {
      const theta = m.v * Math.PI;
      const phi = m.u * Math.PI * 2;
      this.projected.set(Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
      this.projected.applyAxisAngle(new THREE.Vector3(0, 1, 0), top.mesh.rotation.y);
      const facing = this.projected.dot(this.forward);
      if (facing < 0.2) {
        m.el.style.opacity = "0";
        m.el.style.pointerEvents = "none";
        continue;
      }
      this.projected.multiplyScalar(50).project(this.camera);
      const x = (this.projected.x * 0.5 + 0.5) * w;
      const y = (-this.projected.y * 0.5 + 0.5) * h;
      m.el.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const edge = Math.min(1, (facing - 0.2) / 0.25);
      m.el.style.opacity = (top.fade * edge).toFixed(2);
      m.el.style.pointerEvents = "auto";
    }
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener("wheel", this.onWheel);
    this.controls.dispose();
    this.layers.forEach((l) => {
      l.mesh.geometry.dispose();
      l.mesh.material.dispose();
    });
    this.cache.forEach((t) => t.dispose());
    this.dust.geometry.dispose();
    (this.dust.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
