import type { Inspection } from "./hangar-controls";
import { Matrix4, Mesh, type Object3D, type PerspectiveCamera, Quaternion, Vector3 } from "three";

// An unbounded straight preview eventually leaves the detailed terrain.
// Keep the orbit camera relative to the nose throughout this gentle turn.
// This path belongs to the hangar only. It never enters a match or replay.
const RADIUS = 8_000;
const TURN_RATE = 150 / RADIUS;

export function hangarHeading(seconds: number) {
  return seconds * TURN_RATE;
}

export function hangarPosition(seconds: number): [number, number, number] {
  const yaw = hangarHeading(seconds);
  return [RADIUS * (1 - Math.cos(yaw)), 6150, RADIUS * Math.sin(yaw) - 2700];
}

// The hangar is a rigid pose. Cache the vertices once in the aircraft's local
// frame, including its rails, so a loadout change never jolts the camera.
const outlines = new WeakMap<Object3D, Float32Array>();
function outline(jet: Object3D) {
  const cached = outlines.get(jet);
  if (cached) return cached;
  jet.updateWorldMatrix(true, true);
  const inverse = jet.matrixWorld.clone().invert();
  const local = new Matrix4();
  const p = new Vector3();
  const vertices: number[] = [];
  jet.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const positions = node.geometry.getAttribute("position");
    local.multiplyMatrices(inverse, node.matrixWorld);
    for (let i = 0; i < positions.count; ++i) {
      p.fromBufferAttribute(positions, i).applyMatrix4(local);
      vertices.push(p.x, p.y, p.z);
    }
  });
  const points = Float32Array.from(vertices);
  outlines.set(jet, points);
  return points;
}

export interface HangarCrop {
  view: Inspection;
  offsetX: number;
  offsetY: number;
}

/** Fit a perspective view inside the usable part of the canvas, from any bearing. */
export function frameHangar(camera: PerspectiveCamera, jet: Object3D, width: number, height: number, canvasHeight: number, crop?: HangarCrop) {
  const points = outline(jet);
  // Always solve the unzoomed pose. Magnification then acts as a true
  // optical crop, keeping the perspective and the pivot fixed.
  const tan = Math.tan(camera.fov * Math.PI / 360) / canvasHeight;
  const tx = width * .92 * tan;
  const ty = height * .86 * tan;
  const toEye = new Quaternion().copy(camera.quaternion).invert().multiply(jet.quaternion);
  const axes = new Matrix4().makeRotationFromQuaternion(toEye).scale(jet.scale).elements;
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity, nearest = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const a = points[i]!, b = points[i + 1]!, c = points[i + 2]!;
    const x = a * axes[0] + b * axes[4] + c * axes[8];
    const y = a * axes[1] + b * axes[5] + c * axes[9];
    const z = a * axes[2] + b * axes[6] + c * axes[10];
    // For every point, |x - centreX| <= tx * (distance - z).
    // The extremal rays determine the smallest interval satisfying all points.
    left = Math.min(left, x - tx * z);
    right = Math.max(right, x + tx * z);
    bottom = Math.min(bottom, y - ty * z);
    top = Math.max(top, y + ty * z);
    nearest = Math.max(nearest, z);
  }
  if (!points.length) return;
  const distance = Math.max((right - left) / (2 * tx), (top - bottom) / (2 * ty), nearest + 2 * camera.near);
  const cx = (right + left) / 2, cy = (top + bottom) / 2;
  camera.position.set(cx, cy, distance).applyQuaternion(camera.quaternion).add(jet.position);

  if (!crop || !camera.view || (crop.view.zoom === 1 && camera.zoom === 1)) return;
  const { zoom, x, y } = crop.view;
  let dx = x * width, dy = y * height;
  if (zoom > 1) {
    // A side-on plane may have very little vertical extent in portrait.
    // Keep a point on the actual aircraft in the central part of the crop,
    // even while rolling from a plan view to an edge-on wing.
    const scale = zoom / (2 * tan);
    let best = Infinity, shiftX = 0, shiftY = 0;
    for (let i = 0; i < points.length; i += 3) {
      const a = points[i]!, b = points[i + 1]!, c = points[i + 2]!;
      const k = scale / (distance - (a * axes[2] + b * axes[6] + c * axes[10]));
      const px = dx + (a * axes[0] + b * axes[4] + c * axes[8] - cx) * k;
      const py = dy - (a * axes[1] + b * axes[5] + c * axes[9] - cy) * k;
      const sx = px - Math.min(.27 * width, Math.max(-.27 * width, px));
      const sy = py - Math.min(.27 * height, Math.max(-.27 * height, py));
      const error = sx * sx + sy * sy;
      if (error < best) {
        best = error;
        shiftX = sx;
        shiftY = sy;
        if (!error) break;
      }
    }
    dx -= shiftX;
    dy -= shiftY;
    // Store the constrained position so a reversed drag responds immediately.
    if (shiftX) crop.view.x = dx / width;
    if (shiftY) crop.view.y = dy / height;
  }
  camera.zoom = zoom;
  camera.view.offsetX = crop.offsetX - dx;
  camera.view.offsetY = crop.offsetY - dy;
  camera.updateProjectionMatrix();
}

// Set the lens once per layout. A constant vertical FOV can put the nose
// almost on the near plane in a wide showroom. Use the width of the
// unobscured stage and keep its horizontal aperture within 19 degrees.
// A narrow portrait screen can keep the original vertical view.
export function hangarFov(stageWidth: number, fullHeight: number) {
  const halfWidth = Math.tan(19 * Math.PI / 360);
  return Math.min(42, Math.atan(halfWidth * fullHeight / stageWidth) * 360 / Math.PI);
}

/** Crop away the opaque menus without changing the lens or the visible field of view. */
export function hangarViewport(camera: PerspectiveCamera, width: number, height: number,
  screenHeight: number, centreX: number, centreY: number) {
  const fullHeight = Math.max(height, screenHeight);
  camera.setViewOffset(width, fullHeight, width / 2 - centreX, fullHeight / 2 - centreY, width, height);
}

// Keep small previews at CSS resolution. Larger GPUs can still supersample,
// and large windows can scale down without an unbounded minimum pixel cost.
export function hangarPixelRatio(width: number, height: number, ratio: number) {
  return Math.max(ratio, Math.min(1, Math.sqrt(320_000 / (width * height))));
}
