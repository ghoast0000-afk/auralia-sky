import * as THREE from "three";

export type MoveMode = "orbit" | "fly" | "walk";

/** Footprint of something solid, in metres. */
export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: number;
}

export const EYE = 1.7;
/** Keys that move the visitor, by physical position so any keyboard layout works. */
export const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"];
export const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** First-person movement: keys to move, drag to look, with weight and collisions. */
export class Roam {
  yaw = 0;
  pitch = 0;
  private yawTo = 0;
  private pitchTo = 0;
  private velocity = new THREE.Vector3();
  private want = new THREE.Vector3();
  private forward = new THREE.Vector3();
  private stride = 0;

  constructor(private solids: Solid[]) {}

  begin(camera: THREE.Camera) {
    camera.getWorldDirection(this.forward);
    this.yaw = this.yawTo = Math.atan2(this.forward.x, this.forward.z);
    this.pitch = this.pitchTo = Math.asin(THREE.MathUtils.clamp(this.forward.y, -1, 1));
    this.velocity.set(0, 0, 0);
  }

  /** Dragging pulls the view along with the pointer. */
  look(dx: number, dy: number, fov: number) {
    const k = 0.0021 * (fov / 50);
    this.yawTo += dx * k;
    this.pitchTo = THREE.MathUtils.clamp(this.pitchTo + dy * k, -1.35, 1.35);
  }

  /** A push from the scroll wheel. */
  push(amount: number) {
    this.velocity.addScaledVector(this.forward, amount);
  }

  private blocked(x: number, y: number, z: number, pad: number) {
    for (const s of this.solids)
      if (y < s.top + pad && x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad) return true;
    return false;
  }

  step(camera: THREE.PerspectiveCamera, dt: number, keys: Set<string>, walk: boolean, shoreline: number) {
    const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
    const turn = on("ArrowLeft") - on("ArrowRight");
    this.yawTo += turn * dt * 1.5;

    const ease = damp(14, dt);
    this.yaw += (this.yawTo - this.yaw) * ease;
    this.pitch += (this.pitchTo - this.pitch) * ease;
    const cp = Math.cos(this.pitch);
    this.forward.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);

    const fast = on("ShiftLeft", "ShiftRight");
    const ahead = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown");
    const side = on("KeyD") - on("KeyA");
    const lift = on("KeyE", "Space") - on("KeyQ");
    const speed = walk ? (fast ? 13 : 5) : fast ? 85 : 30;

    this.want.set(-Math.cos(this.yaw) * side, 0, Math.sin(this.yaw) * side);
    if (walk) this.want.add(new THREE.Vector3(Math.sin(this.yaw) * ahead, 0, Math.cos(this.yaw) * ahead));
    else this.want.addScaledVector(this.forward, ahead).add(new THREE.Vector3(0, lift, 0));
    if (this.want.lengthSq() > 1) this.want.normalize();
    this.want.multiplyScalar(speed);
    this.velocity.lerp(this.want, damp(walk ? 9 : 3.6, dt));
    if (walk) this.velocity.y = 0;

    // slide along walls: each axis is tested on its own
    const p = camera.position;
    const pad = walk ? 0.5 : 1.6;
    const stuck = this.blocked(p.x, p.y, p.z, pad);
    const nx = THREE.MathUtils.clamp(p.x + this.velocity.x * dt, -620, 620);
    if (stuck || !this.blocked(nx, p.y, p.z, pad)) p.x = nx;
    else this.velocity.x = 0;
    const nz = THREE.MathUtils.clamp(p.z + this.velocity.z * dt, -620, walk ? shoreline - 1 : 620);
    if (stuck || !this.blocked(p.x, p.y, nz, pad)) p.z = nz;
    else this.velocity.z = 0;

    if (walk) {
      // a trace of footfall, so walking does not feel like sliding
      const pace = Math.hypot(this.velocity.x, this.velocity.z);
      this.stride += pace * dt;
      p.y = EYE + Math.sin(this.stride * 3.9) * 0.028 * Math.min(1, pace / 4);
    } else {
      const ny = THREE.MathUtils.clamp(p.y + this.velocity.y * dt, p.z > shoreline ? 1.2 : EYE, 330);
      if (stuck || !this.blocked(p.x, ny, p.z, pad)) p.y = ny;
      else this.velocity.y = 0;
    }

    camera.lookAt(p.x + this.forward.x, p.y + this.forward.y, p.z + this.forward.z);
  }

  /** A point ahead of the visitor, used when handing back to the orbit camera. */
  ahead(from: THREE.Vector3, distance: number, out: THREE.Vector3) {
    return out.copy(from).addScaledVector(this.forward, distance);
  }
}
