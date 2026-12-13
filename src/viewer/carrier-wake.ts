import { Vector2, Vector4 } from "three";
import { SHIP_SPEED, shipTrack } from "../sim/carrier-motion";

/** Two points in the ship's recent track fit a cubic in the ship's current
 * frame. Its tangent at the transom follows the hull. The distant foam
 * stays in the water left behind on turns, even after a replay seek. */
export function carrierTrail() {
  const pose = new Vector4();
  const curve = new Vector2();
  return {
    uniforms: {ship:{value:pose}, trail:{value:curve}},
    update(time?:number) {
      if (time === undefined) {
        pose.set(0,0,0,0);
        return;
      }
      const {x,z,yaw} = shipTrack(time);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      pose.set(x,z,c,s);
      const history = (distance:number) => {
        const p = shipTrack(time-distance/SHIP_SPEED);
        const d = -((p.x-x)*s+(p.z-z)*c);
        return {d,k:((p.x-x)*c-(p.z-z)*s)/(d*d)};
      };
      const a = history(540), b = history(1080);
      curve.y = (b.k-a.k)/(b.d-a.d);
      curve.x = a.k-a.d*curve.y;
    },
  };
}

// Work at the ocean shader's ray intersection. A separate transparent
// plane would either fight the sea for depth or float above the waterline.
export const carrierWash = `
  uniform vec4 ship;
  uniform vec2 trail;
  vec3 wash(vec2 p, vec3 water) {
    vec2 d = p - ship.xy;
    if (dot(ship.zw,ship.zw) < .5 || dot(d,d)>1600000.) return water;
    vec2 local = vec2(dot(d, vec2(ship.z,-ship.w)),dot(d,ship.wz));
    float z = local.y;
    if (z > 182. || z < -1180.) return water;
    float astern = max(0.,-z-147.);
    float drift = astern*astern*(trail.x+astern*trail.y);
    float x = abs(local.x-drift);
    float run = max(0.,162.-z);
    if (x > 32.+.34*run) return water;

    // Most foam advects with the sea. Smaller breakers shear away from
    // the waterline and spread across the two lanes of screw wash.
    vec3 churn = field(p+seconds*vec2(.34,.18),6.5)*.7
               + field(p+seconds*vec2(-.5,.4),1.5)*.54
               + field(p+seconds*.15,.33)*.33;
    float bow = smoothstep(0.,115.,run);
    float beam = min(run*.206,17.4) * (1.-.30*smoothstep(242.,322.,run));
    float edge = x - beam + churn.x*(2.3+.032*astern);
    float flank = (1.-smoothstep(0.,5.+2.*bow,abs(edge))) * (1.-smoothstep(0.,52.,astern));
    float behind = smoothstep(-154.,-138.,-z)*(1.-smoothstep(50.,1030.,astern));
    float mixing = step(-2.,edge) * (1.-smoothstep(0.,15.,edge));
    float ridge = x - .28*run - 1.5 + churn.y * (1.6+.021*run);
    float bowWave = (1.-smoothstep(.2,3.+run*.03,abs(ridge))) * (1.-smoothstep(0.,610.,run));
    float span = 12.+astern*.044;
    float screws = (1.-smoothstep(.34,1.25,x/span)) * (.8+.2*cos(x*6./span-3.14));
    float stern = 1.-smoothstep(0.,7.+.051*astern,abs(x-14.-.19*astern+churn.z*(3.+.045*astern)));
    float foam = (.6*flank + .7*bowWave + .11*mixing) * smoothstep(-4.,6.,run) * (1.-smoothstep(0.,75.,astern))
               + behind * (.84*screws+.33*stern);
    foam *= clamp(.8+churn.y*1.35+churn.z,.13,1.55);
    float shade = (1.-smoothstep(beam,beam+15.,x))*smoothstep(0.,25.,run)*(1.-smoothstep(0.,22.,astern));
    water *= 1.-.52*shade;
    vec3 froth = mix(vec3(.012,.18,.24),vec3(.74,.83,.82),smoothstep(.06,.84,foam));
    return mix(water,froth,min(1.,foam*1.32));
  }
`;
