import { RAMP } from "../sim/airfield";

// FAA AC 150/5340-1M, figures A-13, A-15 through A-18 and D-5.
// https://www.faa.gov/documentLibrary/media/Advisory_Circular/150-5340-1M-Chg-1-Airport-Markings.pdf#page=131
// The two exit lanes share the same curved centreline layout.
// The inside pavement radius matches exitFillet on the contact surface.
export const taxiwayMarkings = `
  // Pixel coverage of a finite stripe. In the distance its energy falls
  // with width, even when the pixel centre lands exactly on the stripe.
  float lineInk(float at, float width, float pixel) {
    return clamp(min(width, (width + pixel) * .5 - abs(at)) / pixel, 0., 1.);
  }
  float insideEdge(float d, float pixel) {
    return clamp(.5 - d / pixel, 0., 1.);
  }
  float dashes(float along, float lengthOn, float period, float pixel) {
    vec2 ends = (along + vec2(-.5, .5) * pixel) / period;
    vec2 ink = floor(ends) * lengthOn + min(fract(ends) * period, lengthOn);
    return clamp((ink.y - ink.x) / pixel, 0., 1.);
  }

  // The high-curvature sections are quarter circles tangent to the
  // straight lines. Project the pixel footprint onto each local normal.
  float bend(vec2 delta, float radius, vec2 pixel) {
    float d = length(delta);
    float span = dot(abs(delta), pixel) / max(.01, d);
    return lineInk(d - radius, .30, max(.002, span));
  }

  // Return total coverage and yellow coverage separately. The base is a
  // dark outline like the one on the concrete around a taxiway centreline.
  vec2 guide(float d, float pixel) {
    return vec2(lineInk(d,.60,pixel), lineInk(d,.30,pixel));
  }

  // The departure line leaves the centre of the parking stand along
  // a smooth S bend. The steering input remains entirely with the pilot.
  float standOffset(float t) {
    return ${RAMP.x-162}. * (1. - smoothstep(0.,1.,t));
  }

  // Distance to the rounded inside edge, and painted edging along it.
  // The straight section is tangent to the four 16 m corner fillets.
  vec2 junction(vec2 at, vec2 pixel) {
    float along = 29. - abs(at.y-1300.);
    if (along<=0. || at.x < 42. || at.x > 155.) return vec2(0.);
    vec2 delta = vec2(at.x-clamp(at.x,60.,133.),along);
    float r = length(delta);
    float span = max(.002,dot(abs(delta),pixel)/max(.001,r));
    float pair = lineInk(r-16.35,.15,span) + lineInk(r-16.65,.15,span);
    return vec2(insideEdge(16.-r,span),pair);
  }

  vec2 taxiPaint(vec2 at, vec2 pixel, float border) {
    float lateral = at.x - 162.;
    float exitLane = abs(at.y - 1300.);
    vec2 ink = guide(lateral,pixel.x);
    float edge = abs(lateral) - 12.5;
    float pair = lineInk(edge-.15,.15,pixel.x) + lineInk(edge+.15,.15,pixel.x);
    if (at.y < 520.) pair *= dashes(at.y, 4.5, 12., pixel.y);
    if (lateral < 0. && exitLane < 29.) pair = border;
    float stand = at.y - ${RAMP.z}.;
    if (lateral > -1. && stand > -14. && stand < ${RAMP.straight+RAMP.turn}.) {
      float t = max(0., (stand-${RAMP.straight}.) / ${RAMP.turn}.);
      float slope = ${6*(RAMP.x-162)}. * t*(1.-t) / ${RAMP.turn}.;
      float normal = inversesqrt(1.+slope*slope);
      float centre = lateral-standOffset(t);
      float spread = pixel.x + slope*pixel.y;
      float extent = insideEdge(-stand-11.,pixel.y);
      ink = max(ink,extent*guide(centre*normal,spread*normal));
      if (lateral > 0. && abs(centre) < 1.5) pair = 0.;
    }
    ink = max(ink,vec2(pair));
    if (exitLane < 46. && lateral <= 0.) {
      if (at.x >= 133. && exitLane < 29.) {
        vec2 delta = vec2(at.x-133.,exitLane-29.);
        ink = max(ink, guide(length(delta)-29.,max(.002,dot(abs(delta)/29.,pixel))));
      }
      // Enhanced centreline from the two-way bend to the paired bars.
      if (at.x <= 133. && abs(at.x - 94.) > 1.4) {
        ink = max(ink,guide(exitLane,pixel.y));
        if (at.x > 94.) {
          float dash = dashes(at.x-95.4, 3., 4., pixel.x);
          ink = max(ink,dash * vec2(lineInk(exitLane-.435,.44,pixel.y),
                                    lineInk(exitLane-.435,.15,pixel.y)));
        }
      }
      if (lateral < -12.5) {
        // The two unbroken lines face the apron.
        float x = abs(at.x-94.);
        float bars = lineInk(x-.3,.3,pixel.x) + lineInk(x-.9,.3,pixel.x);
        if (at.x < 94.) bars *= dashes(exitLane+.45,.9,1.8,pixel.y);
        ink = max(ink,vec2(lineInk(x,2.74,pixel.x), bars));
      }
    }
    return min(ink, vec2(1.));
  }

  // Stand clearance lines. YVR Airside Traffic Directives, p.49.
  // https://www.yvr.ca/-/media/files/airside-traffic-directives-2022.pdf#page=49
  vec3 standClearance(vec3 base, vec2 at, vec2 pixel) {
    vec2 d = abs(at-vec2(${RAMP.x}.,${RAMP.z}.));
    float tail = lineInk(at.y-${RAMP.z-13}.,.16,pixel.y) * lineInk(d.x,20.,pixel.x);
    float side = lineInk(d.x-10.,.16,pixel.x) * lineInk(d.y,26.,pixel.y);
    return mix(base,vec3(.605,.596,.556),max(tail,side));
  }

  uniform sampler2D holdLetters;
  vec3 holdSigns(vec3 base, vec2 local, vec2 pixel, vec2 dx, vec2 dy, float fade) {
    float across = local.y - sign(local.y) * 1300.;
    // Use the signed offset from each panel. Mirroring either axis
    // would reverse the inscription on one side or one runway end.
    vec2 offset = vec2(across - sign(across) * 6.48, local.x - 98.5);
    vec2 size = vec2(9.48,4.14);
    float bed = lineInk(offset.x,size.x+.62,pixel.y) * lineInk(offset.y,size.y+.62,pixel.x);
    if (bed <= 0.) return base;
    float fill = lineInk(offset.x,size.x,pixel.y) * lineInk(offset.y,size.y,pixel.x);
    float label = textureGrad(holdLetters, .5 - offset / size, -dx.yx/size, -dy.yx/size).r;
    vec3 red = mix(vec3(.40,.026,.022), vec3(.74,.72,.665), label);
    return base*(1.-bed) + vec3(.036)*(bed-fill) + fade*red*fill;
  }

  float runwayTurn(vec2 at, vec2 pixel) {
    if (at.x < 0. || at.y > 1302. || at.y < 1220.) return 0.;
    if (at.y < 1262.) return lineInk(at.x-1.7,.30,pixel.x);
    if (at.x > 39.7) return lineInk(at.y-1300.,.30,pixel.y);
    // Keep the white touchdown-zone markings clear on both headings.
    if (at.y > 1288. && abs(mod(at.x,4.)-2.) < 1.24 && at.x > 12. && at.x < 24.) return 0.;
    return bend(at - vec2(39.7,1262.),38.,pixel);
  }
`;
