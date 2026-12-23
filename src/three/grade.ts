import * as THREE from "three";

/** Film grade: gentle contrast, split tone, vignette and grain, after tone mapping. */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.44 },
    uGrain: { value: 0.026 },
    uContrast: { value: 0.2 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uContrast;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c *= mix(vec3(0.95, 0.99, 1.05), vec3(1.05, 1.0, 0.92), smoothstep(0.08, 0.6, l));
      vec2 p = vUv - 0.5;
      c *= clamp(1.0 - uVignette * dot(p, p), 0.0, 1.0);
      float g = fract(sin(dot(vUv * vec2(1240.0, 980.0) + fract(uTime) * 37.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (g - 0.5) * uGrain;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
