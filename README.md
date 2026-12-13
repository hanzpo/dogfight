# Dogfight

Fly one of nine jets in a browser. Take on a solo mission, find a quick
match, invite a friend, or train against a computer pilot. The Lab also lets you compare AI pilots
with the same aircraft, telemetry and flight controls.

**Live: https://dogfight.hanzpo.com**

```bash
npm install
npm run server     # API, providers, results        (port 8787)
npm run dev        # viewer                         (port 5173)
```

For local multiplayer, run `npm run dev:online` in a third terminal.
Scripted pilots work without provider keys.

| | |
|---|---|
| `src/sim/` | 6-DOF flight model, ballistics, damage, terrain, scoring |
| `src/agents/` | Action schemas, the tactical autopilot, scripted baselines |
| `src/viewer/` | Three.js scene, terrain, effects, the five cameras |
| `src/ui/` | Flight display, tactical overlay, leaderboard, matches, replay |
| `server/` | Provider adapters, match runner, accounts, HTTP API |
| `worker/`, `wrangler.toml` | The same API on Cloudflare |
| `server/store/sql.ts`, `worker/results.ts` | Shared SQLite schema, ratings and compressed replays |
| [`tools/verify/`](tools/verify/README.md) | Flight equations, collision geometry and offline shader checks |
| `tools/ui-check/` | Browser check (Chromium + WebKit, 1x and 2x) |

## Jev

Jev is not asked to write an answer. It answers typed questions about a state,
and returns each answer already shaped, with a probability distribution and a
calibrated confidence. The adapter asks four at once, one round trip:

| Question | Primitive | Why that one |
| --- | --- | --- |
| Which manoeuvre? | `choice` | One of thirteen named things to do |
| How hard to pull? | `score` | A position on a rubric, returned continuously -- 3.4 of 4 is 7.8 g, which no menu of detents could say |
| How much thrust? | `score` | The same, mapped to throttle |
| Would a burst hit? | `noul` | A yes/no whose honest answer is a probability |

Confidence is used rather than discarded: below a threshold the previous
manoeuvre is held, because a guess is not a reason to abandon a plan mid-fight.
The distributions are drawn live in the details panel.

Two things about the mapping were worth measuring. A score is a
probability-weighted mean, so an uncertain answer lands in the middle of
whatever scale it is mapped onto: an even 1..9 g put every uncertain answer at
4 g, which in a 9 g aeroplane cannot stay inside anybody, and every merge ended
ten kilometres apart. The rubric's rungs are not evenly spaced in g, because
four of the five describe a jet that is turning and one does not. And the
trigger is asked strictly but answered generously -- demanding a perfect
solution rather than a plausible one cut the rounds fired by seventy per cent
and the hits to none.

Where that leaves it, over ten matches against `energy-fighter`: **5-5**, with
twenty-five hits and ten seconds spent with the nose on the bandit. The
scripted pilot had not been beaten once before this.

Three things got it there, and the order is not the order anyone would guess.
The manoeuvre criteria now describe *when* each manoeuvre is the answer rather
than what it does -- a `choice` matches the state against its criteria, and
written as mechanics a head-on merge read as a reason to break, which threw
away a gun solution eighteen metres from a hit. The stick moves at a finite
rate, so a command is no longer a step, and a steadier gun platform is worth
more than it sounds. And the briefing reports bank angle, roll rate and where
the controls already are, none of which it used to say.

Two changes were measured and rejected. Tightening the trigger traded
twenty-five hits for fourteen to gain one win in eight, which is a coin flip
bought with a real loss. And asking the manoeuvre in one call and then the
commitment, power and trigger in a second call conditioned on it -- which fixes
a genuine incoherence, because System One answers every question in isolation,
so "how hard through that manoeuvre" had no manoeuvre to refer to -- came out
1-7 with no hits at all from 429 rounds. Naming the plan colours the trigger,
and the trigger should be answered from the gun solution alone. The isolation
is a feature.

## Why the model names manoeuvres instead of moving the stick

The obvious design is to let the model set pitch, roll and yaw directly. It was
built and measured, and it does not work. Over the same matches against
`energy-fighter`:

| | stick | manoeuvres |
|---|---|---|
| Record | 0-4 | 2-6 |
| Hits | **0 from 1,144 rounds** | 10 from 206 |
| Time on target | 0.0 s | 1.8 s |

The failure is one column of the decision log: the roll command alternates sign
on nearly every decision. A control position chosen once a second and then held
is an open loop with a one-second dead time, so the jet rolls hard one way,
overshoots while nobody is looking, and rolls hard back. It is the ordinary
reason a language model belongs in the outer loop of a controller and not the
inner one. The autopilot behind a named manoeuvre *is* that inner loop, closing
at 120 Hz against a goal the model sets.

Five things were tried and none of them fixed it. Asking each axis as a single
signed score collapsed every axis to centre, because a score is a
probability-weighted mean and the mean of "full left" and "full right" is
"centred". Splitting each axis into a direction (`choice`, which cannot average
across its options) and a magnitude (`score`, where a mean is meaningful) gave
real signed deflections and did not stop the oscillation. Nor did running Jev
at 5 Hz, which its 180 ms latency allows; nor telling it the bank angle, roll
rate and current stick position, which the briefing had never reported; nor
rate-limiting the stick, which fixed the *look* of it completely and changed
nothing about the flying.

Two of those became permanent because they are right on their own terms: the
briefing reports attitude and where the controls already are, and the stick
moves at a finite rate. The stick interface itself is gone.

## Fox 2

Guns only is the default, and every benchmark was flown that way. The live
page can also load each jet with two AIM-9Ms and thirty flares (**Weapons ·
Guns + 2 × AIM-9M**). Launch with X or LB, dispense flares with C or B.

It is an AIM-9M and not an AIM-9X on purpose: a seeker that can look far off
the nose turns every merge into whoever gets tone first.

- **Seeker.** Before launch the seeker is slaved to the nose and sees only 6°
  around it, so you have to point at the bandit to get tone. You hear a growl
  as heat comes into view and a steady tone once it locks. After that it
  tracks on its own out to 40°. It sees a tailpipe much better than a nose,
  and afterburner better than idle. At military power it locks from about
  8 km dead astern and about 2.5 km head-on.
- **Missile.** It flies proportional navigation and bleeds speed hard when it
  turns. It loses the track past its gimbal limit or when the line of sight
  moves faster than it can follow. It bursts on a 9 m proximity fuze. Against
  a jet flying straight it reaches about 6 km from astern and about 4 km
  head-on, and a beam crossing at a kilometre beats it.
- **Flares.** One press dispenses a pair. Each flare gets one chance to pull
  the seeker, and the chance grows with how many times brighter it is than
  the jet. Against a shot from dead astern, one pair defeats about 60% of
  missiles at idle, 30% at military power and under 20% in afterburner, so
  pull the power back while you dispense. A nose is dim, so flares do much
  better against head-on shots.
- **Warning.** The RWR scope shows the bandit's radar while you are inside
  its scan, and inbound missiles by bearing. The HUD flashes the clock
  position, range and time to go.

Missile fights are not ranked; the ladder is a guns ladder. Replays record
missiles and flares (format version 4), and version 3 replays still play.
The model adapters are not told about missiles yet, so only the scripted
pilots and people use them.

## Aircraft

All nine aircraft fly in Free Flight, missions, Air Quake and multiplayer.

| Jet | Role | Gun | IR missile |
|---|---|---|---|
| F-16C | All-rounder | M61A1, 511 | AIM-9M |
| MiG-29A | Brawler: hardest first turn of the twins | GSh-30-1, 150 | R-60M |
| F/A-18C | Slow-speed knife fighter: 35° angle of attack | M61A1, 578 | AIM-9M |
| F-15C | Energy fighter: most thrust, climbs away | M61A1, 940 | AIM-9M |
| Su-27S | Long-haul brawler: huge fuel, hot and big | GSh-30-1, 150 | R-73 |
| Mirage 2000C | First-turn delta: brutal first turn, bleeds speed | 2× DEFA 554, 250 | Magic II |
| F-5E | Underdog: small, cool, hard to lock | 2× M39A2, 560 | AIM-9P |
| Gripen C | Precision dogfighter: quick roll, small | BK-27, 120 | AIM-9M |
| J-10A | Canard delta | Type 23-3, 200 | PL-8 |

All nine share the same flight solver. The [aircraft roster](src/sim/airframes.ts)
specifies geometry, mass, thrust, aerodynamic coefficients, control response,
cockpit position and nozzle placement for each jet.
The aerodynamics use approximate curves with per-aircraft parameters.
[High-speed flight](tools/verify/README.md#high-speed-flight) uses the same
force balance for the performance calculations, air starts and live flight.
The wind-axis rotation follows the [force directions described by NASA](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/forces-in-a-climb/).
The lift curve is continuous through the zero-angle intercept and stall.
A bounded separated-flow model extends it through reverse flow. The
[NACA full-angle study](https://ntrs.nasa.gov/citations/19930084501)
provides a qualitative check on that extension for an isolated airfoil.

The [inertia calculations](src/sim/mass-properties.ts) scale each reference
tensor from its published mass. With no tank or fuel-curve data the model
assumes the same distribution for fuel and airframe. The fallback for missing
inertia data stretches the mass distribution of the
[NASA research F-16, table I](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=49)
to the aircraft's length and span. Depth scales by the geometric mean of
those two ratios. These estimates do not model centre of gravity travel.

Low-speed damping varies with incidence. The game interpolates body-axis
derivatives, then blends toward the estimated values near wave drag,
outside the sampled angles and in strong sideslip. These blends and the
steady polar are approximations. The reference aircraft differ from the
variants in the game.

| Airframe | Basis for the rate response |
| --- | --- |
| F-16C | [Nine baseline derivatives](src/sim/f16-rates.ts) from [NASA TP-1538, table III](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=57). The coefficient span is 9.144 m and each tail half has 5.375° of differential travel. The steady lift fit includes the scheduled leading edge. The separate leading-edge rate increments are omitted. |
| F-15C | [Five moment derivatives](src/sim/subsonic-rates.ts) read from the [3/8-scale flight study, figures 5(b) and 6(h–i)](https://ntrs.nasa.gov/api/citations/19760008088/downloads/19760008088.pdf#page=21). The dynamic force increments remain zero. |
| F/A-18C | [Eight derivatives](src/sim/subsonic-rates.ts) read from the [baseline wind-tunnel model, figures 15, 20 and 21](https://ntrs.nasa.gov/api/citations/19900019262/downloads/19900019262.pdf#page=56). Axial force due to pitch rate remains zero. |
| Su-27S | A [similar layout at Mach 0.2](https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/183.webp) with [pitch](https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/192.webp) and [lateral](https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/193.webp) trends from forced oscillations. [Sukhoi](https://www.icas.org/icas_archive/ICAS2002/PAPERS/R72.PDF#page=3) describes nearly neutral longitudinal stability. Inertia is scaled from a [similarity study, table 2](https://ijtech.eng.ui.ac.id/download/article/179#page=6). |
| MiG-29A | [Reference roll curves, figure 6-5](https://www.digitalcombatsimulator.com/upload/iblock/dcc/DCS%20FM%20principles%20plus%20MiG-29%20P-47%20F-16.pdf#page=15) constrain a fit of rolling moment at two altitudes. [Aileron throw](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/115.webp) and [aerodynamic effectiveness](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/176.webp) fall separately with angle of attack. Lateral derivatives come from a vortex-lattice estimate. |
| F-5E | [Geometry, control stops and scaled inertia](https://ntrs.nasa.gov/api/citations/19980227417/downloads/19980227417.pdf#page=21) from NASA TM X-3556. [F-5A table VI-B](https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75) approximates pitch response. The lateral derivatives are estimates from the game mesh. |
| Mirage 2000C and Gripen C | [Polhamus, equation 15](https://ntrs.nasa.gov/api/citations/19670003842/downloads/19670003842.pdf#page=12) supplies the vortex lift term. Each jet has its own [estimated low-speed derivatives and lift curve](tools/verify/README.md#delta-wings-at-low-speed). The final presets trim for 13° and 12° respectively. |
| J-10A | [Estimated derivatives](src/sim/j10-flight.ts) for the single-seater, with a [reproducible vortex-lattice calculation](tools/verify/README.md#j-10a-flight-estimates). The final approach preset uses 12°. |

The F-15 uses its [half-fuel mass distribution](https://zaretto.com/sites/zaretto.com/files/F-15-data/ADA230462.pdf#page=84)
as a reference. Changes with fuel are estimated from the
[NASA research aircraft, figure 14(a)](https://ntrs.nasa.gov/api/citations/19970001362/downloads/19970001362.pdf#page=29).
Roll inertia changes very little at low fill and increases faster with
fuel in the wings. The control travel and pitch servo authority follow
[NASA TM-72861](https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=17).
The slew rates are estimates from the
[modified ACTIVE simulation, table 2](https://repository.gatech.edu/bitstreams/66d4e4c7-28ea-45c5-a0be-7f425553bea0/download#page=76).

The F/A-18 uses the [unmodified research aircraft at 60% fuel](https://ntrs.nasa.gov/api/citations/19990019364/downloads/19990019364.pdf#page=17).
Changes with fuel come from the [modified aircraft, table 2.3](https://ntrs.nasa.gov/api/citations/19960027892/downloads/19960027892.pdf#page=19),
extrapolated above the heaviest test case. Small control movements
follow the [simulator actuator time constants, table 8.7](https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=87).
Larger movements slew at their individual rate limits until the
first-order response takes over. The ailerons use the smaller travel
limit in both directions for differential roll control.

See the [verification guide](tools/verify/README.md) for the numerical checks.

### Flight control systems

The [aircraft definitions](src/sim/airframes.ts) choose a control path
for each axis. A linkage transmits stick input with pressure-dependent
gearing, a rate damper and optional bounded servo assistance. An electronic
channel commands surface position using sensor feedback. Both pass
through the same [actuator travel and rate limits](src/sim/flcs.ts).
Only forces, moments and contact impulses move the aircraft.

The load loop compares specific force along the lift axis with the commanded
load. To estimate the required incidence it solves for wing lift plus the
normal component of actual thrust. Idle, spooling and full-power engines
produce different commands at the same airspeed. The pilot sees the component
normal to the aircraft floor, which differs at high incidence.

Trim feedback converts a load error into an angle using the local dynamic
pressure and thrust. During fast reversals the rate loop takes priority so
the integrator does not store a large correction while the nose catches up.
The gains and blending schedules are simulator estimates.

The pitch controller estimates how quickly the relative airflow rotates
from measured acceleration and body rates, following the
[angle-of-attack rate equation on slide 5 of NASA's flight dynamics study](https://ntrs.nasa.gov/api/citations/20180002374/downloads/20180002374.pdf#page=5).
When roll and yaw occur together, assisted pitch channels also request
elevator to counter inertial coupling. Low-speed air starts set the neutral
incidence separately from temporary load corrections. The pilot retains
control and an aircraft without enough lift can still descend.

During rotation, the wheel-supported elevator command damps changes in
pitch rate. Assisted channels blend this command with the airborne one over
the response time of the elevator. Wheel forces still act immediately.
Excessive rotation can put the tail in contact with the runway.

Roll demand varies with equivalent airspeed and stick loading. At positive
incidence a roll about the stability axis also requires yaw. The controller
begins both commands together and uses measured rates for damping. The
[stability-axis control study](https://ntrs.nasa.gov/citations/19930067373)
describes the tradeoff between roll response and lateral stability.

| Aircraft | Model used here | Background |
| --- | --- | --- |
| F-16C | Electronic pitch and roll commands with a low-speed incidence schedule, and takeoff and landing gains with the gear handle down | [NASA simulation study](https://ntrs.nasa.gov/citations/19800005879), [flight manual, p. 1-127](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=142) |
| F/A-18C | Electronic commands with a wider incidence range and stronger yaw feedback | [NASA flight-control research](https://ntrs.nasa.gov/citations/19970001360) |
| F-15C | Hydromechanical pitch, roll and yaw through pitch and roll ratio changers and an aileron-rudder interconnect, with a three-axis CAS of limited authority and no g limiter. A pilot technique estimate pulls full game stick to the overload warning limit | [NASA TM-72861 appendix and figs. 17–23](https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=14), [TN D-7941 fig. 11 and tables 2–3](https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=25), [T.O. 1F-15C-1 §§3.11–3.14](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=20), [US patent 4,302,745](https://patentimages.storage.googleapis.com/dd/1c/da/f0c1baa0d059b3/US4302745.pdf#page=4) |
| MiG-29A | Hydromechanical pitch through the ARU, series dampers, an incidence kicker and no g limiter | [Flight controls, pp. 1-61 to 1-63](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=84), [COC, p. 1-67](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=90), [AFCS, p. 1-68](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=93) |
| F-5E | Direct linkages with dampers, a fixed initial trim datum, no limiter and the supersonic loss of tail power. A pilot technique estimate pulls full game stick to the load limit | [Flight controls, damper section](https://usaf-sig.org/index.php/references/downloads/4-technical-orders/38-type-specific/52-f-5-tiger-ii-northrop?download=111%3At-o-1f-5e-1-flight-manual-for-the-f-5e-f#page=81), [NASA CR-96008 table VI-B](https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75), [T.O. 1F-5E-1 fig. 5-6](https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=241) |
| Su-27S | SDU pitch command with an override stop at the incidence and load limits, and a stick-and-rate law with the gear down | [РЛЭ book 1, §4](https://ru.djvu.online/file/aZDrdK2pk5MFY), [book 2, §§7 and 9](https://studfile.net/preview/6713501/page:9/), [simulator description](https://www.digitalcombatsimulator.com/upload/iblock/ed7/Su-27%20DCS%20Flaming%20Cliffs%20Flight%20Manual%20EN.pdf#page=116) |
| Mirage 2000C | Electronic load command with an elastic stop at 8.5 g, an incidence limit, the AIR/AIR and CHARGES limits and automatic slats | [Manuel Pilote §2.1, pp. 45–54](https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=45), [Dassault history of flight controls](https://www.dassault-aviation.com/en/passion/history/1916-to-2000/1965-1986/) |
| Gripen C | Electronic commands, relaxed pitch stability, feedback from incidence, rate and acceleration, automatic leading-edge flaps and a foreplane brake on the ground | [Gripen control study](https://www.sciencedirect.com/science/article/pii/S1474667015332274), [ICAS 2000 paper 3113, §3.2](https://icas.org/ICAS_ARCHIVE/ICAS2000/PAPERS/ICA3113.PDF#page=2), [Saab fact sheet](https://www.saab.com/globalassets/products/aeronautics/gripen-c-series/20190219_aggressor-v18-final.pdf#page=5) |
| J-10A | Canard and split elevon pitch control with roll mixed into the elevons, +9/−3 g | [Dimensions and performance figures in Vayu IV/2020, p. 37](https://www.vayuaerospace.in/Issue/202010071813439609.pdf#page=37). The feedback gains, the incidence limit and the roll rate are estimates. |

The references inform the choice of architecture. Gains, gearing,
derivatives, servo travel and approach schedules are estimates for this
simulation. The checks below establish properties of the implementation.
Validation against measured flight traces remains open.

### High lift and ground effect

Tap **F** or **R** to step the flap selector down or up. On a gamepad,
flick the left stick down or up from centre. With a conventional selector,
the gear handle assists until the first manual selection. **FLP 12/30**
means 12° of actual travel with 30° selected.

The **F/A-18C** has its own switch, independent of the gear. It starts at
**HALF** for takeoff, **FULL** on final and **AUTO** in cruise. On touch,
tap **Flaps** to cycle the three positions. At 250 knots calibrated and above,
**FULL/AUTO** or **HALF/AUTO** shows that the switch stayed put while
the flight computer reverted to AUTO. Slowing down restores that selection.

- AUTO schedules both flap sets with angle of attack, Mach and impact
  pressure. The inboard trailing edge comes back up at high incidence.
  The [legacy Hornet manual, §2.8.4](https://www.vmfa251.org/pdffiles/F18-ABCD-000.pdf#page=127)
  and [NASA TM-107601, fig. 9.2](https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=97)
  provide the schedule and relief limits.
- HALF and FULL schedule the leading edge with incidence and the trailing
  edge and aileron droop with calibrated speed. At approach speed these
  reach 30°/30° and 45°/42°. The interpolation between ground and approach
  incidence and the 165 and 200 knot relief knees are estimates.
- With HALF or FULL selected below about 240 knots calibrated, the pitch
  law holds a reference angle of attack and the stick moves away from it:
  about 25° at the aft stop, with twice the stick travel per degree above
  12°. The manual documents the changeover speed, the reference range and
  the aft-stop incidence; the stick gradient, the 0.45 s fade between the
  two laws and the 10 knot fade band are estimates. **Q** and **E** trim
  the reference nose down and up between 4° and 12°, a tenth of a degree
  per tap and 1.6°/s when held; the HUD shows it as TRIM. A catapult start
  sets 10°, a runway start 6°, and lowering the flaps in flight takes the
  incidence at that moment. Any two compressed gear legs switch the law to
  the direct ground path.
- The two flap drives and ailerons move independently. Flight and trim
  use the same wing model. [NASA TM-102692, figs. 17–18](https://ntrs.nasa.gov/api/citations/19900019262/downloads/19900019262.pdf#page=58)
  supplies the normal force and pitch derivatives for departures from
  the reference surface positions. The research aircraft is a proxy for
  the C model.

The **F-16C** has no flap lever. The gear handle lowers the flaperons, and
**F** / **R** set the ALT FLAPS switch to EXTEND / NORM. The HUD shows
**FLP 20**, or **ALT FLP 20** with the switch at EXTEND. On touch, the
**Gear** button lowers the flaperons.

- The leading edge is automatic. It follows the
  [NASA TP-1538 schedule, p. 34](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=40):
  1.38° per degree of a lead-lag on incidence, less 9.05 times impact over
  static pressure, plus 1.45°, through a 0.136 s lag at 25°/s. The
  [flight manual, pp. 1-118 and 6-1](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=133)
  limits it to 2° up and 25° down, and holds it 2° up with weight on both
  main gears, or at idle with the main wheels above 60 knots.
- The lift, drag and pitch effect of the leading edge comes from the
  TP-1538 table III increments. The steady lift fit already equals the
  low-speed table with the leading edge on its schedule, and the drag polar
  comes from the real jet. So the increments apply only to the departure
  from the steady schedule: on the ground hold, during the lead-lag and
  the actuator lag, and at the rate limit. This reference state is an
  assumption. The small Mach effect that TP-1538 predicts is not added.
- The flaperons go to 20° with the gear handle down or ALT FLAPS at
  EXTEND, and blow back to zero between 240 and 370 knots calibrated
  ([p. 1-120](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=135)).
  The 3 s stroke is an estimate.
- Takeoff and landing gains engage with the gear handle down, or ALT FLAPS
  below 400 knots ([p. 1-127](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=142)).
  The stick commands pitch rate up to 10° and blends in incidence above it.
  The jet holds about 21° at the aft stop with trim centred, and the roll
  rate limit is fixed at half the cruise maximum
  ([fig. 1-44](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=140)). There
  is no load bias in these gains. **Q** and **E** trim the reference between
  6° and 14°. Trim centres at 10° when the main wheels pass 60 knots
  ([p. 6-2](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=449)), and
  the final start trims for 11°. The gains, the stick rate, the trim range
  and the 0.5 s fade between the two laws are estimates.

The **MiG-29A** has a two-position flap selector with the gear-handle
assist. **FLP 25** shows the trailing-edge flaps. The leading-edge flaps
(LEF) are automatic and have no HUD label.

- Documented: the LEF go 20° down at 8.7° of incidence below Mach 0.8 and
  come up at 7° or at Mach 0.8
  ([GAF T.O. 1F-MIG29-1, p. 1-59](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=82),
  [Practical Aerodynamics, pp. 10, 16 and 32](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/016.webp)). Gear or
  flaps down hold them out. The incidence limit is 15° with the LEF up and
  26° with them down ([p. 1-67](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=90)). The trailing-edge flaps
  go 25° down.
- Estimated: the 1 s LEF stroke, a 0.1 s pitch-rate lead on the switch
  point, and the lift, drag and pitch increments. These use the F-16
  TP-1538 table III per degree, and only for the departure from the
  fitted polar, as on the F-16. The fitted polar assumes the LEF are
  spread over 7–8.7° and Mach 0.78–0.8.
- Documented: pitch is a hydromechanical linkage with no fly-by-wire and
  no g limiter. The COC only measures load
  ([p. 1-67A](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=91)). The ARU cuts taileron travel from 35° up
  and 15° down to 17°45′ and 5°45′ between 215 and 470 knots true, less
  so above 2,000 m, and restores it supersonic
  ([fig. 1-28, p. 1-62](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=85)). Trim covers 80% of the travel
  ([p. 1-63](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=86)). The series dampers cancel the LEF pitching
  moment when the LEF are out with the flaps up
  ([p. 1-68](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=93)). The incidence kicker pushes the stick
  forward at the limit; 17 kp more pulls through it
  ([p. 1-67](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=90)). The differential tail is off with the LEF
  out ([p. 1-61](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=84)).
- Documented: the operating limit is 9 g up to Mach 0.85 and 7 g above,
  at 14,200 kg
  ([Practical Aerodynamics §6.2, p. 182](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/178.webp)). From Mach 0.85
  the static margin grows and the taileron loses effect. Near Mach 1 a full
  pull is held to about 3° of incidence near the ground. Near the ground
  at high subsonic speed, and above Mach 1.1 to 1.7, a full pull can pass
  the limit, so the pilot has to watch the load
  ([figs. 6.1 and 6.2, pp. 184–185](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/180.webp)). The ARU also makes
  the stick heavier, but a full pull still takes only 5.7 to 9.6 kgf
  ([fig. 4.7 and p. 110](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/103.webp)). So stick force does not stop a
  pilot from reaching the stop.
- Estimated: the pitch-power table against Mach and pressure fitted to
  figs. 6.1 and 6.2. The model keeps one stability derivative, so the
  table scales control power only. Also estimated: how much the ARU adds
  to the earlier fitted stick gearing. That share is set so that a full
  pull near the ground at high subsonic speed reaches about 9 g. Below 215
  knots true, and above 30,000 ft, the gearing is unchanged. Also
  estimated: the 25 kp full-travel stick force, so the stop costs 68% of
  the stick, and the kick position, rate, lead and release margin, the
  linear ARU blend and the damper authority. A full pull now peaks at 9.0 g
  at 250 m/s and 500 m, 8.5 g at Mach 1.2 near the ground and 7.1 g at
  450 m/s and 8,000 m. A rolling full pull reaches 9.8 g.
- **Q** and **E** trim in all phases, at 10% of the travel per second.

The **Su-27S** flaperons have their own button. The leading edge and the
SDU mode follow the gear handle.

- Documented: in FLIGHT the leading edge follows 0–30° over 1–15° of
  incidence. It retracts at 860 km/h or Mach 1.05 and tracks again below
  790 km/h or Mach 0.98. With the gear down it sits at 23°, and the SDU
  moves the stabilator by stick and pitch rate only
  ([РЛЭ book 2, §9](https://studfile.net/preview/6713501/page:9/); [simulator manual, p. 125](https://www.digitalcombatsimulator.com/upload/iblock/ed7/Su-27%20DCS%20Flaming%20Cliffs%20Flight%20Manual%20EN.pdf#page=125)).
  The permitted incidence falls from 24° below Mach 0.5 to 18° at Mach 1
  ([book 2, §7](https://studfile.net/preview/6713501/page:2/)). In FLIGHT the ОПР stop meets the stick at
  that incidence or 9 g and 15 kgf more overrides it
  ([book 1, §1 and §4](https://ru.djvu.online/file/aZDrdK2pk5MFY)). A leading-edge failure costs about 0.5 g
  at Mach 0.6 to 0.7.
- Estimated: the 18°/s leading-edge rate, taken from the F/A-18 in
  [NASA TM-107601, table 8.7](https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=87),
  the lift, drag and pitch increments, taken from the F-16 TP-1538 table
  III as for the MiG, the 25 kgf full-travel force, the 30° override
  incidence, the 0.5 s fade between the two SDU modes, the rate gain and
  the 10%/s trim rate. With the gear down **Q** and **E** retrim the
  stabilator. About 1 kgf of trim balances the 23° leading edge.
- Not modelled: the manoeuvre flaperon schedule, the roll gearing
  schedule and the lateral stick limit.

The **F-15C** has a two-position flap switch with the gear-handle assist
and no leading-edge devices. **FLP 0/30** means the blow-up switch holds
the flaps up with DOWN selected.

- Documented: the flaps go 30° down. The blow-up switch raises them at
  about 250 knots and lowers them again at about 240 with the switch
  still down. The speedbrake retracts above 25 units of AOA and does not
  extend again until the AOA is below it
  ([T.O. 1F-15C-1 §§3.9–3.10](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=19)).
- Documented: pitch, roll and yaw are hydromechanical. The pitch ratio
  changer sets stabilator per stick from air data, highest at low speed,
  for the same g per stick at any speed. The series trim retrims in the
  air without stick movement, and on the ground runs slowly toward the
  stop on the side of the stick
  ([§3.11.1](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=20)).
  The stick has 13.5 cm of aft and 7.5 cm of forward travel, and the CAS
  asks about 0.5 in of stick per g, so a full pull asks for about 11.3 g
  ([TM-72861 figs. 17–18](https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=40)).
  The pitch CAS blends load and washed-out pitch rate through a
  proportional and integral path. It has ±10° of stabilator, the
  integrator ±2.5°, and the authority tapers to zero at the 25° and 15°
  boost servo stops. At the low-speed ratio the stick moves the
  stabilator 1.54°/cm, 23° at the aft stop
  ([TN D-7941 fig. 11, tables 2–3, fig. 14](https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=25)).
  There is no g or AOA limiter, only an over-g warning
  ([§3.23.2](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=25)).
- Documented: stabilator power. The F-15B elevator sweep trims about 1°
  of incidence per degree of stabilator up to wing rock near 21°
  ([ADA230462 fig. 5-3](https://apps.dtic.mil/sti/tr/pdf/ADA230462.pdf#page=48)),
  and the scale model trims at 28° with the 23° full aft stabilator
  ([TN D-7941 p. 39](https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=41)).
  The pitch power is set to that slope, a quarter of the earlier value.
  Full aft stick at low speed now settles near 26°.
- Documented: the roll ratio falls with collective stabilator from 2.0°/cm
  to 0.5°/cm aft and about 0.3°/cm forward, and is full with the gear down
  or above 60°/s of yaw rate. The interconnect gives almost no rudder near
  neutral, 0.55° of proverse rudder per degree of aileron with back stick
  and 0.85° of adverse rudder with forward stick. It is off supersonic and
  on the ground. The yaw CAS has ±5° of rudder
  ([TM-72861 appendix and figs. 20 and 23](https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=14)).
  With aggravated full aft and full lateral stick the scale model had no
  control problems, and so has this model.
- Estimated: the ratio cam. It is the ratio that gives the fig. 18
  gradient at the fighting weight, held inside the 6:1 range of the
  [F-15 trainer notes](https://www.f15sim.com/operation/f15_longitudinal_control.html).
  Also estimated: the full-scale rate gain and washout, scaled from the
  3/8-scale model by √0.375, the integrator gain, the load error against
  the gravity component instead of 1 g, the series trim rate of 1°/s,
  the stall inhibitor at 25° and 3° of stabilator per degree above it,
  25 units of AOA as 15°, the 0.5 s integrator fade on the ground, where
  the interconnect ramps end, and the Mach 0.95 to 1 fade of the
  interconnect. Fig. 23 read alone gives up to 6° of rudder per cm of
  lateral stick, ten times the stated gradient; the stated gradient is
  used.
- Documented: the overload warning system allows 336,000/GW g, at most
  9 g, up to M 0.92, and 274,000/GW g, at most 7.33 g, above it, with GW
  in pounds. Full lateral stick lowers the limit by about 20%
  ([US patent 4,302,745, cols. 4–5](https://patentimages.storage.googleapis.com/dd/1c/da/f0c1baa0d059b3/US4302745.pdf#page=4)).
- Pilot technique estimate, not part of the control system: full aft
  game stick, from the player or a bot, is the physical stick whose CAS
  command is that limit, with the gravity part of the load added back.
  Where the wing cannot reach the limit the stick goes to full travel, so
  maximum AOA, rotation and flare do not change. The two blend smoothly
  from 85% to 100% of the available load. The limit changes linearly
  across the M 0.91 to 0.92 band.
- A full pull peaks at 9.0 g at 250 m/s and 1,500 m and 8.8 g at 200 m/s
  and 1,500 m. Above M 0.92 it peaks at 7.5 g at 330 m/s and 1,500 m and
  at 400 m/s and 3,000 m, and 7.6 g at 450 m/s and 8,000 m. At 200 m/s and
  8,000 m the wing stops it at 5.8 g, as before. With the stick alone a
  full pull asks for about 11.3 g and reaches 11 to 12 g.

The **F-5E** has a thumb switch for UP, FXD and AUTO and a lever for
FULL. **R** and **F** step through UP, FXD, AUTO and FULL; a new flight
starts in AUTO. The HUD shows the switch and the leading and trailing
edge angles, for example **FLP AUTO 18/16**, and nothing in AUTO with
the flaps up.

- Documented: the flaps stop at 0/0, 12/8, 18/16 and 24/20 degrees of
  leading and trailing edge. AUTO works from indicated AOA in units with
  hysteresis: 18/16 from 10.1 units and 24/20 from 13.6 units on the way
  up below 330 knots, and 18/16 below 12, 12/8 below 10.1 and 0/0 below
  7.5 on the way down. From 330 to 550 knots it uses 12/8 only. Above 550
  knots or Mach 0.95 the flaps stay up, and with the gear down they go to
  24/20. FXD holds 12/8, raises the leading edge climbing through 32,000 ft
  and lowers it again descending through 28,000 ft. A mechanical link to
  the tail holds pitch trim as the flaps move, so no pitching moment is
  added
  ([DCS F-5E-3 manual §6.11](https://www.digitalcombatsimulator.com/upload/iblock/528/DCS%20F-5%D0%95-3%20Flight%20Manual_ENG.pdf#page=108)).
- Documented: pitch, roll and yaw are direct hydraulic linkages with
  dampers and no limiter. The limit is +7.33 g. Above 360 knots a full
  pull reaches it, and below that the wing limits the load
  ([T.O. 1F-5E-1 §6](https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf)).
  For the F-5A, control power over stability falls to 0.21 of its
  M 0.875 value at M 1.25, and to about 0.17 at M 1.4
  ([NASA CR-96008 table VI-B](https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75)).
- Estimated: 1.1° per AOA unit, which puts the 27–28 unit stall at the
  31° lift peak; the 3 s stroke of both flap sets; the 11% more peak lift
  at 24/20, read from the stall speed chart
  ([T.O. 1F-5E-1 fig. 6-1](https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=248));
  the leading-edge lift and drag, from the F-16 TP-1538 table III per
  degree and only where the leading edge differs from 24° per 20° of
  trailing edge; and the blend of tail power from M 0.95 to M 1.25.
- Not modelled: the nose strut hike, the CADC damper gain schedule, the
  transonic rise in pitch sensitivity, and the tail movement of the
  flap interconnect on the 3D model. The F-5E model has no leading-edge
  flap parts, so views show the trailing edge only.
- Documented: +7.33 g symmetric and +5.8 g roll entry, and +6.5 g and
  +5.2 g from 0.95 IMN with more than 2,200 lb of internal fuel
  ([T.O. 1F-5E-1 fig. 5-6 sheet 20](https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=241)).
- Pilot technique estimate, not part of the control system: full aft
  game stick, from the player or a bot, is the stick that holds that
  limit in a steady pull, from the trimmed pitch balance and the linkage
  gearing. The pilot also eases off pitch rate above the steady pull
  rate. Where the wing or the tail cannot reach the limit the stick goes
  to full travel. The blend and the ramps with fuel, Mach and lateral
  stick are estimates.
- A full pull peaks at 7.1 g at 250 m/s and 1,500 m, 7.5 g at 250 m/s and
  500 m, and 6.4 g at 330 m/s and 1,500 m, where the 6.5 g limit applies.
  Supersonic the tail limits it to 4.4 g at 400 m/s and 3,000 m and 3.3 g
  at 450 m/s and 8,000 m, as before. With the stick alone it reaches 7.9 to
  8.4 g subsonic.

| Aircraft | Basis of the model |
| --- | --- |
| F-16C | [NASA TP-1538](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=43) for steady lift, and its [leading-edge schedule](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=40) and [table III increments](https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=53). [Flaperon and ALT FLAPS logic, p. 1-120](https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=135). The [landing configuration](https://info.publicintelligence.net/HAF-F16.pdf#page=266) uses 20° flaperons and starts final at 11°. The lift fit uses the estimated [13° speed curve, fig. B7-1](https://falcon.blu3wolf.com/Docs/HAF-F16-Supplement.pdf#page=390). |
| F/A-18C | [Flap settings](https://www.vmfa251.org/pdffiles/F18-ABCD-000.pdf#page=124), [actuator rate](https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=87) and [landing speeds, p. 58](https://www.docdroid.net/file/download/uQCJuVs/f-18abcd-hornet-pocket-checklist-pdf.pdf#page=77). The full and half curves are fitted to the 8.1° chart. |
| F-15C | [F-15B landing lift increment](https://ntrs.nasa.gov/api/citations/19970001362/downloads/19970001362.pdf#page=27), and [flap travel and blow-up switch](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=19). No leading-edge devices. |
| F-5E | [NASA CR-96008](https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75) gives a low-speed F-5A reference. The extrapolation to the E is approximate. [Auto flap schedule, §6.11](https://www.digitalcombatsimulator.com/upload/iblock/528/DCS%20F-5%D0%95-3%20Flight%20Manual_ENG.pdf#page=108) and the [stall speed chart, fig. 6-1](https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=248). |
| MiG-29A | [LEF and flap travel](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/010.webp), [LEF logic](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=82) and [its choice of 9°](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/032.webp). [Clean](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/021.webp) and [extended](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/281.webp) lift curves. |
| Su-27S | [Approach comparison, §4.6](https://studylib.net/doc/28188208/su27-rus-1), [flaperon travel](https://ru.djvu.online/file/aZDrdK2pk5MFY) and the [leading-edge schedule, book 2 §9](https://studfile.net/preview/6713501/page:9/). |
| Mirage 2000C | [Slat schedule and stroke, Manuel Pilote p. 50](https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=50). [NASA TM-75793, §7 and plate 6](https://ntrs.nasa.gov/api/citations/19800013819/downloads/19800013819.pdf#page=6) for the minimum-drag slat setting. |
| Gripen C | [ICAS 2000 paper 3113, §3.2](https://icas.org/ICAS_ARCHIVE/ICAS2000/PAPERS/ICA3113.PDF#page=2) and the [FOI ADMIRE report FOI-R--1624--SE](https://www.foi.se/rapportsammanfattning?reportNo=FOI-R--1624--SE), table 2.2, for the flap and foreplane travel and rates. [Saab](https://www.saab.com/markets/india/gripen-for-india/technology/gripens-stol-capabilities-originate-from-a-unique-air-basing-system) for the foreplane brake. |
| J-10A | No leading-edge devices are modelled. |

The three deltas have no flap selector. **F** and **R** do nothing, the HUD
shows no flap label and the touch layout has no **Flaps** button.

The **Mirage 2000C** has two pairs of automatic slats and no flaps.

- Documented ([Manuel Pilote §2.1, pp. 46–53](https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=46)): the slats
  are driven by incidence, start at 4° and reach full travel at 10°, take
  2.6 s for a full stroke and lead with the pitch stick. They retract
  with the gear down. The AIR/AIR setting gives about 8.5 g at the elastic
  stop at 80% of aft travel, 29° of incidence, 27° near 100 knots and
  290°/s of roll. CHARGES gives 5.5 g at the stop and 150°/s.
- Estimated: the 30° slat travel, the drag and pitch increments, the
  30-knot blend between the two incidence limits, 9 g at the mechanical
  stop in AIR/AIR and 6 g in CHARGES. The jet selects CHARGES when it
  carries bombs or rockets. The manual says the stop can be pulled through
  but gives no figure for it.
- The lift curve already contains the scheduled slats. The increments act
  only when the slats leave their schedule: with the gear down, at the
  actuator rate limit and during the stick lead. They add drag and nose-down
  pitch, from the leading-edge suction that [Polhamus, equation 15](https://ntrs.nasa.gov/api/citations/19670003842/downloads/19670003842.pdf#page=12)
  splits from the vortex lift. The lift is unchanged, so the 13° approach
  stays at about 138 knots with more power.
- The model has no separate slat parts, so the viewer cannot show them.
  Replays and online views still carry the slat angle.

The **Gripen C** has automatic leading-edge flaps and all-moving foreplanes.

- Documented: the flaps are automatic and reduce buffet in turns
  ([ICAS 2000 paper 3113, §3.2](https://icas.org/ICAS_ARCHIVE/ICAS2000/PAPERS/ICA3113.PDF#page=2)).
  Saab lists +9/−3 g and more than 300°/s of roll ([fact sheet](https://www.saab.com/globalassets/products/aeronautics/gripen-c-series/20190219_aggressor-v18-final.pdf#page=5)).
  After touchdown the foreplanes and elevons push the aircraft down onto
  its wheels ([Saab](https://www.saab.com/markets/india/gripen-for-india/technology/gripens-stol-capabilities-originate-from-a-unique-air-basing-system)).
  The interim limits in the [1993 accident report](https://shk.se/download/18.2d6f089b18faca29dc815cfb/1698927104735/RM-1993_3-JAS-39-F-7.pdf)
  (20° and 8 g, after a waiver from 7 g) applied to test software and are not used.
- From the [ADMIRE generic model](https://www.foi.se/rapportsammanfattning?reportNo=FOI-R--1624--SE), table 2.2: 20°/s for
  the flaps, 50°/s and 55° nose down for the foreplanes.
- Estimated: the flap schedule with incidence and Mach, its 27° travel,
  the drag and pitch increments, the 26° incidence limit, and the
  foreplane brake loads. The foreplane is a flat plate at 55° on the
  measured model area. It deploys with both main legs and the nose leg
  compressed at idle, and retracts when the throttle opens.
- The model has no separate flap parts. The viewer turns the foreplanes to
  the braking stop, and replays and online views carry both.

The **J-10A** has no public data on its leading-edge devices, incidence
limit or control law, and its model has no separate parts for them. The
lift curve includes their assumed net effect, and only the published
+9/−3 g limits are documented.

For the remaining aircraft, actuator
times, retraction schedules and [profile drag increments](https://research.tudelft.nl/files/71038050/published_OpenAP_drag_polar.pdf#page=8)
are estimates where measurements are unavailable. The indicated speed
schedules use equivalent airspeed as a low-speed approximation.

The MiG-29 uses separate [clean](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/021.webp)
and [extended](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/281.webp) lift curves.
They interpolate with actual flap travel. The default assist selects flaps
with the gear handle. The actuator has its own estimated travel time and
[pressure-dependent extension](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/280.webp).
The lift peak is extrapolated beyond the clean chart's 24° data.

The [landing polar](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/283.webp)
includes the wheels. Gear drag is counted once. Approaching the surface
with flaps down changes lift, induced drag and the pitching moment.
The [CFD study, pp. 2–3](https://www.digitalcombatsimulator.com/upload/medialibrary/2e0/MiG-29%20CFD%20Case%20Study%20EN.pdf#page=2)
informs the extra static margin. Its variation with height and lift is an
estimate. Air starts solve the same force and moment balance as live flight.

The F-15 uses [NASA landing tests, equations 10–13](https://ntrs.nasa.gov/api/citations/19950005778/downloads/19950005778.pdf#page=24).
Lift, drag and pitch increments vary with vertical speed. The fitted
increments use their nearest measured limits outside 0.7–6.5 ft/s of
descent. Height decay and the transition to low lift are estimates.
For the F-16, the increase is proportional to wing lift. The magnitude is
estimated from [aircraft of similar aspect ratio](https://ntrs.nasa.gov/api/citations/19970026087/downloads/19970026087.pdf#page=15).
The tests fly a rotation against the [10° liftoff curve](https://falcon.blu3wolf.com/Docs/HAF-F16-Supplement.pdf#page=285)
at three fuel loads and two power settings.

### Airbrakes

Hold **B** or **Brake** to extend. The same input also applies the wheel
brakes on the ground. Releasing it retracts the panels at their actuator
rate. Drag acts along the relative wind at the actual panel position.
At high thrust the jet can still gain speed.

The [panel model](src/sim/airbrake.ts) estimates projected area and drag
from [NACA RM L57J23a, figure 12](https://ntrs.nasa.gov/api/citations/19930090297/downloads/19930090297.pdf#page=31).
It interpolates in angle and Mach, holding the end curves outside Mach
0.2–1.3. Local airflow, separation and installation effects are uncertain.
It omits direct pitching moments. Stroke times other than the Hornet's
are estimates.

| Aircraft | Basis for drag and travel |
| --- | --- |
| Su-27S | [2.6 m² dorsal panel at 54°](https://djvu.online/jpg1/1/q/R/1qRd9wB0WWdDY/249.webp). The [operating limits](https://rykovodstvo.ru/exspl/34153/index.html?page=3) do not establish an automatic retraction. |
| MiG-29A | [Figure 2.9](https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/029.webp) gives drag versus Mach and altitude. The [gear interlock and three-second bound](https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=84) apply to both doors. They share one travel fraction here. |
| F-16C | [Gear and nose-strut logic](https://device.report/m/2bc18bfa5bef55765b2f150c1a78ffdd391f240e8928cd116f7fdbfead59bc7c.pdf#page=132) gives 43° or 60° in normal operation. [F-16XL extension rate](https://ntrs.nasa.gov/api/citations/19960047507/downloads/19960047507.pdf#page=5) and [simulated return time](https://www.amvi.it/upload/Files/Falcon/Manuali/BMS-Manual.pdf#page=37). |
| F-15C | [F-15B simulation, ATAB27](https://zaretto.com/sites/zaretto.com/files/F-15-data/ADA230462.pdf#page=95) gives a full-travel drag increment of 0.0436. |
| F/A-18C | [NASA TM-107601, §§5.4.5 and 8.3](https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=88) gives 24°/s and linear scaling with extension. |
| Mirage 2000C | [Four panels with different upper and lower stops](https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=6). |
| F-5E and Gripen | The [F-5 drawing](https://www.eduard.com/out/media/11182.pdf#page=20) and [Gripen photograph](https://wings-aviation.ch/02-Reports/2018/RSA-Zwartkop/Bilder/Gripen-07.JPG) constrain approximate sizes. The Gripen opening angle is a visual estimate. |

### Models

The [Blender studio](tools/models/README.md) contains the nine editable
aircraft, including the [J-10A and its photo references](tools/models/studio/j10a.md).
If a model fails to load, the jet
is drawn as a placeholder built from its numbers. To use another model, put
a `.glb` at `public/aircraft/<id>.glb` and set `model: "/aircraft/<id>.glb"`
on the airframe. The file needs to be:

- **Oriented** nose along +z, up +y, left wing along +x, as the F-16's is.
- **Real size, in metres**, with the origin halfway along the fuselage.
- **PBR materials** with embedded paint textures. The viewer shades canopy glass
  separately and uses the window trim for team colours.
- **Lined up with the airframe's numbers:** `nozzles` (where afterburner
  plumes start), `rails` (where the carried missiles hang) and `cockpitEye`
  (the cockpit camera) are in body axes, right-up-nose, so move them to
  match the model or model to match them. Rails under a wing also want
  `pylonHeightM`, the gap from the missile's back to the wing, since the
  models come without pylons.

A model exported facing the other way can be left as it is: set
`modelYawDeg: 180` on the airframe and it is turned as it loads, so the
`.blend` stays the source. The F/A-18 is done this way. `test/asset.test.ts`
checks every model's centre of gravity, hit volumes, gun, cockpit, rails and
nozzles against the file, so a re-export that moves any of them fails a test
rather than hanging missiles in mid-air. A file that fails to load falls
back to the placeholder.

## Rendering

The viewer loads a textured GLB when a jet first appears. See the
[Blender workflow](tools/models/README.md) to regenerate the paint and
cockpit details.

The terrain shader uses slope, altitude and procedural noise to place rock,
trees and snow. Coastal water depth comes from the same grid as the ground
mesh. Two moving layers of volumetric clouds cast shadows across land,
water and aircraft. Canopies sample the same layers along the reflected
view direction. A close aircraft casts shadows on its own surfaces.
The same projection supplies its outline on the ground. The viewer draws
clouds at reduced resolution and uses scene depth
to keep nearby aircraft sharp. The same pass smooths high-contrast edges
on nearby surfaces. It lowers the cloud sample count as frame times rise.

## Hangar and flight display

Pick **Free flight**, **Coastal run**, **Air Quake** or **Online**, then
choose your aircraft. The paint swatch below its name switches liveries.
The hangar remembers your choice for each jet. Try the
[CF-18 markings on the Hornet](https://dogfight.hanzpo.com/fly?mode=free&jet=fa18c&livery=cf18)
or the [Bayi J-10A](https://dogfight.hanzpo.com/fly?mode=free&jet=j10a&livery=bayi&start=airborne). With the
page focused, use the left and right arrows to change aircraft, **N** to
open a flight map when available and **Enter** to fly. Drag the preview to
rotate it or double-click to reset the view.

**Loadout** is next to the launch button. Air Quake, Training and private
rooms share a loadout between the two aircraft. Quick match uses guns only.
Free flight and Coastal run have a starting fuel slider.
Applying a loadout in the pause menu starts a new flight.

The instrument layout and units follow the aircraft in view. The MiG-29A,
Su-27S and J-10A display km/h and metres in both cockpit and external views.
The other six display knots and feet. The compact external readout includes
flap travel, gear and brake indications.
The same green is used across aircraft, terrain and flight modes. A chevron
identifies the selected row. The optional air-to-air lead marker appears
in Chase and Cockpit when the game has a visible solution. **Controls**
has separate switches for this marker and control hints. The HUD leaves
normal runway and rollout states unlabelled. It shows gear in transit, gear
down in flight, braking and time-sensitive warnings. Press **H** to hide the
instruments and again to restore them. Touch controls stay available.
See the [visual references and game adaptations](tools/hud/README.md).

The exhaust shader integrates a short volume at each nozzle, sharing the
cloud noise texture. The scene composite uses the volume's heat mask to
distort the background. Simulation time drives both effects during replays.

## Mouse + keyboard

Move the cursor away from screen centre to steer. Below centre raises the
nose. Left and right roll the aircraft. You can move the cursor freely
and hold a deflection without continuing to move the mouse. Hold **right
mouse** or **L** to look around while keeping the current stick input.
Release to face forward in Chase or Cockpit. Steering follows the cursor
on its next movement. Middle-click or press **Z** for neutral until then.

| Action | Default |
| --- | --- |
| Pitch / roll | Mouse or arrow keys |
| Throttle up / down | W / S |
| Rudder left / right | A / D |
| Extend / retract flaps, where fitted | F / R |
| Pitch trim nose down / up: MiG-29A, F-15C, F/A-18C on approach, F-16C and Su-27S with the gear down | Q / E |
| Fine keyboard input | Hold Shift |
| Change camera / zoom | V / wheel |
| Cockpit / Chase | F1 / F2 |
| Show or hide instruments | H |
| Free flight map or mission chart | N |
| Hold airbrake | B |
| Landing gear in free flight and missions | G |
| Connect, launch or disconnect on Kestrel | I |
| Lower or raise the Hornet’s tailhook, release a stopped wire | K |
| Primary action | Left click or Space |
| Cycle / select directly | T / 1, 2, 3 |
| Drive from a stopped jet in free flight, or back to it | O |
| Flares | C |
| Menu / mute | Esc or P / M |

Holding a key overrides just that axis. Release it to return to the
mouse position. Choose **Controls → Keyboard bindings** to rebind
keys. Assigning a key already in use swaps the two actions. You can also
adjust stick travel in pixels and invert mouse pitch.

## Free flight

Practise taxiing, approaches, aerobatics and circuits here, or place
targets for the gun and stores. Choose a fuel level under **Loadout**.

The gun is selected at the start. Press **Space**, left-click or tap **Fire**
even on an empty map. Hold for continuous fire. Press **1** to return to the
gun after changing the selection. On touch, tap the button showing the item
name below **Fire** to cycle through the available items.

There is no opponent, timer or required route. Take off, land, stop and fly
again in the same session. The flying area extends 33 km from the field.
An outbound warning appears in the last 5 km. Leaving the area ends the flight.

| Start | Initial conditions |
| --- | --- |
| **Ramp** | Parked beside the runway at idle |
| **Runway** | On the wheels, facing north, at idle |
| **Airborne** | Over the field at 2,400 m, flying north with the gear up |
| **On final** | 6 km from the runway 18 touchdown point, descending with the gear down |

The air starts balance initial thrust, attitude and pitch trim for the
aircraft and fuel load. You fly from the first tick, including the flare
and landing. The four approach lights on the left of runway 18 change from
white to red as the viewing angle falls. The runway symbol fades close to
the strip so you can see the markings.

Open **Flight map** to plan before launch. In flight **N** or **Map** pauses
the aircraft and opens the chart. Press **N** again or **Apply & resume**
to keep edits. **Esc** or **Cancel** discards them. Merely viewing the map
leaves flight progress intact. The next flight uses the last saved layout
with fresh targets.

- Choose **Bullseye**, **Balloon** or **Ring**, then click or tap the map.
  Place up to 32 markers inside the dashed boundary. Bullseyes follow the
  surface, including water. Set balloon and ring heights above the terrain.
- Drag a marker to move it. Drag empty space to pan, and pinch or scroll
  to zoom. Select a numbered marker to find or remove it. With the chart
  focused, use arrows to pan or move a selection, Enter to place at the
  crosshair, and Delete to remove the selection.
- Fly through rings in either direction. The dotted line shows placement
  order. Bullseyes and balloons are optional. **Reset targets
  & refill** restores the practice inventory and targets without changing
  fuel. **Guide to runway** shows the way back. Touching down on the strip
  clears runway guidance so you can take off again and continue the course.

On a gamepad, D-pad left opens the in-flight map. Pan with the left stick,
zoom with the triggers, cycle marker types with Y, place with A and undo
with X. Press Start to apply or B to cancel.

### Driving

Stop the jet on its wheels at a land base and press **O** to get out and drive
a car parked beside it. The jet stays where it is, on its brakes at idle. W / S
or the up / down arrows are gas and brake, then reverse; A / D or the left /
right arrows steer; B is the handbrake. When stopped, **T** changes the
vehicle: car, van, truck, fuel truck or tug, each with its own speed, braking
and turning circle. Stop within 20 m of the jet and press **O** again to fly.
On a gamepad, hold LB and press D-pad right; on touch, tap **Drive**. Grass is
slower and less grippy than pavement, a fast corner slides wide, and water
stops you at the shore. Driving is solo only: not on the carrier, in shared
flights or in replays.

### Kestrel

In **Free flight** or **Coastal run**, choose **Kestrel · Carrier** as
the home base. This selects the F/A-18C. You can also fly out from shore
and select the moving ship on the chart.

- [**Catapult**](https://dogfight.hanzpo.com/fly?mode=free&base=kestrel&jet=fa18c)
  starts connected. Hold **W** for power. Press **I** when **READY**
  appears and use the stick to fly off the bow. At idle, **I** disconnects.
- **Deck** starts parked. With the hook up, taxi slowly along either
  launch track. **DECK** shows speed relative to the ship alongside
  airspeed. Press **I** when **Connect** appears.
- **Downwind** starts alongside the ship with the gear up. Use **G**
  for the gear, **F** for the flap switch and **K** for the hook.
- [**On final**](https://dogfight.hanzpo.com/fly?mode=free&base=kestrel&jet=fa18c&start=final)
  starts lined up with the angled landing area, flaps, gear and hook down.
  A catch pulls the wire out behind you. Once stopped, hold **S** for
  idle and press **K** to release. A miss leaves you free to fly around.

On a gamepad use **View / Select** for the catapult and **L3** for the
hook. On touch, a single button changes with the available action.

Each wheel sees the moving, tilting surface at its own contact point.
A rectangular wing of equal span and area is clipped against the deck
outline for ground effect. The lift and drag changes act at the centre of
the covered area, so an edge under one wing can produce roll.
The catapult pulls through the nose gear over a finite stroke. A wire
catches only when the hook crosses its span low enough. Tension in the
two sides acts through the hook mounting as the cable pays out. The
flight log measures touchdown relative to the ship and records the wire.

Kestrel is fictional. Motion and force curves are game estimates. The
[JSBSim ground interface](https://jsbsim-team.github.io/jsbsim/classJSBSim_1_1FGGroundCallback.html)
informed the moving contacts. See the [Blender source](tools/models/kestrel/)
and [deck artwork](tools/models/kestrel-deck/) for visual references.

### Checkpoints and flight log

Press **Esc** or **P** for the pause menu. In Free flight, **Save checkpoint**
stores one moment in the current session, including the aircraft, controls,
map and flight track. **Restore** works from pause or after a crash. Restarting
the same setup keeps the checkpoint. Changing the start or loadout, leaving
the flight or reloading the page drops it.

Open **Flight log** from pause or the debrief in Free flight or Coastal run.
Scrub the altitude graph to follow the aircraft on the map. **Jump to landing**
zooms to the exact contact point for any of the last 12 landings. The log
records sink rate, centreline offset and distance past the threshold. The
flight continues after landing in Free flight.

The practice starts and checkpoints draw on the
[X-Plane desktop manual](https://www.x-plane.com/manuals/desktop/).
Runway markings and approach lights adapt the diagrams in
[FAA AIM, chapter 2](https://www.faa.gov/Air_Traffic/publications/media/AIM_Basic_w_Chg_1_dtd_8-7-25_FINAL.pdf#page=98)
to the fictional field.

## Air Quake

**Quick rounds** starts an unranked AI duel at 4 km separation. The series
keeps score for completed rounds. Press **Enter** during wreck inspection
to start the next round, or **Esc** for the debrief. **Training** keeps
the standard 8 km start and supports ranked guns-only flights when signed
in. Choose the difficulty and the other aircraft in either format.

## Coastal run

Open **Briefing** in the hangar to see the route from your chosen base.
Clear the five coastal objectives, then land and stop on a runway or
return to Kestrel in the Hornet. Use **N** or **Map** to review progress.
**Centre on aircraft** zooms in for taxiing. **Fit all** restores the route.
North is up.
Choose fuel and the two wing stations in **Loadout**. The HUD shows
remaining rounds from the start. Changing selection leaves the map and
runway guidance alone. Release before pressing again after a switch.
The three solo store codes are fictional game labels. A press releases one
external item. A miss spends the item and leaves every marker intact. Only a
crossing of the hoop counts for a ring.

Coastal run uses visible, scripted particle patterns. Aircraft damage comes
from contact with a moving particle. The contact is checked along the full
step against the moving aircraft, with terrain tested first. A cleared
objective stops producing new particles. Existing ones finish their paths.

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Increase / decrease power | W / S | Slider | RT / LT |
| Yaw left / right | A / D | ‹ / › | Left stick |
| Flap selector, ALT FLAPS on the F-16C | F / R | Flaps on the Hornet, gear assist otherwise | Left stick flick ↓ / ↑ |
| Pitch trim, nose down / up | Q / E | Trim arrows | Hold LB, D-pad ↑ / ↓ |
| Pitch up | Mouse back or ↓ | Pull back | Right stick down |
| Fine stick and rudder | Hold Shift | — | — |
| Toggle gear | G | Gear | Y |
| Cycle available stations and gun | T | ↻ | D-pad right |
| Gun / left / right | 1 / 2 / 3 | ↻ | D-pad right |
| Use selected action | Left click or Space | Fire | RB |
| Hold wheel brake / airbrake | B | Brake | X |

The mission uses the same six-degree-of-freedom flight model as duels.
The runway adds wheel contact, suspension, tyre friction and braking.
Gear and airbrake drag act through the aerodynamic model. Land manually
and come to a stop on the runway or deck to finish. Solo flights are unranked.

Open the in-flight menu for sound volume or press **M** to mute and unmute.

## Damage and end of flight

Watch the damage messages while flying. A damaged wing changes lift, drag
and roll. Heavy loading can tear off a weakened surface. Damage can reduce
control authority, start a fuel leak or cause an engine fire.

If you lose your aircraft, the score locks and the camera follows what
happens next. An intact jet can keep flying after pilot loss. A broken
airframe can shed individual pieces that tumble, hit the ground and
settle. Drag to orbit and scroll or pinch to zoom. On a keyboard use
the arrows and **+** / **−**. A gamepad uses the right stick and triggers.

Press **Esc** or **Start** on a gamepad to open the debrief. In Air Quake,
press **Enter** to go straight to the next round. On touchscreens, tap the
corresponding button in Touch mode. With mouse steering, the prompts are
just reminders. You can fly through them and keep flying after a win until
you choose to leave. Saved replays include damage up to the final scored tick.

## Touch controls

Phones start with **Touch** selected in **Controls**. By default, drag
the left stick down to raise the nose and sideways to roll. Change
**Stick hand** to swap the stick and throttle, or **Nose up** to reverse
pitch. Both settings persist on this device and leave mouse controls
unchanged. Use the arrows for rudder and the vertical slider for throttle. Tap the camera to cycle views or drag it to look
around while flying. On an empty field or a rings-only course the
on-screen controls leave room for the stick and throttle.

Choose **Gamepad** in **Controls**. In the hangar or menu, use D-pad up
and down to move between controls, left and right to change a value,
A to select and B to go back. Press Start to fly from the hangar or to
open the menu during flight. In flight D-pad up cycles views. Hold LB
and use D-pad up and down as the trim hat: up trims the nose down, down
trims it up. LB alone dispenses chaff when you let it go.

## Cameras

The first flight starts in **Chase**. The game remembers your last
**Cockpit** or **Chase** selection. The wheel zooms in all five views.

| | |
|---|---|
| **Free look** | Hand-driven orbit. Drag to swing round the aircraft, scroll to dolly |
| **Chase** | Follows from behind with a level horizon. The starting distance adjusts to wingspan and screen shape |
| **Target track** | On the line through both aircraft -- camera, your jet, the bandit, in that order -- so angle off and range are one picture rather than two numbers |
| **Arena** | Down on both from outside, broadside to the line between them, framing the pair while they fit |
| **Cockpit** | The pilot's eye, and the only view where the pitch ladder and flight path marker are telling the truth |

Zoom moves the external camera toward or away from the aircraft. In the
cockpit it narrows or widens the field of view while keeping the pilot’s
eye in place.

## Running models

```bash
export TYPESAFE_API_KEY=...       # Jev
export ANTHROPIC_API_KEY=...      # Claude
export OPENAI_API_KEY=...         # or any OpenAI-compatible endpoint

npm run bench -- --blue jev --red energy-fighter --rounds 5
```

Each round flies a seeded scenario twice with sides swapped. Decisions have a
wall-clock deadline and an inference budget; a model that misses the deadline
holds its last command, one that blows the budget forfeits.

**Who pays.** One provider is free to everyone on the deployment's own
credentials (`DOGFIGHT_PUBLIC_PROVIDERS`, default `jev`), capped daily in
dollars *and* decisions and kept in the database so a redeploy does not hand out
a fresh budget. Everything else runs on a key entered under **Model keys**,
which is used for one upstream call and dropped -- never stored, never logged,
scrubbed from errors. A provider that reports no price per call can never reach
the dollar cap, so the decision count is the real limit; the server says which
is doing the work at startup.

## Accounts and the leaderboard

Rating is Elo, and everything holds one on the same scale: models, baselines and
people. Two people beating the same model must cost it twice, which works
because a model is one competitor rather than one per opponent. A model's
identity is provider, model, policy version *and* interface -- change the prompt
and you have a new entrant, not a new rating for the old one.

Signing in is optional; it makes a result count and keeps the replay. Guests are
rated, and their wins still cost their opponent, but they are not listed.

**What a reported result is worth.** The server issues a ticket when a match
starts and counts the decisions it serves against it, so nobody can report a win
over a model it never called, and a match can only be reported once. Against a
scripted opponent the only check left is the clock. What none of it catches is
somebody flying a real match and lying about who won: a live match is not
reproducible by construction, because a decision is applied whenever the network
returns it. So `verified` records how far it was actually checked, the replay is
kept, and matches the server ran itself are reproducible from their decision log
and marked accordingly.

## Online play

Choose **Online** in the hangar. **Quick match** pairs you with a waiting
pilot. **Private room** creates a room with a code and a shareable link.
Use **Join room** to enter a code. Opening the menu during an online
match leaves the aircraft in flight and shows the connection latency.

Each room is a Cloudflare Durable Object, so everyone in it reaches the same
instance. That instance runs the same `DogfightSimulation` the game runs
offline, at the same 120 Hz, and it alone decides what happens: hits, damage
and kills. Your browser keeps its own copy running a little ahead of the room,
so your jet answers the stick at once. The other jet flies on with the last
controls the room reported. About twenty times a second the room sends where
the fight really stands. Your copy goes back to that point, flies your inputs
again on top, and eases any difference into view rather than jumping to it.

- `src/net/room.ts` is the room: the lobby, the countdown, and the fight
  stepped in real time. It knows nothing of Cloudflare; `worker/rooms.ts`
  wraps it in the Durable Object.
- `src/net/client.ts` is a player's side: the prediction, the replay of your
  inputs on top of each snapshot, and a clock that keeps inputs arriving just
  before the room needs them.
- A round is sent once, when it is fired, since it flies the same everywhere
  from then on. A snapshot comes to about 4 KB, twenty times a second.
- A dropped connection doesn't end anything. The room holds the seat for
  20 seconds, with the jet flying on, and the page reconnects on its own. The
  same tab, by its session, takes the seat back, even mid-fight. Leaving
  through the page gives the seat up at once, and in a fight that concedes.
- Quick match queues one waiting player at a time. A player still searching
  asks again every 20 seconds, so the queue never forgets them, and two
  searchers who ended up in separate rooms are brought together.

`test/online.test.ts` runs whole matches in memory over a simulated network
with latency and jitter. It checks that your own jet is predicted to within
5 cm of the room, that inputs arrive in time, and that a fight ends the same
way for both players.

Locally, `npm run dev:all` starts everything in one terminal:

- the site, on :5173;
- the API server, on :8787, for the leaderboard, results and model pilots;
- the online Worker, on :8788.

Vite sends `/api/online` to the Worker and the rest of `/api` to the API
server. To run one part alone, use `npm run dev`, `dev:server` or
`dev:online`. `npm run check:online` plays two scripted pilots against the
local Worker.

## Deploying

The Worker serves the browser build and the API. Each online match runs in
its own Durable Object. A separate SQLite-backed `ResultsObject` serializes
updates to the shared leaderboard and stores match tickets, usage, guest
sessions and replays. The v2 migration adds it alongside the existing rooms.
Replays are compressed and split into parts in the same transaction as
the ratings update.

```bash
npm run build
npx wrangler deploy
```

For local development, `npm run dev:online` serves the built app with local
Durable Object storage on port 8788. The Node API and CLI use a local
SQLite file and the same results schema. Long benchmark series run in Node.

Or as one Node process, which serves the viewer itself and falls back to a local
SQLite file:

```bash
npm run build
DOGFIGHT_API_TOKEN=$(openssl rand -hex 24) HOST=0.0.0.0 npm run server
```

Copy `.env.example` to `.env` and the scripts read it.

| Variable | Why it matters |
|---|---|
| `DOGFIGHT_API_TOKEN` | Required to run a benchmark series off localhost; it queues unbounded paid work. |
| `DOGFIGHT_PUBLIC_PROVIDERS` | Free to everyone, up to the cap. Adding one offers its credential to the internet. |
| `DOGFIGHT_PUBLIC_DAILY_USD`, `..._DECISIONS` | What that tier may spend in a day, across everybody. |
| `DOGFIGHT_DB` | Local SQLite path for the Node API and benchmark CLI. |

## Accounts

Sign-in uses [auth.hanzpo.com](https://auth.hanzpo.com). The Worker handles
`/.auth/callback` and `/.auth/logout` before static assets and verifies the
app cookie against the shared public key and the app hostname. Keep both
`/.auth/*` and `/api/*` in `run_worker_first`. No client secret is needed.
Use guest mode on localhost. Guest sessions last 30 days. Signing in for
the first time on that browser keeps the guest's provisional results.
Existing pilots return to their own record. Expired guest sessions and
week-old match tickets are cleared during API use.

## Continuous integration

`.github/workflows/ci.yml` runs the tests, then type-checks and builds, on
every pull request and push. A push to `main` that passes is deployed to
Cloudflare, shipping the build that was tested. It needs two secrets on the
repository's `production` environment:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`, a token with the "Edit Cloudflare Workers" template

The optional public AI pilot uses the Worker's `TYPESAFE_API_KEY` secret. The browser check below needs a
running API with matches in it, so it stays a local check for now.

## Checks

```bash
npm test
npm run build          # typecheck and bundle
npm run verify:physics  # optional, requires z3
npm run verify:shaders  # optional, requires glslangValidator
npm run check:viewer   # check coasts, skies and aircraft edges in both engines
npm run check:mobile   # run after build, tests touch navigation and multi-touch controls
npm run check:ui:fast  # one engine, ~40 s -- the loop while changing a layout
npm run check:ui       # Chromium + WebKit, 1x and 2x, ~3 min -- before committing
```

The [verification guide](tools/verify/README.md) describes the proofs, simulation tests,
geometry checks and model limitations.

`check:ui` flies the real page and fails on measured framing, instrument
positions, panels overlapping at four window sizes, each camera's stand-off, a
render budget, the mouse and gamepad axes, and the whole
sign-in-and-fly-a-ranked-match flow. Every one of those was added after a fault
it would have caught shipped unnoticed. It creates a guest on the real project,
so the account flow runs at pixel ratio 1 and honours `UI_CHECK_SKIP_ACCOUNT=1`.

## Known gaps

- `energy-fighter` is a rule-based pilot, not a good one. It is the floor a
  model has to clear, and nothing here has been calibrated against a strong one.
  Nothing has cleared it yet either.
- Match counts are small. Eighteen matches separate 1-17 from 3-3 on the same
  pair of entrants, and the Elo ratings carry no confidence interval, so read
  the leaderboard as a record of what has been flown rather than a ranking.
- The Anthropic adapter has never been run against a live endpoint here. The
  OpenAI one has been driven far enough to prove the caller-key path reaches the
  provider and is rejected for a bad key. Jev has flown full matches.
- A browser-reported result cannot be verified by re-simulation. See above.
- Scoring beyond survival is simple: damage, gun time, control-zone time, and it
  has not been tuned against anybody's judgement of who actually won.
- Flight models, gear dimensions and damage coefficients remain estimates.
  The mission uses abstract ground encounters and has no wingmen.
