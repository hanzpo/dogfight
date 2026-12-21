# Approach and rotation checks

The parent workspace was read-only throughout this review. Scratch case `normal/` is commit 625e217 plus the delta agent's normal-final.patch, including the lift-axis specific-force correction. The scripts alter only in-memory airframe parameters. Run each with the workspace tsx binary in the corresponding directory.

## Hornet

[A1-F18AC-NFM-500, p. 58](https://www.docdroid.net/file/download/uQCJuVs/f-18abcd-hornet-pocket-checklist-pdf.pdf#page=77) is a 25% MAC, gear-down, speedbrake-retracted, flight-test-based approach table. The baseline 8.1° schedule with reference lift intercept .728 and slope 4.3 fits 32 gross-weight and setting pairs with 0.295 kt RMS, maximum 0.590 kt. A separate 7° HALF chart gives 0.370 kt RMS. This compares KEAS to KCAS at sea level. `verify.ts` also checks that the same dynamic pressure gives a feasible trim at 500, 2000 and 4000 m. At altitude, any CAS/EAS correction needs to be accounted for separately.

## F-16C

[GR1F-16CJ-1-1 Figure B7-1](https://falcon.blu3wolf.com/Docs/HAF-F16-Supplement.pdf#page=390) is an estimated 13° curve. `curves.mjs` samples the plotted vectors. With the current polar, slope 3.54 and intercept .205, the 20/24/27/30 klb equilibria in free air match within 0.13 kt. The 11° approach is a separate operating point.

The same table's touchdown curve is not a trim target. An initial estimate by solving the steady lift balance at the unloaded-wheel clearance with idle thrust gives ground CL increment .345. Tests revealed that this overstates the physical effect. The 20 Hz landing pilot on the unmodified course floats to 746–828 m down the runway. In normal/contact.log, the .16 case reaches 332–333 m in all three fuel cases and 1.03–1.19 m/s sink. The low-altitude pilots in normal/pilots.ts vary flare initiation, approach incidence, speedbrake and mass. They command a one-second incidence transition using only pilot inputs. These are stress cases with simplified pilot actions, not measurements.

[NASA TM-4799, Fig. 8](https://ntrs.nasa.gov/api/citations/19970026087/downloads/19970026087.pdf#page=15) gives an independent reason to prefer .16. At h/b=.3 this corresponds to ΔCL/CL around .076 at CL≈1.03, in the vicinity of the measured flight increments for similar aspect ratios. There is no stock F-16C measurement in that plot. `ge/` is a separate sensitivity experiment based on the flightpath term in Eq. 18. Its ad hoc low-incidence simplification gave poor results and is not recommended.

[GR1F-16CJ-1-1 Figure B2-2](https://falcon.blu3wolf.com/Docs/HAF-F16-Supplement.pdf#page=285) provides an independent takeoff-speed comparison. In normal/selected.ts, the 10° test pilot applies an external proportional and rate-damped stick. With .16 and 20%, 60%, and 100% fuel, at both MIL and AB, the six lift-off speeds are within 2.21 kt of the nominal curve. The observed pitch angles were 9.45–9.99°. Pilot technique, instantaneous fuel burn and CG variation introduce uncertainty, so these results are only approximate.
