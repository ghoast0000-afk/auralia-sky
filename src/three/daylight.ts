import * as THREE from "three";

export const SUNRISE = 6.5;
export const SUNSET = 19.5;
/** The light the tower is shown in by default: sun on the horizon, lamps just lit. */
export const DUSK = 19.4;

/** Hour of the day on the visitor's own clock, 0 to 24. */
export function localHour(d = new Date()): number {
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

export function clockText(hour: number): string {
  const total = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function phaseOf(hour: number): string {
  if (hour < 5.5 || hour >= 21.5) return "Night";
  if (hour < 7.5) return "Sunrise";
  if (hour < 11.5) return "Morning";
  if (hour < 14.5) return "Midday";
  if (hour < 18) return "Afternoon";
  if (hour < 19.6) return "Sunset";
  return "Blue hour";
}

export interface Daylight {
  /** 0 = sunset sky, 1 = full daytime sky. */
  day: number;
  /** 0 = sun still up, 1 = deep night. */
  night: number;
  /** Share of guest rooms with their lights on. */
  lit: number;
  /** Strength of street lamps, signs and city windows. */
  lamps: number;
  /** Direction the sky photographs are turned toward. */
  sun: THREE.Vector3;
  /** Whichever of sun or moon is casting shadows. */
  key: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  fill: number;
  environment: number;
  exposure: number;
}

const S = THREE.MathUtils.smoothstep;
const L = THREE.MathUtils.lerp;
const LOW = new THREE.Color("#ffae6e");
const HIGH = new THREE.Color("#fff0dc");
const MOON = new THREE.Color("#9db4ff");
const MOON_DIR = new THREE.Vector3(0.55, 0.62, 0.56).normalize();

/** How busy the lights in the rooms are through the day. */
const LIT: [number, number][] = [
  [0, 0.42],
  [2, 0.2],
  [5, 0.16],
  [7, 0.5],
  [9, 0.28],
  [13, 0.2],
  [17, 0.36],
  [19.2, 0.95],
  [21.5, 0.95],
  [23, 0.66],
  [24, 0.42],
];

export function daylightAt(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24;
  const arc = (h - SUNRISE) / (SUNSET - SUNRISE);
  // the arc carries on under the horizon so twilight is smooth
  const elevation = Math.sin(Math.PI * THREE.MathUtils.clamp(arc, -0.25, 1.25)) * 56;
  // rises over the river, sets behind the tower
  const az = Math.PI * (h < 1.5 ? 1.12 : THREE.MathUtils.clamp(arc, -0.12, 1.12)) - 0.12;
  const at = (deg: number) => {
    const e = THREE.MathUtils.degToRad(deg);
    return new THREE.Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
  };

  const day = S(elevation, 5, 20);
  const night = 1 - S(elevation, -16, 0.6);
  const up = elevation > -2.5;

  let lit = LIT[0][1];
  for (let i = 1; i < LIT.length; i++)
    if (h <= LIT[i][0]) {
      const [a, va] = LIT[i - 1];
      const [b, vb] = LIT[i];
      lit = L(va, vb, (h - a) / (b - a));
      break;
    }

  return {
    day,
    night,
    lit,
    lamps: L(L(1, 1.4, night), 0.02, S(elevation, 3, 15)),
    sun: at(Math.max(elevation, 2)),
    key: up ? at(Math.max(elevation, 5)) : MOON_DIR.clone(),
    keyColor: up ? LOW.clone().lerp(HIGH, S(elevation, 3, 28)) : MOON.clone(),
    keyIntensity: up ? L(1.6, 4.0, S(elevation, 4, 30)) * S(elevation, -2.5, 3) : 0.22 * S(-elevation, 2.5, 9),
    fill: L(L(0.42, 0.14, night), 0.55, day),
    environment: L(L(1.3, 0.75, night), 1.15, day),
    exposure: L(1.12, 1.42, day),
  };
}
