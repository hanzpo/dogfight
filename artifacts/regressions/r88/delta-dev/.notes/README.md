# Delta aerodynamics and lift-axis feedback

Use normal-final.patch first, then delta-final.patch. The patches were
assembled over the 17:42 R87 worktree including the approach speed solver
and the extra hinge and flap checks. Both patches passed git apply --check
against that tree. The top-level scratch source predates R87.

## Independent comparison

The load feedback patch alone passed 230 focused tests, 42 proofs and
the complete flight verifier. See normal-targeted.log, normal-only-z3.log
and normal-verify.log. The load command refers to the lift axis. A
coordinated level trim can have a body-axis reading below 1 g. The
original integrator used this reading directly, causing a persistent
offset in the trim. The patch projects specific force from world
acceleration. The displayed and structural body-axis signals stay intact.

## Combined result

The combined folder contains the integrated source at the time of
validation. The full suite passed with 959 tests in 56 suites, 43
exact-real proofs and a clean typecheck. The flight verifier compared
46,080 mode ticks, swept 106,856 wind vectors and 864 stress cases.
See the logs with the -combined suffix.

With the delta polar and rates, the common load projection reduces
30-second neutral-stick deviations in cruise and on a 3-degree final
at full fuel. The Mirage moved from 3.081 m and 13.655 m to 0.016 m
and 1.119 m. Gripen moved from 1.669 m and 10.821 m to 0.011 m and
1.183 m. These are vertical deviations from the initial straight line.
The solver has no setpoint for that line and no takeoff gate. See
r87-base.log and r87-normal.log. Their columns after aircraft, preset and
fuel are deviation, vertical velocity, initial and final angle of attack
in degrees, both speeds, both body load factors, final integral angle in
degrees and fuel flow.

In combined, run node --import tsx trials.mjs for the 90 takeoffs,
162 trim starts and 108 stress cases per delta. See endurance.log.
The m column reports the slope at the join divided by the secant to
each signed peak. The endpoint bounds are checked by npm run verify:flight.
Aircraft lift matches equation 15 in NASA TN D-3767 within .0005 CL below
15 degrees. The rates are estimates from the flight game geometry.
The patch includes references and caveats in tools/verify/README.md.

Run node --import tsx tails.mjs for the separate 360-rotation stress
sweep in tails.log. For aft stick 5, 8, 10, 14, 18 and 22 percent,
three fuel settings and five command speeds from 45 to 85 m/s, every
run had positive climb one second after lift-off. Minimum simulated hull
clearance was 29.0 cm on Mirage and 80.6 cm on Gripen. Strong early
commands can still strike in both models.
