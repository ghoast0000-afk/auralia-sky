import * as THREE from "three";
import duskUrl from "../assets/sky-dusk.jpg";
import dayUrl from "../assets/sky-day.jpg";
import { ROOM_TYPES, TYPE_ORDER } from "../data/hotel";

/** Where the sun sits across each sky photograph, so the sky can be turned to match the light. */
const SUN_U = { dusk: 0.643, day: 0.5917 };
/** The sky photo covers straight up down to just below the horizon. */
const SKY_SPAN_DEG = 93.6;

export const shared = {
  uSky: { value: null as THREE.Texture | null },
  uTime: { value: 0 },
  uSkyDay: { value: null as THREE.Texture | null },
  /** 0 = last light, 1 = deep night. */
  uNight: { value: 0.62 },
  /** 0 = sunset sky, 1 = daytime sky. */
  uDay: { value: 0 },
  /** How far each sky photo is turned: dusk, day. */
  uTurn: { value: new THREE.Vector2() },
  /** Share of rooms with a light on. */
  uLit: { value: 0.7 },
  /** Strength of street lamps and city windows. */
  uLamp: { value: 1 },
  /** Direction and colour of the sun or moon. */
  uKey: { value: new THREE.Vector3(0, 1, 0) },
  uKeyColor: { value: new THREE.Color() },
};

/** Turns both skies so their suns sit where the light comes from. */
export function turnSky(sun: THREE.Vector3) {
  const a = Math.atan2(sun.z, sun.x) / (Math.PI * 2);
  shared.uTurn.value.set(SUN_U.dusk - a, SUN_U.day - a);
}

/** Things that glow by themselves and must fade out by day. */
export const lampMaterials: { material: THREE.MeshBasicMaterial; base: THREE.Color; day: number }[] = [];
export function lampMaterial(r: number, g: number, b: number, day = 0.12) {
  const base = new THREE.Color(r, g, b);
  const material = new THREE.MeshBasicMaterial({ color: base.clone() });
  lampMaterials.push({ material, base, day });
  return material;
}

export const SKY_GLSL = /* glsl */ `
  uniform sampler2D uSky;
  uniform sampler2D uSkyDay;
  uniform float uNight, uDay, uLit, uLamp;
  uniform vec2 uTurn;
  vec3 skySample(vec3 dir, float lod) {
    float a = atan(dir.z, dir.x) / 6.2831853;
    float e = degrees(asin(clamp(dir.y, -1.0, 1.0)));
    float v = 1.0 - (90.0 - e) / ${SKY_SPAN_DEG.toFixed(2)};
    vec3 c = textureLod(uSky, vec2(a + uTurn.x, clamp(v, 0.004, 0.998)), lod).rgb;
    // grade the photo later into dusk: slate overhead, embers along the horizon
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(c, l * vec3(0.90, 0.97, 1.12), 0.62);
    c *= mix(vec3(1.18, 0.90, 0.62), vec3(0.42, 0.47, 0.58), smoothstep(-2.0, 34.0, e));
    c *= 0.62 * mix(1.0, 0.20, uNight);
    c = mix(c, c * vec3(0.62, 0.78, 1.30), uNight * 0.7);
    if (uDay > 0.001) {
      vec3 d = textureLod(uSkyDay, vec2(a + uTurn.y, clamp(v, 0.004, 0.998)), lod).rgb;
      c = mix(c, d * vec3(0.92, 0.93, 0.93) * 0.86 + dot(d, vec3(0.3, 0.55, 0.15)) * 0.10, uDay);
    }
    return c;
  }
  vec3 skyHaze(vec3 dir) {
    vec3 c = skySample(normalize(vec3(dir.x, 0.05 * length(dir.xz), dir.z)), 6.5);
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    // dusk haze: keep the brightness of the sky, lean the hue toward brass and slate
    vec3 tint = mix(vec3(0.86, 0.90, 1.06), vec3(1.22, 0.94, 0.70), smoothstep(0.05, 0.30, l));
    return mix(mix(c, l * tint, 0.8) * 0.66, c * 0.94, uDay);
  }
`;

export const HASH_GLSL = /* glsl */ `
  float hash1(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
  float hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
`;

export async function loadSky(): Promise<void> {
  const loader = new THREE.TextureLoader();
  const [dusk, day] = await Promise.all([loader.loadAsync(duskUrl), loader.loadAsync(dayUrl)]);
  for (const t of [dusk, day]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }
  shared.uSky.value = dusk;
  shared.uSkyDay.value = day;
}

export function makeSkyDome(radius: number) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: shared,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec3 uKey; ${SKY_GLSL}${HASH_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skySample(d, 0.0);
        c = mix(skyHaze(d), c, smoothstep(-0.01, 0.07, d.y));
        // stars and a moon once the light has gone
        float dark = smoothstep(0.55, 1.0, uNight) * smoothstep(0.03, 0.3, d.y);
        if (dark > 0.001) {
          vec2 g = vec2(atan(d.z, d.x) * 150.0, asin(d.y) * 150.0);
          vec2 id = floor(g);
          float s = hash2(id + 400.0);
          vec2 q = fract(g) - 0.5 - (vec2(hash2(id + 431.0), hash2(id + 479.0)) - 0.5) * 0.6;
          float star = step(0.965, s) * exp(-dot(q, q) * 60.0) * (0.35 + 0.65 * hash2(id + 523.0));
          c += vec3(0.80, 0.88, 1.0) * star * dark * 0.9;
          float m = dot(d, uKey);
          c += vec3(0.95, 0.96, 1.0) * dark * (smoothstep(0.99986, 0.99990, m) * 1.6 + pow(max(m, 0.0), 900.0) * 0.10);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), mat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

interface PatchOptions {
  uniforms?: Record<string, THREE.IUniform>;
  vertexPars?: string;
  vertexMain?: string;
  fragmentPars?: string;
  /** Runs once the base colour is known. */
  color?: string;
  /** Runs once the surface normal is known. */
  normal?: string;
  /** May add to totalEmissiveRadiance. */
  emissive?: string;
  /** Ignore glints from nearby lamps, which bloom into flares on flat glass. */
  noGlints?: boolean;
  /** Dissolve into the horizon with distance. */
  haze?: boolean;
}

/** Extends a built-in PBR material while keeping three's lighting, shadows and reflections. */
export function patch<T extends THREE.Material>(mat: T, key: string, o: PatchOptions): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWP;\n${o.vertexPars ?? ""}`)
      .replace(
        "#include <project_vertex>",
        /* glsl */ `#include <project_vertex>
        vec4 wpos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpos = instanceMatrix * wpos;
        #endif
        vWP = (modelMatrix * wpos).xyz;
        ${o.vertexMain ?? ""}`,
      );
    let f = s.fragmentShader.replace(
      "#include <common>",
      `#include <common>\nvarying vec3 vWP;\nuniform float uTime;\n${SKY_GLSL}${HASH_GLSL}${o.fragmentPars ?? ""}`,
    );
    if (o.color) f = f.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${o.color}`);
    if (o.normal) f = f.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${o.normal}`);
    if (o.emissive)
      f = f.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${o.emissive}`);
    if (o.noGlints)
      f = f.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3(0.0);`);
    if (o.haze)
      f = f.replace(
        "#include <opaque_fragment>",
        /* glsl */ `#include <opaque_fragment>
        {
          vec3 toP = vWP - cameraPosition;
          float hd = length(toP);
          float hz = 1.0 - exp(-pow(hd * 0.00098, 1.55));
          hz *= mix(1.0, 0.72, smoothstep(0.0, 160.0, vWP.y));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyHaze(toP / hd), hz);
        }`,
      );
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ---------------------------------------------------------------- room interiors

const PANO_W = 1536;
const PANO_H = 768;

/** All room panoramas in one texture array, so each window can show its own room. */
export function makeInteriorTexture(onReady: () => void): THREE.DataArrayTexture {
  const n = TYPE_ORDER.length;
  const data = new Uint8Array(PANO_W * PANO_H * 4 * n);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 120;
    data[i + 1] = 92;
    data[i + 2] = 64;
    data[i + 3] = 255;
  }
  const tex = new THREE.DataArrayTexture(data, PANO_W, PANO_H, n);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  const canvas = document.createElement("canvas");
  canvas.width = PANO_W;
  canvas.height = PANO_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  Promise.all(
    TYPE_ORDER.map(async (id, layer) => {
      const img = new Image();
      img.src = ROOM_TYPES[id].pano;
      await img.decode();
      ctx.save();
      ctx.translate(0, PANO_H);
      ctx.scale(1, -1);
      ctx.drawImage(img, 0, 0, PANO_W, PANO_H);
      ctx.restore();
      data.set(ctx.getImageData(0, 0, PANO_W, PANO_H).data, layer * PANO_W * PANO_H * 4);
    }),
  )
    .then(() => {
      tex.needsUpdate = true;
    })
    .catch(() => undefined)
    .finally(onReady);
  return tex;
}

export interface FacadeUniforms {
  [k: string]: THREE.IUniform;
  uRooms: THREE.IUniform<THREE.DataArrayTexture>;
  uHover: THREE.IUniform<number>;
  uHoverAmt: THREE.IUniform<number>;
  uSelected: THREE.IUniform<number>;
  uFloor: THREE.IUniform<number>;
  uFloorAmt: THREE.IUniform<number>;
  /** One texel per room: red = who is in, green = free for the chosen dates. */
  uState: THREE.IUniform<THREE.DataTexture>;
  /** 1 while the tower is showing free rooms. */
  uPick: THREE.IUniform<number>;
}

/**
 * Curtain wall. Each pane is reflective glass; behind it a ray is traced into a
 * box-shaped room and shaded from that room's own panorama, so interiors shift
 * with correct parallax as the camera moves.
 */
export function makeFacadeMaterial(uniforms: FacadeUniforms) {
  const facing = TYPE_ORDER.map((t) => (ROOM_TYPES[t].facing - 0.5).toFixed(3)).join(", ");
  const mat = new THREE.MeshPhysicalMaterial({
    color: "#10151a",
    roughness: 0.03,
    metalness: 0,
    ior: 2.33,
    envMapIntensity: 2.3,
  });
  return patch(mat, "facade", {
    uniforms,
    noGlints: true,
    vertexPars: /* glsl */ `
      attribute vec3 aTangent; attribute vec4 aDim; attribute vec4 aInfo; attribute vec2 aMetres;
      varying vec3 vT; varying vec3 vNW; varying vec2 vM; flat varying vec4 vDim; flat varying vec4 vInfo;`,
    vertexMain: `vT = aTangent; vNW = normal; vM = aMetres; vDim = aDim; vInfo = aInfo;`,
    fragmentPars: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uRooms;
      uniform float uHover, uHoverAmt, uSelected, uFloor, uFloorAmt, uPick;
      uniform sampler2D uState;
      varying vec3 vT; varying vec3 vNW; varying vec2 vM; flat varying vec4 vDim; flat varying vec4 vInfo;
      const float FACING[${TYPE_ORDER.length}] = float[](${facing});

      // vDim: cell width, floor height, room depth, facade width · vInfo: room, type, floor, public
      vec3 interior(out float lit, out float offer) {
        float cw = vDim.x, H = vDim.y - 0.45, D = vDim.z;
        float cell = floor(vM.x / cw);
        vec3 V = normalize(vWP - cameraPosition);
        vec3 d = vec3(dot(V, vT), V.y, max(-dot(V, vNW), 0.03));
        d.x = abs(d.x) < 1e-4 ? 1e-4 : d.x;
        d.y = abs(d.y) < 1e-4 ? 1e-4 : d.y;
        vec3 p = vec3(vM.x - cell * cw, vM.y, 0.0);
        float tx = ((d.x > 0.0 ? cw : 0.0) - p.x) / d.x;
        float ty = ((d.y > 0.0 ? H : 0.0) - p.y) / d.y;
        float tz = D / d.z;
        float t = min(tx, min(ty, tz));
        vec3 h = p + d * t;
        vec3 rel = h - vec3(cw * 0.5, min(1.7, H * 0.45), D * 0.4);
        vec3 rd = normalize(rel);
        int ty_ = int(vInfo.y + 0.5);
        float seed = hash1(vInfo.x + cell * 0.37);
        float u = 0.5 + atan(rd.x, rd.z) / 6.2831853 + FACING[ty_] + (vInfo.w > 0.5 ? cell * 0.31 : 0.0);
        float v = 0.5 + asin(clamp(rd.y, -1.0, 1.0)) / 3.1415927;
        float dist = length(vWP - cameraPosition) + t;
        float lod = clamp(log2(dist * 0.040), 0.0, 5.0);
        vec3 c = textureLod(uRooms, vec3(u, v, float(ty_)), lod).rgb;
        c *= mix(1.12, 0.62, clamp(h.z / D, 0.0, 1.0));
        // the guest rooms are photographed dark; lift them to how they read from outside
        if (ty_ > 2) c = c * 1.9 + vec3(0.040, 0.025, 0.012);
        // the photos include other windows; seen from outside those should stay dark
        if (ty_ != 2) c = mix(c, vec3(0.105, 0.074, 0.046) * (0.7 + dot(c, vec3(0.4))), smoothstep(0.8, 1.15, c.b / (c.r + 0.01)) * 0.93);
        else c *= mix(1.0, 0.5, smoothstep(0.35, 0.8, c.b));
        // from below you mostly see ceiling: plain plaster with a few downlights
        float overhead = step(H - 0.01, h.y);
        vec2 grid = fract(h.xz / vec2(cw / 3.0, 2.6)) - 0.5;
        float down = exp(-dot(grid, grid) * 220.0) + 0.35 * exp(-dot(grid, grid) * 16.0);
        down = mix(down, 0.12, smoothstep(90.0, 260.0, dist));
        vec3 plaster = vec3(0.34, 0.235, 0.135) * mix(1.0, 0.6, h.z / D) + vec3(1.5, 1.05, 0.6) * down;
        c = mix(c, plaster, overhead * 0.88);

        // guests come and go: each room rethinks its lights every minute or so
        float epoch = floor(uTime / 55.0 + hash1(vInfo.x * 5.1 + 2.0));
        float roomSeed = hash1(vInfo.x * 1.7 + 3.1 + epoch * 0.618);
// the front desk decides which rooms have somebody in them
        vec4 desk = texelFetch(uState, ivec2(int(vInfo.x + 0.5), 0), 0);
        // empty rooms that have been made ready often have their evening lamps left on
        float odds = desk.r > 0.4 ? uLit : desk.r > 0.1 ? uLit * 0.62 * (1.0 - uDay) : 0.0;
        float home = desk.r > 0.9 ? 1.05 : (roomSeed < odds ? mix(0.55, 1.1, hash1(vInfo.x + 9.2)) * mix(1.12, 0.6, uDay) : 0.09);
        lit = vInfo.w > 0.5 ? 1.0 : home;
        offer = vInfo.y > 2.5 && vInfo.y < 5.5 ? desk.g : 0.0;
        lit = mix(lit, offer > 0.5 ? 1.25 : 0.05, uPick * (vInfo.y > 2.5 && vInfo.y < 5.5 ? 1.0 : 0.0));
        if (vInfo.w > 0.5) lit *= mix(1.0, 0.62, uDay);
        vec3 warm = mix(vec3(1.0, 0.86, 0.70), vec3(1.0, 0.96, 0.92), seed);
        c *= warm;

        // drapes: stacked at the edges, or sheers drawn across in some rooms
        if (vInfo.w < 0.5) {
          float edge = min(p.x, cw - p.x);
          float drawn = hash1(vInfo.x * 2.3 + 1.0);
          float reach = drawn > 0.80 ? cw : 0.45 + 0.7 * drawn;
          float cover = 1.0 - smoothstep(reach - 0.03, reach + 0.03, edge);
          float folds = 0.72 + 0.28 * sin(p.x * 19.0 + sin(p.x * 5.0));
          folds = mix(folds, 0.72, smoothstep(90.0, 220.0, dist));
          vec3 cloth = vec3(0.40, 0.285, 0.185) * folds * mix(0.8, 1.15, p.y / H);
          c = mix(c, cloth, cover * (drawn > 0.80 ? 0.80 : 0.94));
        }
        return c;
      }`,
    color: /* glsl */ `
      float spandrel = max(step(vDim.y - 0.45, vM.y), step(vM.y, 0.06));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.034, 0.040), spandrel);
      roughnessFactor = mix(roughnessFactor, 0.32, spandrel);`,
    normal: /* glsl */ `
      {
        // no two panes of real glass sit perfectly flat
        vec2 pane = vec2(floor(vM.x / 1.75) + vInfo.x * 13.0, vInfo.z);
        vec2 tilt = (vec2(hash2(pane + 3.0), hash2(pane + 71.0)) - 0.5) * 0.016;
        vec2 bow = (vec2(fract(vM.x / 1.75), vM.y / vDim.y) - 0.5) * vec2(0.012, 0.016);
        vec2 k = (tilt + bow) * (1.0 - spandrel);
        normal = normalize(normal + (viewMatrix * vec4(vT, 0.0)).xyz * k.x + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * k.y);
      }`,
    emissive: /* glsl */ `
      {
        float lit, offer;
        vec3 room = interior(lit, offer);
        float isHover = (abs(vInfo.x - uHover) < 0.5 ? 1.0 : 0.0) * uHoverAmt;
        float isSel = abs(vInfo.x - uSelected) < 0.5 ? 1.0 : 0.0;
        float hot = max(isHover, isSel);
        float onFloor = abs(vInfo.z - uFloor) < 0.5 ? 1.0 : 0.0;
        lit = mix(lit, onFloor > 0.5 ? max(lit, 0.95) : lit * 0.4, uFloorAmt);
        lit = mix(lit, 1.7, hot);
        vec3 e = room * lit * 1.15;
        // selected room gets a lit frame just inside the mullions
        float bx = min(vM.x, vDim.w - vM.x);
        float by = min(vM.y - 0.06, vDim.y - 0.45 - vM.y);
        float line = 1.0 - smoothstep(0.10, 0.20, min(bx, by));
        e += vec3(1.0, 0.66, 0.32) * line * max(hot * 2.4, uPick * step(0.5, offer) * 1.1);
        totalEmissiveRadiance += e * (1.0 - spandrel) * 0.9;
      }`,
  });
}

// ---------------------------------------------------------------- stone and city

export function makeStoneMaterial(color: string, key: string, panel: [number, number] = [1.6, 0.9]) {
  return patch(new THREE.MeshStandardMaterial({ color, roughness: 0.78 }), `stone-${key}`, {
    vertexPars: `varying vec3 vNW;`,
    vertexMain: `vNW = normalize(mat3(modelMatrix) * normal);`,
    fragmentPars: `varying vec3 vNW;`,
    color: /* glsl */ `
      {
        vec3 an = abs(vNW);
        vec2 q = an.y > 0.6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
        vec2 size = vec2(${panel[0].toFixed(2)}, ${panel[1].toFixed(2)});
        float row = floor(q.y / size.y);
        q.x += mod(row, 2.0) * size.x * 0.5;
        vec2 id = vec2(floor(q.x / size.x), row);
        vec2 g = abs(fract(q / size) - 0.5) * size;
        vec2 w = fwidth(q) + 0.012;
        vec2 e = smoothstep(size * 0.5 - w, size * 0.5, g);
        float fade = 1.0 - smoothstep(0.15, 0.7, max(w.x, w.y));
        diffuseColor.rgb *= 1.0 - 0.42 * max(e.x, e.y) * fade;
        diffuseColor.rgb *= 0.93 + 0.14 * hash2(id + 40.0) * mix(0.5, 1.0, fade);
      }`,
  });
}

export function makeCityMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75 }), "city", {
    vertexPars: `attribute vec4 aSeed; varying vec3 vL; varying vec3 vNL; flat varying vec4 vSeed; flat varying vec3 vSize;`,
    vertexMain: /* glsl */ `
      vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vL = (position + vec3(0.5, 0.5, 0.5)) * vSize; vNL = normal; vSeed = aSeed;`,
    fragmentPars: /* glsl */ `
      varying vec3 vL; varying vec3 vNL; flat varying vec4 vSeed; flat varying vec3 vSize;
      float gGlass; vec2 gId; float gFade; float gWall;`,
    color: /* glsl */ `
      {
        gWall = step(abs(vNL.y), 0.5);
        vec2 q = vec2(abs(vNL.x) > 0.5 ? vL.z : vL.x, vL.y);
        vec2 pitch = vec2(mix(1.5, 2.7, vSeed.y), mix(3.1, 3.6, vSeed.z));
        vec2 f = fract(q / pitch);
        gId = floor(q / pitch) + floor(vSeed.xy * 91.0) + floor(vNL.xz + 0.5) * 17.0;
        float glassy = step(0.62, vSeed.w);
        vec2 margin = vSeed.w > 0.42 && vSeed.w < 0.62 ? vec2(0.0, 0.27) : mix(vec2(0.25, 0.22), vec2(0.05, 0.12), glassy);
        vec2 w = fwidth(q / pitch);
        vec2 win = smoothstep(margin - w, margin + w, f) * (1.0 - smoothstep(1.0 - margin - w, 1.0 - margin + w, f));
        float plain = step(vSeed.w, 0.0);
        gWall *= 1.0 - plain * 0.999;
        gGlass = win.x * win.y * gWall * step(4.2, q.y) * step(q.y, vSize.y - 0.9);
        gFade = 1.0 - smoothstep(0.35, 1.1, max(w.x, w.y));
        gGlass = mix((1.0 - 2.0 * margin.x) * (1.0 - 2.0 * margin.y) * gWall, gGlass, gFade);
        vec3 wall = mix(vec3(0.27, 0.23, 0.20), vec3(0.36, 0.35, 0.34), vSeed.x);
        wall = mix(wall, vec3(0.17, 0.10, 0.08), step(0.82, vSeed.y));
        wall = mix(wall, vec3(0.10, 0.12, 0.14), glassy);
        vec3 roof = vec3(0.12, 0.12, 0.125) * (0.8 + 0.4 * hash2(floor(vL.xz / 4.0) + vSeed.xy * 50.0));
        vec2 rim = min(vL.xz, vSize.xz - vL.xz);
        roof = mix(roof, wall * 0.8, 1.0 - smoothstep(0.45, 0.6, min(rim.x, rim.y)));
        diffuseColor.rgb = mix(roof, wall, step(abs(vNL.y), 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.026, 0.034), gGlass);
        // street-level shade
        diffuseColor.rgb *= mix(1.0, mix(0.45, 1.0, smoothstep(0.0, 22.0, vL.y)), gWall);
        roughnessFactor = mix(0.85, 0.12, gGlass * gFade);
      }`,
    emissive: /* glsl */ `
      {
        float r = hash2(gId);
        float share = mix(0.14, 0.46, vSeed.z * vSeed.z);
        float on = r < share ? 1.0 : 0.0;
        vec3 tone = mix(vec3(1.0, 0.50, 0.19), vec3(1.0, 0.74, 0.46), hash2(gId + 7.0));
        float amt = mix(share * 0.55, on * mix(0.12, 0.85, pow(hash2(gId + 19.0), 2.0)), gFade);
        totalEmissiveRadiance += tone * amt * gGlass * 0.72 * uLamp;
        // some towers carry a lit crown
        float crown = gWall * step(70.0, vSize.y) * step(0.45, vSeed.x) * smoothstep(9.0, 0.0, vSize.y - vL.y);
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.30) * crown * crown * 0.26 * uLamp;
        // shopfronts
        float along = abs(vNL.x) > 0.5 ? vL.z : vL.x;
        float shop = gWall * step(vL.y, 3.1) * step(0.6, vL.y) * step(0.08, fract(along / 2.4));
        float bay = hash2(vec2(floor(along / 7.2), floor(vSeed.x * 97.0)));
        totalEmissiveRadiance += vec3(1.0, 0.58, 0.27) * shop * step(0.5, bay) * mix(0.15, 0.5, fract(bay * 17.0)) * max(uLamp, 0.12);
      }`,
    haze: true,
  });
}

// ---------------------------------------------------------------- ground

export const GRID = { x: 100, z: 88, road: 8 };
/** The promenade in front of the hotel ends at the water; the far bank is across the river. */
export const QUAY = 66;
export const SHORE = 430;

export function makeGroundMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), "ground", {
    fragmentPars: /* glsl */ `
      float gRoad; float gPark; float gNear;
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
      }
      float band(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }`,
    color: /* glsl */ `
      {
        vec2 p = vWP.xz;
        float aa = max(fwidth(p.x), fwidth(p.y)) * 0.75 + 0.015;
        gNear = 1.0 - smoothstep(0.15, 0.6, aa);
        float rx = abs(mod(p.x, ${GRID.x.toFixed(1)}) - ${(GRID.x / 2).toFixed(1)});
        float rz = abs(mod(p.y, ${GRID.z.toFixed(1)}) - ${(GRID.z / 2).toFixed(1)});
        gPark = step(54.0, p.y);
        float n = noise(p * 0.35) * 0.6 + noise(p * 2.1) * 0.4;
        float grain = mix(0.5, hash2(floor(p * 14.0)), gNear);

        float dRoad = min(rx, rz) - ${GRID.road.toFixed(1)};
        gRoad = (1.0 - smoothstep(-aa, aa, dRoad)) * (1.0 - gPark);
        float walk = (1.0 - smoothstep(4.0 - aa, 4.0 + aa, dRoad)) * (1.0 - gPark);

        // blocks
        vec3 c = vec3(0.115, 0.112, 0.11) * (0.8 + 0.4 * n);
        // hotel plaza
        float plaza = step(abs(p.x), 38.0) * step(abs(p.y), 32.0);
        vec2 tq = p / vec2(1.8, 0.9); tq.x += mod(floor(tq.y), 2.0) * 0.5;
        vec2 te = abs(fract(tq) - 0.5);
        float joint = max(smoothstep(0.485, 0.5, te.x), smoothstep(0.47, 0.5, te.y)) * gNear;
        vec3 stone = mix(vec3(0.25, 0.235, 0.215), vec3(0.31, 0.295, 0.27), hash2(floor(tq) + 5.0) * mix(0.4, 1.0, gNear));
        c = mix(c, stone * (1.0 - 0.45 * joint), plaza);
        // pavements
        vec2 se = abs(fract(p / 1.2) - 0.5);
        float sj = smoothstep(0.47, 0.5, max(se.x, se.y)) * gNear;
        c = mix(c, vec3(0.21, 0.205, 0.20) * (0.88 + 0.2 * n) * (1.0 - 0.35 * sj), walk);

        // asphalt and markings
        vec3 road = vec3(0.036, 0.037, 0.041) * (0.75 + 0.35 * n + 0.25 * grain);
        float alongX = step(rz, rx);
        float across = mix(rx, rz, alongX);
        float along = mix(p.y, p.x, alongX);
        float junction = 1.0 - step(${(GRID.road + 5).toFixed(1)}, max(rx, rz));
        float centre = band(across - 0.22, 0.07, aa) ;
        float dash = band(across - 4.0, 0.07, aa) * step(fract(along / 9.0), 0.36);
        float zebra = step(${(GRID.road + 1).toFixed(1)}, max(rx, rz)) * junction * step(fract(across / 1.1), 0.5) * step(across, 7.2);
        float paint = max(max(centre, dash) * (1.0 - junction), zebra * 0.85) * mix(0.25, 1.0, gNear);
        road = mix(road, vec3(0.42, 0.41, 0.38), paint * (0.6 + 0.4 * n));
        c = mix(c, road, gRoad);

        // quay: long granite slabs laid along the water
        vec2 qq = p / vec2(2.4, 1.2); qq.x += mod(floor(qq.y), 2.0) * 0.5;
        vec2 qe = abs(fract(qq) - 0.5) * vec2(2.4, 1.2);
        float qj = max(smoothstep(1.175, 1.2, qe.x), smoothstep(0.575, 0.6, qe.y)) * gNear;
        vec3 slab = mix(vec3(0.185, 0.180, 0.172), vec3(0.270, 0.258, 0.238), hash2(floor(qq) + 11.0) * mix(0.4, 1.0, gNear));
        slab *= (0.84 + 0.24 * n) * (0.92 + 0.16 * grain) * (1.0 - 0.5 * qj);
        c = mix(c, slab, gPark);

        // grounding shade around the podium
        vec2 b = max(abs(p) - vec2(22.0, 16.0), 0.0);
        c *= mix(0.45, 1.0, smoothstep(0.0, 5.0, length(b)));
        diffuseColor.rgb = c;
        roughnessFactor = mix(0.9, mix(0.42, 0.62, n), gRoad);
      }`,
    emissive: /* glsl */ `
      {
        vec2 p = vWP.xz;
        float rx = abs(mod(p.x, ${GRID.x.toFixed(1)}) - ${(GRID.x / 2).toFixed(1)});
        float rz = abs(mod(p.y, ${GRID.z.toFixed(1)}) - ${(GRID.z / 2).toFixed(1)});
        vec2 a = vec2(mod(p.x, 25.0) - 12.5, rz - 8.5);
        vec2 b = vec2(rx - 8.5, mod(p.y, 22.0) - 11.0);
        float pool = (exp(-dot(a, a) / 34.0) + exp(-dot(b, b) / 34.0)) * (1.0 - gPark);
        vec2 pr = vec2(mod(p.x + 7.0, 14.0) - 7.0, p.y - 62.5);
        pool += exp(-dot(pr, pr) / 16.0) * gPark * 1.1;
        vec3 sodium = vec3(1.0, 0.63, 0.32);
        totalEmissiveRadiance += diffuseColor.rgb * sodium * pool * 2.2 * uLamp;
        // lobby light spilling across the plaza
        vec2 q = max(abs(p) - vec2(22.0, 16.0), 0.0);
        float spill = exp(-length(q) / 7.0) * step(0.001, length(q));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.48) * spill * 0.9 * uLamp;
      }`,
    haze: true,
  });
}

export function makeLeafMaterial() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 112;
    g.save();
    g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    g.rotate(rnd() * Math.PI * 2);
    const l = 0.55 + rnd() * 0.45;
    g.fillStyle = `rgb(${Math.round(92 * l)},${Math.round(116 * l)},${Math.round(58 * l)})`;
    g.beginPath();
    g.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.9,
    envMapIntensity: 0.7,
  });
  return patch(mat, "leaf", {
    vertexPars: `attribute vec4 aCentre; varying vec3 vOut; varying float vUp;`,
    vertexMain: `vOut = vWP - aCentre.xyz; vUp = aCentre.w;`,
    fragmentPars: `varying vec3 vOut; varying float vUp;`,
    // light the crown as one soft volume instead of a pile of flat cards
    normal: /* glsl */ `
      vec3 outN = normalize(vOut + vec3(0.0, 0.4, 0.0));
      normal = normalize((viewMatrix * vec4(outN, 0.0)).xyz);
      diffuseColor.rgb *= mix(mix(0.35, 0.62, uDay), 1.0, smoothstep(0.4, 2.6, length(vOut))) * mix(0.55, 1.05, outN.y * 0.5 + 0.5);`,
    emissive: `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.70, 0.36) * vUp * smoothstep(1.6, -2.6, vOut.y) * 1.8 * min(uLamp, 1.2);`,
    haze: true,
  });
}
