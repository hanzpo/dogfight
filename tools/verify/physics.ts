/**
 * Exact-real lemmas for the contact solver and the layout of the field.
 * Run with npm run verify:physics, using z3 on PATH. No renderer is involved.
 * Check the assumptions separately to rule out a vacuous success.
 */
import { spawnSync } from "node:child_process";
import { BEACH_OVERLAP_M, SUBMERGED_MARGIN_M } from "../../src/viewer/terrain-geometry";
import { HANDLE_RADIUS, STICK_TRAVEL } from "../../src/ui/input/touch";
import { AIRFRAME_IDS, airframe } from "../../src/sim/airframes";
import { FINAL_DISTANCE, FINAL_SLOPE } from "../../src/sim/flight-start";
import { roadNetwork } from "../../src/sim/roads";
import { BASE, PAD, TOUCHDOWN, fieldElevation } from "../../src/sim/airfield";
import { FLIGHT_RADIUS, PLACEMENT_RADIUS, RING_RADIUS } from "../../src/sim/practice";
import { TERRAIN_GRID_STEP_M, TERRAIN_EXTENT_M, TERRAIN_CHUNKS, TERRAIN_CHUNK_SEGMENTS } from "../../src/sim/terrain";

function prove(name: string, variables: string, conditions: string, claim: string) {
  const query = [
    "(set-option :timeout 10000)",
    "(set-logic QF_NRA)",
    ...variables.split(" ").map(x => "(declare-const " + x + " Real)"),
    conditions,
    "(check-sat)",
    "(assert (not " + claim + "))",
    "(check-sat)",
  ].join("\n");
  const result = spawnSync("z3", ["-in"], { input: query, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0 || result.stdout.trim() !== "sat\nunsat") {
    throw new Error(name + "\n" + result.stdout + result.stderr + "\n" + query);
  }
  console.log("Proved  " + name);
}

// The direct path is independent of the wheel switch. With damper
// and servo at rest, pressure can reduce travel toward the datum only.
prove("A trimmed linkage is monotone between asymmetric tail stops", "lo trim g a b", `
  (assert (and (<= (- 1) lo) (< lo 0) (< lo trim) (< trim 1)
               (< 0 g) (<= g 1) (<= (- 1) a) (< a b) (<= b 1)))
  (define-fun lever ((x Real)) Real (* x (ite (< x 0) (- trim lo) (- 1 trim))))
  (define-fun demand ((x Real)) Real (+ trim (* g (lever x))))`,
`(and (<= lo (demand a)) (< (demand a) (demand b)) (<= (demand b) 1)
      (= (demand 0) trim) (= (+ trim (lever (- 1))) lo) (= (+ trim (lever 1)) 1))`);

// Normalize lengths by the pad diameter. Subtracting the retained grab
// offset lets the thumb land anywhere on the knob without commanding motion.
prove("A stick press starts neutral on the knob, increases monotonically and reaches full travel", "a b", `
  (define-fun r () Real ${HANDLE_RADIUS})
  (define-fun t () Real ${STICK_TRAVEL})
  (define-fun grab ((d Real)) Real
    (ite (<= d r) d (ite (>= d t) 0 (* r (/ (- t d) (- t r))))))
  (assert (<= 0 a b 0.5))`,
  `(and (< 0 r t) (= (+ r t) 0.5)
        (<= 0 (grab a) r)
        (=> (<= a r) (= a (grab a)))
        (<= 0 (- a (grab a)) (- b (grab b)))
        (=> (>= a t) (= (grab a) 0))
        (>= (- 0.5 (grab a)) t))`);

// j is a feasible cumulative impulse, v the current relative speed and
// k = J M^-1 J^T > 0. Project -v/k into [lower-j, upper-j]. Multiply by k
// in the formula to avoid division. The energy change includes wheel spin.
prove("A bounded opposing impulse cannot increase kinetic energy", "v k lo hi j d", `
  (assert (> k 0))
  (assert (<= lo j hi))
  (define-fun trial () Real (- (* k j) v))
  (assert (= (* k (+ j d))
    (ite (< trial (* k lo)) (* k lo) (ite (> trial (* k hi)) (* k hi) trial))))`,
  "(and (<= lo (+ j d) hi) (<= (+ (* 2 d v) (* k d d)) 0))");

// The other tyre coordinate is held fixed for one scalar update.
prove("Each friction update stays inside the circular grip bound", "grip other before limit after", `
  (assert (>= grip 0))
  (assert (<= (+ (* before before) (* other other)) (* grip grip)))
  (assert (>= limit 0))
  (assert (= (* limit limit) (- (* grip grip) (* other other))))
  (assert (<= (- limit) after limit))`,
  "(and (<= (- limit) before limit) (<= (+ (* after after) (* other other)) (* grip grip)))");

// For the strut, positive normal speed extends it. u is the projection
// of the strut axis onto the terrain normal. u*extension speed = v.
prove("A unilateral strut cannot pull or add mechanical power", "k c x v u rate", `
  (assert (and (> k 0) (> c 0) (>= x 0) (> u 0) (<= u 1) (= v (* u rate))))
  (define-fun spring () Real (* k x))
  (define-fun force () Real (- spring (* c rate)))
  (define-fun reaction () Real (ite (> force 0) force 0))`,
  "(and (>= reaction 0) (<= (* (- reaction spring) rate) 0))");

prove("Static reactions support the weight and balance pitch", "nose main weight share", `
  (assert (and (> nose 0) (< main 0) (> weight 0)))
  (assert (= (* share (- nose main)) (- main)))
  (define-fun front () Real (* weight share))
  (define-fun rear () Real (* weight (- 1 share)))`,
  "(and (> front 0) (> rear 0) (= (+ front rear) weight) (= (+ (* nose front) (* main rear)) 0))");

for (const id of AIRFRAME_IDS) {
  const m = airframe(id).mass;
  const curve = m.inertiaCurve;
  if (curve.length < 2 || curve[0]!.fuelKg !== 0 || curve.at(-1)!.fuelKg !== m.internalFuelKg) {
    throw new Error(id + " does not cover the fuel range");
  }
  // Test both the complete aircraft and the fuel added in each interval.
  // The tensor and its implied second moments must be positive definite,
  // including the cross term.
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i-1]!, b = curve[i]!;
    if (!(b.fuelKg > a.fuelKg)) throw new Error(id + " fuel stations out of order");
    const mix = (lo: number, hi: number) => `(+ (* (- 1 f) ${lo}) (* f ${hi}))`;
    prove(id + " has realizable inertia in fuel interval " + i, "f", `
      (assert (<= 0 f 1))
      (define-fun realizable ((xx Real) (yy Real) (zz Real) (xz Real)) Bool
        (let ((x (/ (- (+ yy zz) xx) 2))
              (y (/ (- (+ xx zz) yy) 2))
              (z (/ (- (+ xx yy) zz) 2)))
          (and (> xx 0) (> yy 0) (> (* xx zz) (* xz xz))
               (> x 0) (> y 0) (> (* x z) (* xz xz)))))`,
      `(and (realizable ${mix(a.ixx,b.ixx)} ${mix(a.iyy,b.iyy)} ${mix(a.izz,b.izz)} ${mix(a.ixz,b.ixz)})
            (realizable (- ${b.ixx} ${a.ixx}) (- ${b.iyy} ${a.iyy}) (- ${b.izz} ${a.izz}) (- ${b.ixz} ${a.ixz})))`);
  }
}

// Heights relative to sea level, with normalized perspective weights
// at any interior or boundary point of the visible triangle.
prove("A culled seabed triangle lies below the entire beach overlap", "a b c x y z", `
  (assert (and (>= x 0) (>= y 0) (>= z 0) (= (+ x y z) 1)))
  (assert (and (< a (- ${SUBMERGED_MARGIN_M})) (< b (- ${SUBMERGED_MARGIN_M})) (< c (- ${SUBMERGED_MARGIN_M}))))`,
  `(< (+ (* a x) (* b y) (* c z)) (- ${BEACH_OVERLAP_M}))`);

const step = `(/ ${TERRAIN_EXTENT_M} ${TERRAIN_CHUNKS * TERRAIN_CHUNK_SEGMENTS})`;
prove("Every vertex of every triangle crossing the runway is on level ground", "x z dx dz", `
  (assert (<= ${-BASE.halfWidth} x ${BASE.halfWidth}))
  (assert (<= ${-BASE.halfLength} z ${BASE.halfLength}))
  (assert (<= (- ${step}) dx ${step}))
  (assert (<= (- ${step}) dz ${step}))`,
  `(and (<= ${-PAD.halfWidth} (+ x dx) ${PAD.halfWidth}) (<= ${-PAD.halfLength} (+ z dz) ${PAD.halfLength}))`);

// Bound every road segment including the shoulder by an outward-rounded
// rectangle. Even a corner of a rectangle must clear the runway by 100 m.
const roadBounds = roadNetwork().paths.flatMap(({points,halfWidth}) => {
  const span = (v:string, a:number, b:number) =>
    `(<= ${Math.floor(Math.min(a,b)-halfWidth-2)} ${v} ${Math.ceil(Math.max(a,b)+halfWidth+2)})`;
  return points.slice(1).map(([x,z],i) =>
    `(and ${span("x",x,points[i]![0])} ${span("z",z,points[i]![1])})`);
});
prove("Roads clear the full runway by at least 100 metres", "x z",
  `(assert (or ${roadBounds.join(" ")}))`,
  `(or (< x ${BASE.x-BASE.halfWidth-100}) (> x ${BASE.x+BASE.halfWidth+100})
       (< z ${BASE.z-BASE.halfLength-100}) (> z ${BASE.z+BASE.halfLength+100}))`);

// The rolling and bearing impulses each have a budget. Updating both by a
// common delta must leave both feasible. In particular zero is feasible,
// so the scalar energy lemma also applies to the coupled coordinate.
prove("The paired brake update has a feasible interval", "a b r t d", `
  (assert (and (<= (- r) a r) (<= (- t) b t)))
  (define-fun l1 () Real (- (- r) a))
  (define-fun l2 () Real (- (- t) b))
  (define-fun h1 () Real (- r a))
  (define-fun h2 () Real (- t b))
  (define-fun lo () Real (ite (> l1 l2) l1 l2))
  (define-fun hi () Real (ite (< h1 h2) h1 h2))`,
  "(and (<= lo 0 hi) (=> (<= lo d hi) (and (<= (- r) (+ a d) r) (<= (- t) (+ b d) t))))");

// One step of the weakened-surface rule in progressDamage. Cap the loss
// before deducting it and clamp the resulting overall integrity to zero.
prove("Load cannot heal a surface, break a pristine one or overdraw health", "h g dt integrity", `
  (assert (and (<= 0 h 1) (>= g 0) (> dt 0) (<= 0 integrity 1)))
  (define-fun extra () Real (- g (+ 0.11 h)))
  (define-fun rate () Real (ite (> extra 0) (* 1.6 extra extra (- 1 h)) 0))
  (define-fun loss () Real (ite (> (* dt rate) h) h (* dt rate)))
  (define-fun remaining () Real (- integrity (* 0.2 loss)))
  (define-fun after () Real (ite (< remaining 0) 0 remaining))`,
  "(and (<= 0 (- h loss) h) (=> (or (= h 1) (<= extra 0)) (= loss 0)) (<= 0 after integrity))");

// For dt >= 0 and tau > 0, exp(-dt/tau) is in [0,1]. Quantifying the
// decay over the whole interval avoids approximating a transcendental.
prove("Heat stays between its previous value and its target and only consumes health", "heat goal decay part dt", `
  (assert (and (<= 0 heat 1) (<= 0 goal 1) (<= 0 decay 1) (<= 0 part 1) (> dt 0)))
  (define-fun next () Real (+ goal (* (- heat goal) decay)))
  (define-fun raw () Real (- part (* dt next 0.055)))
  (define-fun remaining () Real (ite (< raw 0) 0 raw))`,
  `(and (<= 0 next 1) (<= 0 remaining part)
        (ite (>= goal heat) (<= heat next goal) (<= goal next heat)))`);

prove("Mirroring damage preserves lift and reverses the signed roll term", "left right cl", `
  (assert (and (<= 0 left 1) (<= 0 right 1)))
  (define-fun lift ((a Real) (b Real)) Real (- 1 (* 0.31 (+ (- 1 a) (- 1 b)))))
  (define-fun roll ((a Real) (b Real) (c Real)) Real (* 0.065 (- a b) c))`,
  `(and (<= 0.38 (lift left right) 1)
        (= (lift left right) (lift right left))
        (= (roll left right cl) (- (roll right left cl)))
        (= (roll left right cl) (- (roll left right (- cl)))))`);

// For each axis, locate the remaining centroid by subtracting the first
// moment of the released sections from the original body's first moment.
prove("Splitting off mass preserves the combined centre and inherited motion", "m a r v w c", `
  (assert (and (> m 0) (> a 0) (< a m)))
  (assert (= (* (- m a) c) (- (* a r))))`,
  `(and (= (+ (* a r) (* (- m a) c)) 0)
        (= (+ (* a (+ v (* w r))) (* (- m a) (+ v (* w c)))) (* m v)))`);

// Z component of r cross J, with arbitrary coordinates. Permuting x,y,z
// gives both other components. Include the change in orbital momentum as
// well as the change in spin about each part's centre.
prove("Opposed impulses at the same joint add no net angular momentum", "x y ax ay bx by j k", `
  (define-fun moment ((cx Real) (cy Real) (u Real) (v Real)) Real
    (+ (- (* cx v) (* cy u)) (- (* (- x cx) v) (* (- y cy) u))))`,
  "(= (+ (moment ax ay j k) (moment bx by (- j) (- k))) 0)");

// For the post-impact pose, work in orthogonal normal/tangent coordinates.
// The tyre centre is reachable if the signed mount-to-axle displacement
// along the normal fits within the original leg length.
prove("Folding a wreck strut preserves length and clears a reachable plane", "mount length radius old", `
  (assert (and (> length 0) (> radius 0) (<= (- length) old length)))
  (define-fun gap () Real (- (+ mount old) radius))
  (assert (< gap 0))
  (define-fun height () Real (- old gap))
  (assert (<= height length))
  (define-fun radial2 () Real (- (* length length) (* height height)))`,
  "(and (>= radial2 0) (= (+ radial2 (* height height)) (* length length)) (= (+ mount height) radius))");

// One coordinate suffices for both map axes. The first identity is the
// pointer inverse. The second covers every positive scale after clamping,
// whenever the pivot can remain fixed within the allowed pan bounds.
prove("Map projection inverts placement and anchored zoom preserves a point", "p centre scale zoom origin", `
  (assert (and (> scale 0) (> zoom 0)))
  (define-fun screen () Real (+ origin (* scale (- p centre))))
  (define-fun next () Real (+ p (* (- centre p) (/ scale zoom))))`,
  "(and (= (+ centre (/ (- screen origin) scale)) p) (= (+ origin (* zoom (- p next))) screen))");

prove("A ring crossing lies on the swept segment and is counted once at a tick boundary", "a b", `
  (assert (or (and (< a 0) (>= b 0)) (and (> a 0) (<= b 0))))
  (define-fun t () Real (/ a (- a b)))`,
  "(and (< 0 t) (<= t 1) (= (+ a (* t (- b a))) 0) (= (= t 1) (= b 0)))");

prove("Every pass through an editable ring lies inside the flight area", "x z u v", `
  (assert (<= (+ (* x x) (* z z)) ${PLACEMENT_RADIUS**2}))
  (assert (<= (+ (* u u) (* v v)) ${RING_RADIUS**2}))
  (define-fun e () Real (+ x u))
  (define-fun n () Real (+ z v))`,
  `(< (+ (* e e) (* n n)) ${FLIGHT_RADIUS**2})`);

// Enclose every cell intersecting a runway-wide strip from the coastal start
// to the threshold. Each triangle is a convex combination of its vertices.
// Round each row's highest vertex up to a whole metre, including sea level.
// Floor and ceil the intervals outwards so no row boundary can fall in a gap.
const touchdownZ = BASE.z - TOUCHDOWN;
const approachStart = touchdownZ - FINAL_DISTANCE;
const threshold = BASE.z - BASE.halfLength;
const grid = TERRAIN_GRID_STEP_M;
const bounds: string[] = [];
for (let j = Math.floor(approachStart/grid); j <= Math.floor(threshold/grid); j++) {
  let peak = 0;
  for (let i = Math.floor((BASE.x-BASE.halfWidth)/grid); i <= Math.ceil((BASE.x+BASE.halfWidth)/grid); i++) {
    peak = Math.max(peak, fieldElevation(i*grid,j*grid), fieldElevation(i*grid,(j+1)*grid));
  }
  bounds.push(`(and (<= ${Math.floor(j*grid)} z ${Math.ceil((j+1)*grid)}) (<= h ${Math.ceil(peak)}))`);
}
prove("The nominal coastal approach clears the terrain by at least 12 m to the threshold", "z h", `
  (assert (<= ${approachStart} z ${threshold}))
  (assert (or ${bounds.join("\n")}))
  (define-fun path () Real (+ ${BASE.height} (* ${FINAL_SLOPE} (- ${touchdownZ} z))))`,
  "(>= (- path h) 12)");

prove("Touchdown distances and lateral deviations stay within the strip in either direction", "d x z", `
  (assert (or (= d 1) (= d (- 1))))
  (assert (<= ${BASE.x - BASE.halfWidth} x ${BASE.x + BASE.halfWidth}))
  (assert (<= ${BASE.z - BASE.halfLength} z ${BASE.z + BASE.halfLength}))
  (define-fun along () Real (+ ${BASE.halfLength} (* d (- z ${BASE.z}))))
  (define-fun right () Real (* d (- ${BASE.x} x)))`,
  `(and (<= 0 along ${2*BASE.halfLength}) (<= ${-BASE.halfWidth} right ${BASE.halfWidth})
        (= x (- ${BASE.x} (* d right))) (= z (+ ${BASE.z} (* d (- along ${BASE.halfLength})))))`);

// Polhamus eq. 15 with s = sin(|alpha|), c = cos(|alpha|).
// This interval covers the 15° knot, including its mirrored branch.
prove("The reference delta lift increment rises through the knot", "p v s c", `
  (assert (and (> p 0) (>= v 0) (<= 0 s 0.5) (> c 0) (= (+ (* s s) (* c c)) 1)))
  (define-fun d () Real (+ (* p c (- 1 (* 3 s s))) (* v s (- 2 (* 3 s s)))))`,
  "(> d 0)");

// a, b are the endpoint slopes divided by the local secant. b is
// positive at the optional intermediate knot and zero at peak lift.
// verify:flight checks each interval of each aircraft against the bounds.
prove("Attached lift is invertible and matches both requested tangents", "a b x", `
  (assert (and (> a 0) (>= b 0) (<= (+ a b) 3) (<= 0 x 1)))
  (define-fun f ((t Real)) Real (* t (+ a (* t (+ (- 3 (* 2 a) b) (* t (- (+ a b) 2)))))))
  (define-fun d () Real (+ a (* 2 x (- 3 (* 2 a) b)) (* 3 x x (- (+ a b) 2))))`,
  `(and (= (f 0) 0) (= (f 1) 1)
        (= d (+ (* a (- 1 x) (- 1 x)) (* 2 (- 3 a b) x (- 1 x)) (* b x x)))
        (=> (< x 1) (> d 0)) (=> (= x 0) (= d a)) (=> (= x 1) (= d b)))`);

// y is the rise in CL over one interval, and m is the sum of the
// endpoint slopes times the angular width. The interval geometry stays
// fixed so that both are affine in actual flap travel.
prove("Every intermediate flap setting preserves the lift inversion bounds", "a b u v t", `
  (assert (and (< 0 a) (< 0 b) (< 0 u) (< 0 v)
               (<= u (* 3 a)) (<= v (* 3 b)) (<= 0 t 1)))
  (define-fun mix ((x Real) (y Real)) Real (+ x (* t (- y x))))
  (define-fun y () Real (mix a b))
  (define-fun m () Real (mix u v))`,
  "(and (> y 0) (> m 0) (<= m (* 3 y)))");

// Let h be the midpoint angular momentum and j the applied impulse.
// The change in kinetic energy is the midpoint rate dotted with dh.
// The change in half the squared momentum is h dotted with dh.
prove("The midpoint gyroscopic impulse changes neither spin energy nor momentum magnitude",
  "p q r hx hy hz jx jy jz k", `
  (define-fun dx () Real (- jx (* k (- (* q hz) (* r hy)))))
  (define-fun dy () Real (- jy (* k (- (* r hx) (* p hz)))))
  (define-fun dz () Real (- jz (* k (- (* p hy) (* q hx)))))`,
  `(and (= (+ (* p dx) (* q dy) (* r dz)) (+ (* p jx) (* q jy) (* r jz)))
        (= (+ (* hx dx) (* hy dy) (* hz dz)) (+ (* hx jx) (* hy jy) (* hz jz))))`);

// Differentiate atan2(w,u) in the rotating body frame, and clear its
// denominator. The controller fades this estimate below 30 m/s.
prove("Incidence rate includes both the flight path and roll/yaw coupling",
  "u v w ax az p q r", `
  (define-fun speed2 () Real (+ (* u u) (* w w)))
  (assert (>= speed2 900))
  (define-fun du () Real (+ ax (* r v) (- (* q w))))
  (define-fun dw () Real (+ az (* q u) (- (* p v))))
  (define-fun hold () Real (+ (* w ax) (- (* u az)) (* v (+ (* p u) (* r w)))))`,
  "(= (- (* u dw) (* w du)) (- (* q speed2) hold))");

prove("The unsteady normal force has a unique incidence rate in forward flight",
  "u scale free gain rate", `
  (assert (and (>= u 0) (> scale 0) (<= gain 0)))
  (assert (= (* scale rate) (+ free (* u gain rate))))`,
  "(and (> (- scale (* u gain)) 0) (= rate (/ free (- scale (* u gain)))))");

// Direction cosines a,b and s,c for angle of attack and sideslip.
prove("Wind-axis projections recover drag and the lift-axis load", "a b s c lift drag side thrust", `
  (assert (and (= (+ (* a a) (* b b)) 1) (= (+ (* s s) (* c c)) 1) (>= drag 0)))
  (define-fun x () Real (+ (* (- drag) b c) (* (- side) b s) (* lift a)))
  (define-fun y () Real (+ (* (- drag) s) (* side c)))
  (define-fun z () Real (+ (* (- drag) a c) (* (- side) a s) (* (- lift) b)))`,
  `(and (= (+ (* x b c) (* y s) (* z a c)) (- drag))
        (= (- (* (+ x thrust) a) (* z b)) (+ lift (* thrust a))))`);

// Induct over the rows of one clean drag column. At CL² = 0 the
// symmetric term equals cd0. Each new segment has slope m >= k > 0.
// x is the previous row's CL², y its symmetric term. This also covers
// extrapolation of the last slope, on either side of zero lift.
prove("The shifted drag polar stays above cd0 minus b²/(4k)", "cd0 k m x y cl b", `
  (assert (and (> k 0) (>= m k) (>= x 0) (>= (* cl cl) x) (>= y (+ cd0 (* k x)))))
  (define-fun symmetric () Real (+ y (* m (- (* cl cl) x))))
  (define-fun total () Real (+ symmetric (* b cl)))`,
  `(and (>= symmetric (+ cd0 (* k cl cl)))
        (>= (+ (* 4 k (- total cd0)) (* b b)) 0))`);

// After the last Mach column at fixed altitude, net thrust is constant.
// qS includes the actual speed squared. The solver starts with qS
// strictly above thrust / cdMin, where no angle can sustain the speed.
prove("Excess power is negative above the clean level-speed search bound",
  "qs thrust cd floor cosine", `
  (assert (and (>= thrust 0) (<= cosine 1) (> floor 0) (>= cd floor)
               (> qs 0) (> (* qs floor) thrust)))`,
  "(< (- (* thrust cosine) (* qs cd)) 0)");

// For x=k*|stick| and x>knee, the response increment is
// (x-knee)*a/(a+b*(x-knee)). Denominators are positive throughout.
prove("The reduced-authority stick response is strictly increasing and reaches exactly full travel",
  "k knee x y", `
  (assert (and (<= 1 k 6) (< 0 knee 1) (<= knee x) (< x y) (<= y k)))
  (define-fun a () Real (* (- 1 knee) (- k knee)))
  (define-fun b () Real (- k 1))
  (define-fun d ((v Real)) Real (+ a (* b (- v knee))))
  (define-fun n ((v Real)) Real (+ (* knee (d v)) (* a (- v knee))))`,
  `(and (> (d x) 0) (> (d y) 0)
        (= (n knee) (* knee (d knee))) (= (n k) (d k))
        (< (* (n x) (d y)) (* (n y) (d x))))`);

// Over a lag interval of duration u*tau, its remaining gap is at
// most rate*tau. Assume the analytic bound 0 <= 1-exp(-u) <= min(u,1).
prove("A surface can change from rate limiting to lag inside one step", "gap rate slew tau u gain", `
  (assert (and (> rate 0) (>= slew 0) (> tau 0) (>= u 0) (<= 0 gain 1) (<= gain u)))
  (define-fun left () Real (- gap (* rate slew)))
  (assert (<= 0 left (* rate tau)))
  (define-fun travel () Real (+ (* rate slew) (* left gain)))`,
  "(and (<= 0 travel gap) (<= travel (* rate (+ slew (* u tau)))))");

prove("A surface update respects rate and travel, and never overshoots the demand", "a b r dt", `
  (assert (and (<= (- 1) a 1) (<= (- 1) b 1) (>= r 0) (>= dt 0)))
  (define-fun step () Real (* r dt))
  (define-fun error () Real (- b a))
  (define-fun change () Real (ite (> error step) step (ite (< error (- step)) (- step) error)))
  (define-fun next () Real (+ a change))`,
  `(and (<= (- step) change step) (<= (- 1) next 1)
        (<= (* (- b next) (- a next)) 0))`);
