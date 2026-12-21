import * as THREE from "three";
import { SUN_DIRECTION } from "./weather";

// The dome and distant surfaces meet in the same air. Work in linear colour
// here. Tone mapping is applied once, after compositing the cloud volume.
export const airLight = `
  float thinAir() {
    return smoothstep(0., 9200., cameraPosition.y);
  }
  vec3 horizonLight(vec3 ray, vec3 sun, float high) {
    vec3 haze = mix(vec3(.59,.69,.81), vec3(.405,.575,.76), high);
    float facing = max(0., dot(ray, sun));
    return haze + vec3(.27,.217,.145) * pow(facing, 6.);
  }
  vec3 skyRadiance(vec3 ray, vec3 sun, float high) {
    float elevation = max(0., ray.y);
    vec3 zenith = mix(vec3(.016,.125,.356), vec3(.003,.048,.177), high);
    // Meet the haze with zero slope at the horizon.
    float depth = exp(-elevation * (4.6 + 5.3 * high) * elevation / (elevation + .012));
    return mix(zenith, horizonLight(ray, sun, high), depth);
  }
  vec3 airTint(vec3 ray, vec3 sun, float high, float visibility) {
    vec3 scattered = horizonLight(ray, sun, high);
    return scattered * (1. - visibility * vec3(.58,.38,.108));
  }
`;

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: SUN_DIRECTION } },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 sun;
      varying vec3 vDirection;
      ${airLight}
      void main() {
        vec3 ray = normalize(vDirection);
        float high = thinAir();
        float elevation = max(0., ray.y);
        vec3 colour = skyRadiance(ray, sun, high);
        float glow = max(dot(ray, sun), 0.);
        vec3 solar = vec3(1.,.91,.77);
        colour += solar * smoothstep(0., .24, elevation)
                * (.30 * pow(glow, 13.) + .78 * pow(glow, 480.) + 9. * smoothstep(.99996,.99999,glow));
        gl_FragColor = vec4(colour, 1.);
      }`,
  });
}
