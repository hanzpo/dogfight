import { radians } from "../math";
import type { RateTable, RollResponse } from "./config";

// Rounded readings from the solid fairings in figs. 5(b), 6(h) and 6(i)
// of the 3/8-scale F-15 flight study. Stay inside the solid portion of
// the curves. Force rates were not identified here and stay at zero.
// https://ntrs.nasa.gov/api/citations/19760008088/downloads/19760008088.pdf#page=21
export const F15_LOW_SPEED_RATES: RateTable = {
  fullThroughMach: .5,
  rows: [
    // α°   CXq  CYp  CYr  CZq    Clp    Clr    Cmq    Cnp    Cnr
    [-10,     0,   0,   0,   0,  -.24,  -.04,  -5.0,  -.02,  -.38],
    [ -5,     0,   0,   0,   0,  -.25,  -.02,  -7.3,  -.10,  -.36],
    [  0,     0,   0,   0,   0,  -.27,  -.02,  -7.2,  -.09,  -.36],
    [  5,     0,   0,   0,   0,  -.28,  -.05,  -6.9,  -.07,  -.37],
    [ 10,     0,   0,   0,   0,  -.28,   .19,  -6.1,  -.02,  -.36],
    [ 15,     0,   0,   0,   0,  -.22,   .33,  -2.2,   .01,  -.33],
    [ 18,     0,   0,   0,   0,  -.09,   .47,  -3.9,  -.01,  -.25],
    [ 20,     0,   0,   0,   0,  -.18,   .41,  -4.8,  -.07,  -.17],
    [ 23,     0,   0,   0,   0,  -.28,   .25,  -2.3,  -.12,  -.03],
    [ 25,     0,   0,   0,   0,  -.20,   .14,   0.0,  -.14,   .07],
    [ 30,     0,   0,   0,   0,  -.08,   .01,  -8.5,  -.14,  -.04],
  ],
};

// NASA TM-102692, figs. 15, 20, 21. Approximate readings of the solid
// wind-tunnel model curves, before thrust vectoring. The authors used
// Mach 0.4, scheduled flaps and 25% MAC. CXq was not reported.
// https://ntrs.nasa.gov/api/citations/19900019262/downloads/19900019262.pdf#page=56
export const FA18_LOW_SPEED_RATES: RateTable = {
  fullThroughMach: .4,
  rows: [
    // α°   CXq    CYp   CYr   CZq    Clp   Clr    Cmq    Cnp    Cnr
    [  2,     0,     0,  .20, -4.0,  -.40,  .10,  -6.1,  -.07,  -.18],
    [  8,     0,  .004,  .24, -3.4,  -.40,  .18,  -5.2,  -.06,  -.18],
    [ 12,     0,  .005,  .28, -3.4,  -.31,  .22,  -5.1,  -.04,  -.18],
    [ 16,     0,  .005,  .18, -3.1,  -.27,  .23,  -4.8,  -.02,  -.19],
    [ 18,     0,  .004,  .06, -3.0,  -.25,  .24,  -6.1,   .00,  -.20],
    [ 22,     0,  .004, -.11, -3.2,  -.20,  .24,  -5.8,   .01,  -.23],
    [ 24,     0,  .004, -.18, -3.1,  -.26,  .25,  -6.0,   .02,  -.25],
    [ 28,     0,  .002, -.22, -3.2,  -.41,  .27,  -6.4,   .03,  -.28],
    [ 32,     0,     0, -.30, -3.3,  -.50,  .31,  -7.8,   .03,  -.31],
    [ 36,     0, -.003, -.35, -4.5,  -.50,  .30, -11.5,   .02,  -.32],
    [ 40,     0, -.005, -.40, -5.7,  -.50,  .24, -14.5,   .01,  -.32],
  ],
};

// The F-5A in NASA CR-96008, table VI-B (5, 6, 13, 14) gives
// CLq=5.3, CDq=0, Cmq=-6.8. Rotate lift into body X and Z. These
// are proxies for the E. Lateral terms are estimates from the game
// geometry. See tools/verify/README.md for the calculation and limits.
// https://ntrs.nasa.gov/api/citations/19690022405/downloads/19690022405.pdf#page=75
export const F5_LOW_SPEED_RATES: RateTable = {
  fullThroughMach: .5,
  rows: [
    // α°   CXq    CYp    CYr     CZq     Clp    Clr    Cmq    Cnp    Cnr
    [ -8, -.738, -.255,  .424, -5.248,  -.335,  .009,  -6.8,  .124,  -.170],
    [ -4, -.370, -.183,  .424, -5.287,  -.337,  .043,  -6.8,  .084,  -.170],
    [  0,     0, -.111,  .421, -5.300,  -.337,  .076,  -6.8,  .045,  -.169],
    [  4,  .370, -.038,  .416, -5.287,  -.336,  .109,  -6.8,  .005,  -.168],
    [  8,  .738,  .035,  .409, -5.248,  -.333,  .142,  -6.8, -.035,  -.166],
    [ 12, 1.102,  .108,  .400, -5.184,  -.328,  .174,  -6.8, -.075,  -.163],
    [ 16, 1.461,  .181,  .389, -5.095,  -.322,  .205,  -6.8, -.114,  -.159],
  ],
};

// Byushgens (ed.), Aerodynamics, Stability and Controllability of
// Supersonic Aircraft, layout 1, tables 1–2, p. 364. Low-speed analogue.
// Pitch rates in the source use c/V and vertical force is positive up.
// Approximate the blurred dCY/d(alphaDot) as 1.5. Retain its separate
// moment derivative when fitting the forced-oscillation pitch curve.
// https://djvu.online/jpg/i/M/m/iMmRyaMyx3gMa/183.webp
export const SU27_LOW_SPEED_RATES: RateTable = {
  fullThroughMach: .3,
  cmAlpha: 0,
  czAlphaDot: -3, cmAlphaDot: -2.046,
  rows: [
    // α°   CXq CYp CYr    CZq    Clp    Clr    Cmq    Cnp    Cnr
    [ 0,     0,  0,  0, -7.216, -.319,  .046, -4.50,  .012, -.290],
    [ 5,     0,  0,  0, -7.216, -.310,  .120, -4.75,     0, -.350],
    [10,     0,  0,  0, -7.216, -.330,  .240, -4.95,  .004, -.410],
    [15,     0,  0,  0, -7.216, -.320,  .370, -5.05,  .005, -.460],
    [20,     0,  0,  0, -7.216, -.330,  .700, -6.45,  .006, -.500],
  ],
};

// Steady vortex-lattice estimates from the game's MiG planform. Use
// only lateral terms. Retain the existing pitch damping estimate.
export const MIG29_LOW_SPEED_RATES: RateTable = {
  fullThroughMach:.3,
  rows:[
    // α° CXq    CYp    CYr  CZq   Clp    Clr    Cmq    Cnp    Cnr
    [ -8,  0,  -.231,  .374,  0,  -.285, -.051, -9.8,  .102, -.139],
    [ -4,  0,  -.122,  .371,  0,  -.288, -.014, -9.8,  .059, -.139],
    [  0,  0,  -.012,  .366,  0,  -.289,  .024, -9.8,  .015, -.138],
    [  4,  0,   .097,  .359,  0,  -.289,  .062, -9.8, -.028, -.137],
    [  8,  0,   .206,  .350,  0,  -.287,  .099, -9.8, -.072, -.135],
    [ 12,  0,   .314,  .340,  0,  -.284,  .136, -9.8, -.115, -.132],
    [ 16,  0,   .421,  .328,  0,  -.280,  .172, -9.8, -.157, -.128],
  ],
};

// Effective Cl per full deflection, estimated by fitting the simulation
// to the two reference rate curves in Flight Model Principles, fig. 6-5.
// Practical Aerodynamics, p. 180 reports ≈1/3 effectiveness by 15°.
export const MIG29_ROLL: RollResponse = {
  pressuresPa:[90_000,54_000],
  fadeRad:[radians(10),radians(15),1/3],
  rows:[
    // Mach    975 m   5 km
    [ .40, .02680, .01200],
    [ .50, .02785, .01700],
    [ .60, .02660, .01960],
    [ .75, .02400, .02050],
    [ .80, .02260, .02025],
    [ .90, .01680, .01890],
    [1.00, .01125, .01645],
    [1.10, .00740, .01360],
    [1.20, .00510, .01070],
    [1.35, .00300, .00775],
  ],
};

// Body-rate derivatives estimated from the two in-game delta planforms.
// Reference chords are 5.50 m and 3.80 m. See tools/verify/README.md
// for the steady vortex-lattice calculation and its limitations.
export const MIRAGE_LOW_SPEED_RATES: RateTable = {
  fullThroughMach:.35,
  rows:[
    // α°    CXq     CYp     CYr      CZq     Clp     Clr     Cmq     Cnp     Cnr
    [ -8, -.1535, -.2334,  .3274, -2.8332, -.2005, -.0202, -.8557,  .1021, -.1429],
    [ -4, -.0769, -.1216,  .3205, -2.8342, -.2016,  .0081, -.8609,  .0641, -.1421],
    [  0,      0, -.0093,  .3120, -2.8214, -.2017,  .0363, -.8618,  .0258, -.1406],
    [  4,  .0769,  .1031,  .3020, -2.7949, -.2008,  .0643, -.8586, -.0126, -.1385],
    [  8,  .1535,  .2150,  .2904, -2.7547, -.1989,  .0920, -.8512, -.0510, -.1356],
    [ 12,  .2293,  .3259,  .2775, -2.7011, -.1961,  .1193, -.8396, -.0891, -.1322],
    [ 16,  .3040,  .4352,  .2633, -2.6343, -.1923,  .1459, -.8240, -.1268, -.1280],
  ],
};

export const GRIPEN_LOW_SPEED_RATES: RateTable = {
  fullThroughMach:.35,
  rows:[
    // α°    CXq     CYp     CYr      CZq     Clp     Clr     Cmq     Cnp     Cnr
    [ -8,  .0002, -.2636,  .2738, -2.8743, -.2235,  .0123, -.8030,  .0650, -.0834],
    [ -4,  .0001, -.1742,  .2720, -2.8402, -.2218,  .0310, -.8223,  .0434, -.0828],
    [  0,      0, -.0840,  .2689, -2.7922, -.2190,  .0495, -.8376,  .0217, -.0819],
    [  4, -.0001,  .0067,  .2645, -2.7307, -.2151,  .0678, -.8488, -.0001, -.0805],
    [  8, -.0002,  .0973,  .2588, -2.6558, -.2102,  .0857, -.8558, -.0220, -.0788],
    [ 12, -.0003,  .1875,  .2519, -2.5680, -.2043,  .1033, -.8587, -.0437, -.0766],
    [ 16, -.0005,  .2767,  .2437, -2.4676, -.1973,  .1203, -.8574, -.0652, -.0741],
  ],
};
