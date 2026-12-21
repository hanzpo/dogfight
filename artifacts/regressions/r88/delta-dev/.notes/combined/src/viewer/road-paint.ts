import * as T from "three";
import { ROAD_GRID, roadNetwork } from "../sim/roads";

// Each texel of the first square points to a short list of line segments.
// Keep the lookup in one unfiltered texture. Empty cells need just one read.
export function roadTexture() {
  const { side } = ROAD_GRID;
  const { cells } = roadNetwork();
  const count = cells.reduce((n,cell) => n + (cell?.length ?? 0), 0);
  const rows = side + Math.ceil(2 * count / side);
  const data = new Float32Array(4 * rows * side);
  let offset = side * side;
  cells.forEach((cell,i) => {
    if (!cell) return;
    data[4*i] = offset;
    data[4*i+1] = cell.length;
    for (const s of cell) {
      data.set([s.x,s.z,s.dx,s.dz, s.length,s.offset,s.halfWidth,0], 4*offset);
      offset += 2;
    }
  });
  const texture = new T.DataTexture(data,side,rows,T.RGBAFormat,T.FloatType);
  texture.needsUpdate = true;
  return texture;
}

export const roadMaterial = `
  uniform highp sampler2D network;

  vec4 roadData(int i) {
    return texelFetch(network, ivec2(i % ${ROAD_GRID.side}, i / ${ROAD_GRID.side}), 0);
  }

  float paintRoad(vec2 p, vec2 pixelX, vec2 pixelY, float aggregate, float wear, inout vec3 colour) {
    vec2 location = (p - vec2(${ROAD_GRID.x}., ${ROAD_GRID.z}.)) / ${ROAD_GRID.spacing}.;
    if (any(lessThan(location, vec2(0.))) || any(greaterThanEqual(location, vec2(${ROAD_GRID.side}.)))) return 0.;
    ivec2 span = ivec2(texelFetch(network, ivec2(location), 0).xy);
    if (span.y == 0) return 0.;

    // The signed distance from the edge takes the union at junctions,
    // including the narrow access road next to the control tower.
    float edge = ${ROAD_GRID.margin}.;
    float along = 0., halfWidth = 0.;
    vec2 tangent = vec2(0.,1.);
    for (int j=0; j<span.y; ++j) {
      vec4 line = roadData(span.x + j*2);
      vec3 info = roadData(span.x + j*2 + 1).xyz;
      vec2 d = p - line.xy;
      float u = clamp(dot(d, line.zw), 0., info.x);
      float border = length(d - u * line.zw) - info.z;
      if (border < edge) {
        edge = border;
        tangent = line.zw;
        along = u + info.y;
        halfWidth = info.z;
      }
    }
    if (edge > 17.) return 0.;
    vec2 normal = vec2(-tangent.y,tangent.x);
    float across = max(.01, abs(dot(pixelX,normal)) + abs(dot(pixelY,normal)));
    float lengthPx = max(.01, abs(dot(pixelX,tangent)) + abs(dot(pixelY,tangent)));
    float road = edge + halfWidth;
    float seal = lineInk(road, 2.*halfWidth, across);
    float fade = 1. - smoothstep(9., 30., across);
    float shoulder = lineInk(road, 2.*halfWidth+3.6, across);
    float dust = .59 + wear*.17;
    colour = mix(colour, vec3(.22,.188,.139) + aggregate, dust * shoulder * fade);

    float paint = 0.;
    if (halfWidth > 5.) {
      paint = lineInk(edge+1.3, .14, across) +
        lineInk(road, .17, across) * dashes(along, 4.5, 12., lengthPx);
    }
    float tracks = lineInk(abs(road-2.35)-.79, .54, across);
    float margin = smoothstep(-1.7, .6, edge+wear*.45);
    vec3 surface = vec3(.099,.096,.093) + aggregate + .019*wear + .027*margin - .013*tracks;
    colour = mix(colour, surface + vec3(.35,.34,.30) * paint, seal*fade);
    return seal;
  }
`;
