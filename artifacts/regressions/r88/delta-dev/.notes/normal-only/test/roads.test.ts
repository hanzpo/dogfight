import { expect, it } from "vitest";
import { groundAt } from "../src/sim/airfield";
import { TERRAIN_GRID_STEP_M as step } from "../src/sim/terrain";
import { onRoad, roadNetwork } from "../src/sim/roads";

function crossings(a: number, b: number, points: number[]) {
  for (let i = Math.floor(Math.min(a,b) / step) + 1; i * step < Math.max(a,b); i++)
    points.push((i * step - a) / (b - a));
}

it("keeps both shoulders and the centre of each road on dry, connected terrain", () => {
  for (const [index, route] of roadNetwork().paths.entries()) {
    const { points, halfWidth } = route;
    let minimum = Infinity, steepest = 0, gaps = 0;
    for (let j = 1; j < points.length; j++) {
      const [x,z] = points[j-1]!, [a,b] = points[j]!;
      const distance = Math.hypot(a-x,b-z);
      expect(distance).toBeGreaterThan(0);
      for (const side of [-halfWidth,0,halfWidth]) {
        const dx = side * (b-z) / distance, dz = side * (x-a) / distance;
        // The height is affine between the grid lines and triangle diagonals.
        const samples = [0,1];
        crossings(x+dx,a+dx,samples);
        crossings(z+dz,b+dz,samples);
        crossings(x+dx+z+dz,a+dx+b+dz,samples);
        let previous = 0, height = 0;
        for (const t of samples.sort((u,v) => u-v)) {
          const u = x+(a-x)*t + dx, v = z+(b-z)*t + dz;
          const h = groundAt(u,v);
          minimum = Math.min(minimum,h);
          if (t-previous > 1e-10)
            steepest = Math.max(steepest,Math.abs(h-height)/(distance*(t-previous)));
          // Stay a fraction of a millimetre inside a floating-point boundary.
          if (!onRoad(u-dx*.0001, v-dz*.0001)) gaps++;
          previous = t;
          height = h;
        }
      }
    }
    expect(gaps).toBe(0);
    expect(minimum).toBeGreaterThan(5);
    expect(steepest).toBeLessThan(index === 0 ? .2 : .13);
  }
});
