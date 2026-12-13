export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

export function lerp(from: number, to: number, fraction: number): number {
  return from + (to - from) * fraction;
}

/** Linear interpolation on an ascending axis, holding both end values. */
export function sample(x: number, axis: readonly number[], values: readonly number[]) {
  let i = 1;
  while (i < axis.length - 1 && x > axis[i]!) i++;
  const fraction = clamp((x - axis[i-1]!) / (axis[i]! - axis[i-1]!), 0, 1);
  return lerp(values[i-1]!, values[i]!, fraction);
}

export function smooth(t: number) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Find a zero of an increasing scalar residual, or the nearest bound
 * when no zero is bracketed. Callers check feasibility in physical units. */
export function solveIncreasing(low: number, high: number, residual: (value:number) => number, steps = 44) {
  if (residual(low) >= 0) return low;
  if (residual(high) <= 0) return high;
  for (let i=0; i<steps; i++) {
    const mid = (low+high)*.5;
    if (residual(mid) < 0) low = mid;
    else high = mid;
  }
  return (low+high)*.5;
}

/** Move toward a request by at most one step, without overshoot. */
export function moveToward(value: number, target: number, step: number): number {
  return value + clamp(target-value,-step,step);
}
