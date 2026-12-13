# Checking flight and damage

Start with `npm run test:sim` for flight-model work. It covers the rigid body,
aerodynamics, propulsion, trim, control laws and flight envelope, plus the
three course contact cases. Use `npm run verify:flight` for longer flight
traces and `npm test` for the full suite. Run these from the repository
root. None of these commands opens a browser.

| Command | What it checks | Additional tools |
| --- | --- | --- |
| `npm test` | Fixed-step dynamics, complete mission flights, aircraft geometry, damage, network and replay behaviour | None after `npm install` |
| `npm run verify:audio` | Audio transitions and peak levels in rendered PCM | Optional native Node audio library, see below |
| `npm run verify:flight` | Mode agreement, lift inversion and wind-axis work | None after `npm install` |
| `npm run verify:taxi` | Ramp to runway, steering, braking and wheel clearances on all nine aircraft | None after `npm install` |
| `npm run verify:physics` | Exact-real properties of the equations | `z3` on PATH |
| `npm run verify:shaders` | Compilation and linking of the GLSL ES shader pairs | `glslangValidator` on PATH or the executable named by `GLSLANG_VALIDATOR` |

To install the optional audio verifier locally, run
`npm install --prefix .scratch/verify-audio --no-save --ignore-scripts node-web-audio-api@2.3.0`.
The verifier runs in Node. The game has no dependency on this package.

## Taxi route

The taxi check drives the unmodified simulation with ordinary control inputs.
It follows the apron lead-out, both turns and the connector to runway 36,
then brakes to a stop. The 27 runs cover 20%, 60% and full fuel. The test
checks every wheel centre at 40 Hz and 16 points spaced around a 10 m
circle at 4 Hz. These are sampled clearances for the tested driving path.
Heading is measured in the horizontal plane when the wheels stop. The
check then holds the brakes for three seconds and verifies strut travel,
settled attitude, speed and displacement. Steering and throttle commands
come from the test pilot.

## Browser checks

Run `npm run check:viewer` for local WebGL checks in Chromium and WebKit.
The checks compare GPU coastline samples with terrain heights, move the
camera with the wind and check the horizon. A controlled weather field
isolates the sunlight blocked by each cloud layer, canopy reflections and
the return to the original lighting after rewind. The shadow test checks
six surface angles at two heights with clear glazing and opaque panels.
The edge tests compare aircraft silhouettes
and markings with a nine-sample reference. The last check measures the
root mean square difference in display RGB on changed pixels. It requires
at least a 10% improvement in both views. These checks do not measure
frame rate or rule out all visual defects.

The pavement check compares both halves of the rendered airfield to the
wheel contact map and tests the reading direction at each holding point.
The structure check compares all three cached shadows to independent
renders from the sun and checks the texture dimensions.

Run `npm run check:mobile` for preflight and touch interaction checks.
Both commands need Playwright's Chromium and WebKit installations.

## What is proved

[physics.ts](physics.ts) uses quantifier-free nonlinear real arithmetic. Each query
first requires a satisfiable set of assumptions. It then adds the negation of the
claim and requires an unsatisfiable result. An unknown result, solver timeout
or missing executable fails the check.

- The reduced-authority pitch schedule increases all the way to the
  stick stop. An actuator moving toward a bounded demand cannot overshoot
  or exceed its travel or rate limit in one time step. The combined
  slew and lag check assumes the bound 0 ≤ 1 − exp(−u) ≤ min(u,1) for
  nonnegative elapsed time in units of the actuator time constant.
  A separate proof
  checks monotonic travel about the trim point between unequal stops
  when the mechanical channel has no damper or servo input.
- Each attached-flow lift interval has positive interior slope and
  matches its endpoint tangents, subject to bounds checked for every
  aircraft. The reference delta curve increases through 15°. In wind
  axes, only drag does work along the relative velocity. The pitch-rate
  reference follows from differentiating the incidence angle in rotating
  body axes above the low-speed fade. A finite difference checks the
  implementation against a rotating aircraft in a steady wind.
  The additional normal force proportional to incidence rate has a unique
  simultaneous solution for forward flow and nonpositive gain. A numerical
  check substitutes that force back into the kinematic equation.
- In clean level flight, if the smallest slope of the symmetric drag
  curve in squared lift is k > 0 and the signed linear term is b CL,
  total drag coefficient is at least CD0 − b²/(4k). This holds segment
  by segment and on the final extrapolation. The table checks require
  a positive lower bound. Past the last Mach sample, thrust is constant
  and drag exceeds it once dynamic pressure times area times this bound
  exceeds thrust. This bounds the performance search for either sign of lift.
- For every fuel fraction the inertia tensor and the implied matrix of
  mass second moments are both positive definite. This checks the
  triangle inequalities and the cross term. Each linear segment is
  checked separately, including the inertia of the additional fuel.
  A separate numerical test
  stretches a set of point masses and independently sums their moments.
  At the midpoint, the gyroscopic impulse contributes no work and
  no change in the magnitude of angular momentum. The numerical tests
  below check the nonlinear solve and the direction of momentum in world axes.
- Each bounded opposing impulse cannot add kinetic energy. The tyre updates
  stay in the grip circle, and the paired update is feasible for both the
  rolling and bearing constraints.
- The normal reaction is unilateral. Accounting for the spring's potential
  energy, the continuous strut law cannot supply power. The nominal static
  reactions support the weight and balance pitch. For the post-impact
  visual, folding a strut preserves its length and places the axle a tyre
  radius above the terrain plane when that position is reachable.
- The graded area contains all terrain triangles that intersect the runway.
  The road bounds clear the strip. The nominal approach line clears the
  sampled terrain by at least 12 m up to the threshold, across the runway
  width. The signed centreline offset and threshold distance stay within
  the strip for a touchdown in either direction.
- Grabbing the touch stick anywhere on the knob starts at neutral. The
  initial deflection is monotone from centre to edge and the stored offset
  always leaves enough space to reach full travel.
- Projection and placement are inverse operations on each map axis. Zoom
  preserves the point under the pointer when the pan limits allow it.
  A swept ring crossing lies on the segment, includes its end and excludes
  its start. All valid passages fit inside the free flight area.
- The surface loss rule preserves pristine surfaces and bounds remaining
  health. Heat stays between its target and its old value for every possible
  exponential decay factor. Mirroring wing damage preserves lift and reverses
  the asymmetric roll term.
- The first-moment calculation preserves the combined centre of mass and its
  inherited motion. Equal and opposite separation impulses applied at the same
  point preserve angular momentum, including the orbital terms.

The proofs apply to the stated real-valued equations. The TypeScript code
uses floating point and integrates in finite time steps. Additional tests
exercise that implementation.

## What is measured

- [Control tests](../../test/pilot-controls.test.ts) exercise all ordered
  pairs of key swaps, analogue input at four update rates and the return
  from temporary camera offsets. [Touch tests](../../test/touch.test.ts)
  check that looking around leaves the stick, rudder and throttle live.
- [Flight interface tests](../../test/flight-ux.test.tsx) render static React
  markup and check menu choices, keyboard shortcuts, controller transitions,
  warnings, sound events and instrument clearances. They run the opening
  ticks and record replay frames for all 64 Air Quake aircraft pairings.
- The F-5 starts with an estimated 1.5° of nose-up tail trim. The
  [landing test pilot](../../test/flight-start.test.ts) uses the pitch
  inertia, stability slope and gearing to anticipate the response of
  a direct linkage. All aircraft share the same touchdown thresholds.
- [Control law tests](../../test/control-laws.test.ts) check actuator
  reversals, anti-windup, the pitch schedule at 16 pressure-to-weight
  ratios, and the actual pitch rate at 50 m/s after 60 simulation steps.
  The load loop uses specific force projected onto the lift axis. This
  includes the normal component of thrust. Drag and lateral force drop
  out of this projection. Body-axis load remains the cockpit and structural
  reading. A balanced level trim must leave the load integrator stationary.
  The low-speed trim check measures drift for four seconds, then checks
  the response to forward stick on every aircraft. The liftoff check
  measures the first 100 ms of pitch response to a sustained light pull
  on all nine aircraft. It checks for positive climb a second later.
  The F-15 and all three deltas distinguish a clean rotation from a physical
  tailstrike. In a slow roll, jets with electronic roll commands must respond in both directions,
  keep sideslip below half the departure threshold and stop within 10°/s
  of zero one second after release. A three-second control trace at 60, 120 and 240 Hz must converge in
  position, velocity, attitude and angular rate toward a 480 Hz run.
- [Flight verification](flight.ts) includes 972 stress runs spanning six
  speeds, three altitudes and six stick positions on each aircraft.
  Several initial conditions cannot hold level flight. The check prints
  peak loads and detected departures and requires finite dynamics, unit
  quaternions and bounded actuators. A departure alone is a valid result.
- [Propulsion and trim tests](../../test/propulsion-trim.test.ts) check
  fuel conservation through engine shutdown, transitions across the power
  range at multiple time steps, and trim residuals at both attainable and
  unattainable conditions. Fuel flow uses the [TSFC definition](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/specific-fuel-consumption/)
  at both military and maximum power. Each rating describes the whole
  engine. Partial afterburner interpolates between the two mass flows
  at the current altitude and Mach. The TSFC values themselves are held
  constant as an approximation. Twin engines share one aggregate model.
- [Start and checkpoint tests](../../test/flight-start.test.ts) check the
  initial force and moment balance for 1,458 air starts. The matrix covers
  nine jets, two positions and every selectable fuel percentage. A test
  pilot flies 27 approaches to landing. Restored flights replay the same
  control sequence for 600 more ticks and require exact state equality.
- [Flight log tests](../../test/flight-review.test.tsx) simulate a two-hour
  trace, compare instrumented and uninstrumented states, verify exact
  touchdown samples after thinning, and check the runway paint and lights.
- [Loadout tests](../../test/loadout.test.ts) round-trip all 128 combinations
  of aircraft and mission stations through the setup URL and check restart
  isolation. [Cue tests](../../test/hud-cues.test.ts) check clipping at six
  viewport sizes, all 360 integer connector angles and independence of the
  navigation symbol from the selected item. These geometry and state tests
  cannot measure perceived colour, text readability or pointer capture.
- [Free flight](../../test/free-flight.test.ts) checks in-place edits and
  independent snapshots, all 360 integer ring headings and a full layout
  batched into three instanced meshes. [Chart checks](../../test/flight-map.test.ts)
  compare the chart with both terrain triangles in each editable cell and
  cover pointer transforms, pinch zoom, labels, controller input and storage.
  The circuit tests also land all nine jets, stop, then take off and climb
  again in the same session.
- [Runway state tests](../../test/runway-model.test.ts) cover all 2,460
  gear combinations and exhaust the reachable graph, including reversals.
  [Wheel tests](../../test/wheel-contact.test.ts) check impulse energy
  including wheel spin, terrain gradients and contact geometry.
- [Mission flights](../../test/mission-flight.test.ts) fly all nine jets from
  rest through takeoff, the route and landing. Merely passing the objectives
  cannot give credit. The pilot, route and control inputs exist only in the tests.
  [Course tests](../../test/course-contact.test.ts) cover misses, damage to
  the touched part and mission completion after recovery.
  [Sortie checks](../../test/sortie.test.ts)
  compare the full clean aircraft state in mission, free flight and the
  actual duel loop against the standalone step. [Flight verification](flight.ts)
  runs 30 seconds at an initial 10 km and 18 seconds starting at 6 km.
  Each trace passes through inverted flight. The 51,840 comparisons per
  mode use exact equality. This checks consistency across modes. A game
  can be consistent across modes and still have inaccurate aircraft data.
- [Rigid-body checks](../../test/rigid-body.test.ts) compare free fall and
  symmetric-top precession with their analytic solutions. A ten-second
  tumble at 120 Hz must conserve spin energy and world angular momentum
  within a relative error of 1e-9 for every aircraft. The
  [midpoint principle](https://mujoco.readthedocs.io/en/3.8.0/computation/index.html#gemidpoint)
  applies to free motion with fixed inertia. Aerodynamic moments can do
  work, and a contact impulse changes both linear and angular momentum.
  [Aerodynamic checks](../../test/aerodynamics.test.ts) cover the zero-angle
  intercept, inverse lift, flow reversal and moving air. They also check
  that each tabulated rate derivative is reproduced at its sample angles
  and leaves the zero-rate polar unchanged. The flight verifier
  samples 120,213 combinations of aircraft, incidence and sideslip and
  checks the work done by the simulated forces.
- [Asset tests](../../test/asset.test.ts) measure the GLBs. They check that
  cutting the airframe preserves skin area and material coordinates. The
  retained collision hull follows the skin and exposed torn edges in all
  eight combinations of left wing, right wing and vertical tail loss. The convex hull distance bounds clearance error to 5 cm against
  any single plane, in any attitude. A separate drop test measures every visible
  fragment vertex against an inclined surface after settling.
- [Damage tests](../../test/damage-model.test.ts) check progressive failure,
  power loss, fire, flight after pilot loss, recoil, frame-rate independence,
  trail lifetime, camera framing, restart and the choice to open the result. [Network
  tests](../../test/online.test.ts) send messages through JSON with delay and
  jitter, then check both seats and the rematch.
- [Audio checks](audio.mjs) render the actual mixer with repeatable input
  noise at 44.1 and 48 kHz. They check engine shutdown, ring airflow, a single onset
  during a held cue, external airflow, contact, peak levels and silence
  on the results screen. They cannot assess the perceived sound on a
  particular speaker or headset.
- [shaders.mjs](shaders.mjs) collects Three's expanded shader text and invokes
  an offline compiler. It renames Three's private `average` helper in the
  compiler input to avoid a reserved name in glslang. These checks cannot
  measure device frame time, blending, layout or input feel.

## Model limits

The runway solver uses the existing six-degree-of-freedom integrator and
adds wheel loads and tyre impulses. The handling of strut reactions and
accumulated impulses draws on [JSBSim's ground-contact model](https://jsbsim-team.github.io/jsbsim/classJSBSim_1_1FGLGear.html)
and [Box2D's discussion of projected Gauss–Seidel](https://box2d.org/posts/2024/02/solver2d/).
The strut dimensions, grip, damage response and fragment masses are game
estimates. The damage model tracks sections. The mark within each section
is a visual approximation. A loose piece uses scalar rotational inertia,
projected area for drag and a local terrain plane. Sharp terrain changes
within a fragment's footprint can exceed the single-plane bound.

The score, event log and replay stop at the authoritative last tick.
Inspection then runs on its own clock. An intact disabled aircraft continues
with copied flight state and neutral stick and pedals. Broken pieces have
separate visual rigid bodies. Neither path writes back to the match.

## Estimating rates from game geometry

The F-5 and MiG lateral tables and the two delta rate tables use an offline
[vortex-lattice calculation](https://aerosandbox.readthedocs.io/en/develop/autoapi/aerosandbox/aerodynamics/aero_3D/vortex_lattice_method/index.html)
with AeroSandbox 4.2.10. The reference is the in-game centre of gravity.
The geometry uses the published spans and chords plus positions from
the Blender mesh. Each surface uses ten spanwise panels per section and
six chordwise panels, with the wake parallel to the aircraft centreline.
At each angle, central differences use ±0.001 in each nondimensional
body rate, normalized by span for roll and yaw and mean aerodynamic
chord for pitch, divided by twice airspeed.

These estimates apply to attached flow. The calculation omits the body,
viscosity, vortex breakdown and time-dependent flow. It underpredicted
pitch damping on the three reference aircraft. The F-5 uses the related
F-5A's pitch derivatives, projecting the lift increment into body axes.
Its pressure gearing, cross inertia and the way inertia scales with
fuel remain estimates.

## Delta wings at low speed

The Mirage and Gripen tables use 5.50 m and 3.80 m reference chords.
These are steady, low-speed estimates. Pitch damping is particularly
uncertain because oscillating wind-tunnel models also respond to changing
incidence. [NASA TP-1291, figure 32](https://ntrs.nasa.gov/api/citations/19780025107/downloads/19780025107.pdf#page=76)
compares a related tailless wing with and without foreplanes.

For lift, the same planforms with 13 × 8 panels give slopes of 2.45 and
3.00 per radian by differencing at ±0.1°. The vortex coefficients 3.24
and 3.32 are approximate readings from [Polhamus, figure 9](https://ntrs.nasa.gov/api/citations/19670003842/downloads/19670003842.pdf#page=12).
A cubic matches equation 15 in value and slope at 0° and 15°. The tests
compare intermediate values to the formula. The extension to negative
incidence mirrors the lift increment. Above 15° the model joins the
existing peak smoothly. The canard delta is an approximation to the
sharp delta in the paper. The polar includes the assumed net effect of
automatic camber and trim. For the Mirage and Gripen that reference is the
leading edge on its clean schedule, and [the README](../../README.md#high-lift-and-ground-effect)
describes the increments when it leaves it.

As a check on approach, the tests solve for incidence at representative
masses on a 3° descent. [Dassault](https://www.dassault-aviation.com/en/defense/customer-support/operational-aircraft/mirage-2000/)
lists 140 knots. A [Mirage pilot](https://noelsramblings.blogspot.com/2023/09/cat-iii-landing-on-mirage-2000.html)
reports 13°. A [Czech Gripen account](https://czechairforce.com/news/alternativni-systemy-pristrojoveho-pristani-na-letounech-gripen/)
gives 12° on a normal approach and about 270 km/h at touchdown.
The sources omit matching masses, and touchdown speed can differ from
approach speed. These checks constrain the scale of the estimates.

## High-speed flight

The [engine](../../src/sim/engine.ts) blends the low-speed approximation
into [thrust curves](../../src/sim/thrust-curves.ts). Each altitude row has
its own Mach range. Between rows the simulation interpolates net thrust
in ambient pressure. It holds the last Mach sample outside each row and
scales thrust with pressure above the highest row. The low-speed density
fits continue in proportion to pressure above the tropopause. These
extrapolations are estimates. A lookup boundary never limits velocity.

[Drag polars](../../src/sim/mach-drag.ts) give the complete clean drag
coefficient. The solver interpolates the symmetric part in Mach and squared
lift coefficient, extending the final slope at high loads. For an offset
polar it adds a signed term proportional to lift. Gear and flap drag still
add to the clean value. Ground effect acts on the induced part.

### F-15C

[NASA TM-86042, fig. 2](https://ntrs.nasa.gov/api/citations/19860014116/downloads/19860014116.pdf#page=11)
is a flight-derived F-15 polar used for a research aircraft. The game
blends it in from Mach 0.6 to 0.85. The same report's
[fig. 6](https://ntrs.nasa.gov/api/citations/19860014116/downloads/19860014116.pdf#page=15)
gives estimated maximum thrust for an engine derivative at six altitudes.
Each trace is normalized to the game's installed static thrust of roughly
96 kN per engine. The C model and those research aircraft differ.
The [F-15C comparison in TP-3414, fig. 23](https://stanford.edu/~cantwell/AA200_Course_Material/NASA_Tech_paper_3414_X29_performance_1994.pdf#page=51)
shows higher drag at Mach 1.3. Its exact configuration is unspecified.
The fuller lift-dependent surface from TM-86042 supplies the clean estimate.

The [checks](../../test/high-speed.test.ts) compare net thrust with
[Ray et al., fig. 11](https://ntrs.nasa.gov/api/citations/19860019465/downloads/19860019465.pdf#page=32)
and compare the level-flight equilibrium at 40,000 ft with 15 seconds of
integration. The [Dryden acceleration comparison](https://ntrs.nasa.gov/api/citations/19950026596/downloads/19950026596.pdf#page=4)
is a separate sanity check. The reported baseline is about 174 seconds.
Game results vary with fuel mass. The plotted net propulsive force includes
[installation and trim drag](https://ntrs.nasa.gov/api/citations/19940006733/downloads/19940006733.pdf#page=8),
so it cannot directly validate the thrust column.

### MiG-29A

The [MAI dissertation, fig. 3.9](https://mai.ru/upload/iblock/e89/47gqynomntabe3orm5268ltgogsazski/METODIKA-FORMIROVANIYA-OBLIKA-SAMOLETA-S-UCHETOM-VEROYATNOSTI-DOSTIZHENIYA-ZADANNYKH-LETNO_TEKHNICHESKIKH-KHARAKTERISTIK.pdf#page=61)
provides available thrust. Its required thrust trace includes external
drag and is excluded. The game normalizes the curves to the study's
16,000 kgf reference and uses the pressure law on p. 59 above 11 km.
The 15 km trace agrees near Mach 1.5 but shows about 15% more thrust
at Mach 2.35. That spread matters when interpreting the upper envelope.
Figure 4.26 on p. 106 supplies zero-lift drag for 38 m². The induced
term retains the span-efficiency estimate. Tables 3.17–19 check three
pairs of thrust and drag readings between 1 and 11 km. The simulated
clean equilibrium at 11 km is about 5% above the
[published speed at altitude](https://www.mo.gov.cz/avis/publikace/pulstoleti_migu/komplet.pdf#page=21).

### Su-27S and J-10A

Both use normalized AL-31F estimates with their respective static ratings
and engine counts. Dry thrust follows the reference trace in
[Sha, fig. 2.5](https://mai.ru/upload/iblock/ca2/20190901-Dissetratsii-SHa-Mingun-_2_.pdf#page=65).
[Yu et al., fig. 2](https://mdpi-res.com/d_attachment/machines/machines-13-00860/article_deploy/machines-13-00860.pdf#page=6)
shows a similar trend at 11 and 15 km. For augmented power,
[table 1 of CN115659520A](https://patentimages.storage.googleapis.com/3f/69/16/4af1f7b41c92a2/CN115659520A.pdf#page=6)
lists four airborne points with limited provenance. Three anchor the
estimate. The 20 km point is a check on pressure scaling. The unmeasured
sections borrow the subsonic trend of the MiG and the high-Mach plateau
of the dry curve. Differences between inlets are unresolved.

The Su-27 subsonic minimum draws on
[Orenburg State, p. 116](https://elib.osu.ru/bitstream/123456789/10096/1/3183_20120625.pdf#page=116).
The transonic rise and subsequent decline are estimates. At the
[published 2,500 km/h](https://assets.publishing.service.gov.uk/media/5a75619f40f0b6360e473ad3/1996_AFM_Vol_2_Gen_En_Mob_Pt_2_OET.pdf#page=177)
at 11 km, the modeled thrust, 62 m² reference area and dynamic pressure
imply a total drag coefficient near .028. This constrains the estimate
and cannot independently validate it. The J-10A keeps its separate
canard-delta drag estimate.

### F-16C and F/A-18C

[NASA TP-3414, figs. 23–25](https://stanford.edu/~cantwell/AA200_Course_Material/NASA_Tech_paper_3414_X29_performance_1994.pdf#page=51)
and table 5 give drag, maximum lift-to-drag ratio, curvature and the
Mach 0.9 polar. At Mach 0.9 the minimum drag occurs at positive lift.
The game uses the 1, 2 and 3 g readings. Its checks use the intervening
1.5 and 2.5 g points. At Mach 0.6 and 1.3 the offset follows from the
minimum of drag divided by lift for a shifted quadratic. The intermediate
transonic samples are estimates.

For the F-16 above Mach 1.3, the
[wind-tunnel comparison in TP-3355](https://ntrs.nasa.gov/api/citations/19930022544/downloads/19930022544.pdf#page=101)
constrains minimum drag and maximum lift-to-drag ratio. Assume minimum
drag at a lift coefficient of .05. The Hornet uses an estimated decline in
zero-lift drag past the measured range, informed by the Eagle curve.

The F-16 uses the transonic and supersonic shapes from the
[F110 model in NASA CR-201651, appendix B](https://ntrs.nasa.gov/api/citations/19970017364/downloads/19970017364.pdf#page=34).
The game interprets settings 87 and 130 as dry and full power, scales the
net forces in lbf against the respective nominal ratings and applies the
same installation loss as at low speed. The report models a generic
aircraft and has lower static thrust than the
[GE rating](https://www.geaviation.com/sites/default/files/datasheet-F110-GE-129.pdf).
The blend preserves the tested subsonic response. Samples with implausible
off-design thrust are omitted.

### Hornet and Gripen engine estimates

[NASA TM-4140, table 2](https://ntrs.nasa.gov/api/citations/19900002425/downloads/19900002425.pdf#page=13)
compares two F404-GE-400 thrust calculations. Six weight-flow readings
anchor each rating. The area-pressure results provide a check. The
remaining samples, including all sea-level values, are estimates. The
ratios use 10,600 and 16,000 lbf. Scaling them to the Hornet and Gripen
ratings omits differences between the GE-400, GE-402 and RM12 installations.

The Gripen uses the drag increment of the complete canard-delta model
in [NASA TP-2580, fig. 16](https://ntrs.nasa.gov/api/citations/19860014090/downloads/19860014090.pdf#page=60)
above its own subsonic drag. That experimental model has a lower aspect
ratio. The game estimates the onset through the gap in the measurements.
[Saab's fact sheet](https://www.saab.com/globalassets/products/aeronautics/gripen-c-series/gripen_c_factsheet.pdf#page=1)
gives a high-altitude speed check but does not specify a flight-test polar.

### F-5E

[Roth's installed power diagram, fig. 3](https://repository.gatech.edu/server/api/core/bitstreams/3ff2e0b9-2e7f-4671-b250-e947dded9a0f/content#page=3)
estimates shaft-equivalent propulsive power for one J85-GE-21. Divide
mechanical horsepower by true speed in m/s and multiply by .7457 for kN.
The first sea-level contour is about 19.7 kN near Mach .118. This sets
the reference for scaling the installed curves to the game's static rating.
Interpolating between the 30,000 and 40,000 ft rows gives a check against
the intermediate contours at 11 km. Dry thrust retains the generic estimate.

Sum the friction and wave drag near 36,000 ft in
[Roth's clean F-5E drag plot, fig. 2](https://repository.gatech.edu/server/api/core/bitstreams/f662b597-d70b-4d57-94fd-9bc4a98c84a6/content#page=6).
The fit omits Reynolds-number variation with altitude. The simulated clean
aircraft can sustain Mach 1.43 at 32,000 ft. A standard F-5E accompanied
[NASA's sonic boom experiment at that speed](https://www.nasa.gov/wp-content/uploads/2020/03/QuietingtheBoom-ebook.pdf#page=236)
following a descent. That observation does not establish a level-flight
maximum. The model reaches about Mach 1.53 at 40,000 ft at the reference
mass, below the [Swiss figure of Mach 1.64](https://www.vtg.admin.ch/de/patrouille-suisse-tiger).

### Mirage 2000C

The M53-P2 estimates use the solid curves in
[Roux, fig. 5.7](http://www.elodieroux.com/ReportFiles/ModelesMoteurVersionPublique.pdf#page=183).
These are analytical estimates of uninstalled thrust. Equation 5.2
supplies the supersonic pressure recovery. The table ends at Mach 2.2.
The drag increment comes from a different
[tailless delta in free flight, fig. 12](https://ntrs.nasa.gov/api/citations/20090022754/downloads/20090022754.pdf#page=43).
Beyond Mach 1.46 the estimate follows the shallow decline of the
canard-delta experiment. [Dassault's published speed](https://www.dassault-aviation.com/en/defense/customer-support/operational-aircraft/mirage-2000/)
provides a broad check. The plateau in thrust beyond the data is uncertain.

## J-10A flight estimates

The [clean J-10A](../../src/sim/j10-flight.ts) uses the same integration,
wheel contacts and actuator solvers as the other aircraft. Its dimensions
and load limits come from [Vayu IV/2020, p. 35](https://www.vayuaerospace.in/Issue/202010071813439609.pdf#page=37).
The 33 m² reference area and 9.75 m span set the coefficient scales.
The [three-view](https://commons.wikimedia.org/wiki/File:Chengdu_J-10.svg)
gives a mean chord of about 4.62 m from the integral of squared local
chords. The centre of gravity is estimated 1.33 m aft of the model origin.

Empty weight and engine ratings differ across published sources and variants.
The game uses the early single-seat estimate of 8,890 kg empty with 3,200 kg
of selectable fuel from [Sina’s account of exhibition data](https://mil.sina.cn/sd/2019-05-14/detail-ihvhiews1757107.d.html?vt=4).
Vayu lists 9,750 kg. The [AL-31F ratings](https://airshow.ru/expo/696/prod_1002_r.htm)
approximate the [AL-31FN installation](https://roe.ru/pdfs/pdf_4785.pdf#page=1).
The weight distribution, installation losses and fuel flow are estimates.
The drag table samples the original J-10A estimate with a peak of .0445
at Mach 1.08 and a gradual decline. There is no measured J-10A polar here.

Reproduce the low-speed derivatives with
`uv run --with aerosandbox==4.2.10 python tools/verify/j10_lattice.py`.
The [script](j10_lattice.py) uses the wing, foreplanes and fins at 90 m/s.
It excludes the fuselage, viscosity and separation. At 13 × 8 panels per
section the lift slope from ±0.1° is 3.25 per radian. The rate derivatives
use central differences of ±0.001 in nondimensional body rates. A separate
lattice measures the effects of ±2° control movements. The canards and
elevons deflect in opposite directions in pitch.

The nonlinear lift curve follows the delta-wing approximation above. The
4% relaxed static margin, feedback gains, surface travel and 12° approach
incidence are simulation assumptions. Load commands drive the actuators.
Transient acceleration can exceed the command during rapid reversals.
No manufacturer control laws or flight-test traces are available here.

## Unsteady pitch response

The Su-27 estimates use layout 1 of [Byushgens, section 8.2](https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/182.webp).
The [rate conventions](https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/198.webp)
use chord divided by speed for pitch, so the pitch derivatives double
for this solver's normalization. Normal force and yaw change signs with
the body-axis convention. The scan of the normal-force derivative due to
incidence rate is unclear, so the estimate uses 1.5 in source units.

The pitch oscillation includes both body rotation and changing incidence.
The fitted pitch-rate column subtracts the separate incidence contribution
so the simulation counts it once. Near zero speed the incidence derivative
fades with the squared longitudinal speed. The force calculation uses
acceleration in the current step, before tyre impulses. The profile assumes
steady wind within the step, neutral static stability at low Mach, and a
positive product of inertia in the scaled model. The lateral curves are
effective damping estimates. They omit a separate sideslip-rate response.
