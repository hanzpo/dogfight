import type { RateTable } from "./config";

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
