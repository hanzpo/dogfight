import * as THREE from "three";
import type { AirframeId } from "../sim/airframes";
import { KIND } from "./wgsl/index";

// Daylight colour grades, in linear light before the camera's tone curve.
// The two colours are independent so a hot liner can have a faint trail.
// Depth moves the light behind the rim in units of the opening radius.
type Glow = {
  liner: THREE.Vector3Tuple;
  cells: THREE.Vector3Tuple;
  depth: number;
  streaks: number;
};
const glow: Record<AirframeId, Glow> = {
  j10a:   { liner: [1.44, .267, .061], cells: [.104, .031, .043], depth: 1.29, streaks: .43 },
  f16c:   { liner: [3.4, .824, .024], cells: [.14, .064, .047], depth: 1.56, streaks: .25 },
  f15c:   { liner: [1.66, .36, .025], cells: [.097, .027, .033], depth: 1.58, streaks: .34 },
  fa18c:  { liner: [1.06, .235, .075], cells: [.079, .032, .026], depth: 1.32, streaks: .16 },
  mig29a: { liner: [1.56, .318, .064], cells: [.16, .032, .021], depth: 1.06, streaks: .81 },
  su27s:  { liner: [1.23, .223, .056], cells: [.123, .028, .026], depth: 1.31, streaks: .51 },
  m2000c: { liner: [1.39, .284, .056], cells: [.056, .014, .028], depth: 1.55, streaks: .125 },
  f5e:    { liner: [.83, .186, .041], cells: [.052, .019, .018], depth: 1.33, streaks: .21 },
  jas39c: { liner: [2.24, .65, .182], cells: [.11, .043, .04], depth: 1.07, streaks: .22 },
};

// Integrate only inside a small box behind each engine. Local units are
// nozzle radii. The shading is `exhaust_shading` in `wgsl/effects.ts`.
export class Exhaust extends THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> {
  private lastTime?: number;
  readonly power = { value: 0 };
  readonly seconds = { value: 0 };
  private readonly values = new Float32Array(28);
  private readonly local = new THREE.Matrix4();

  constructor(radius: number, _noise: THREE.Data3DTexture, private readonly phase: number, id: AirframeId = "f16c") {
    super(
      new THREE.BoxGeometry(3.3, 3.3, 15).translate(0, 0, -7.5),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    const { liner, cells, depth, streaks } = glow[id];
    const { values, local, power, seconds } = this;
    values.set([...liner, depth, ...cells, streaks], 4);
    this.material.userData["rho"] = {
      kind: KIND.exhaust,
      get values() {
        values[0] = power.value;
        values[1] = seconds.value;
        values.set(local.elements, 12);
        return values;
      },
    };
    this.onBeforeRender = () => {
      local.copy(this.matrixWorld).invert();
    };
    this.scale.setScalar(radius);
  }

  update(time: number, lit: boolean, running = true): void {
    this.visible = running;
    if (!running) {
      this.power.value = 0;
      this.lastTime = undefined;
      return;
    }
    const dt = this.lastTime === undefined ? Infinity : time - this.lastTime;
    this.lastTime = time;
    this.seconds.value = time + this.phase;
    const target = lit ? 1 : 0;
    const mix = dt < 0 || dt > .5 ? 1 : 1 - Math.exp(-dt * (lit ? 9 : 6));
    this.power.value += (target - this.power.value) * mix;
  }

  dispose(): void {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
