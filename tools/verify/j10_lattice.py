"""Offline estimates of derivatives for the game’s J-10A flight spec.
No files are read or written. Requires AeroSandbox 4.2.10 and NumPy.
"""

import math

import aerosandbox as asb
import numpy as np

S, B, C, CG, V = 33.0, 9.75, 4.62, 1.33, 90.0
FOIL = asb.Airfoil("naca0006")
# Stations measured from the model. Right, aft from the model origin,
# height and local chord, all metres. Neutral untwisted lifting sheets.
WING = [(0, -0.65, -0.39, 6.18), (0.68, -0.65, -0.39, 6.18), (4.875, 4.73, -0.67, 0.62)]
FORE = [(0.69, -3.16, 0.315, 2.21), (2.20, -0.94, 0.495, 0.45)]
FIN = [(0, 3.60, 0.96, 4.40), (0, 4.37, 1.30, 3.725), (0, 7.56, 3.55, 1.26)]
VENTRAL = [(1.0, 5.56, -0.56, 1.67), (1.30, 5.77, -0.94, 1.46), (1.452, 5.94, -1.22, 0.05)]


def section(station, twist=0.0, angle=0.0, hinge=0.0):
    right, aft, height, chord = station
    foil = FOIL
    if angle:
        foil = FOIL.add_control_surface(
            deflection=angle, hinge_point_x=(hinge - aft) / chord, modify_polars=False
        )
    return asb.WingXSec(xyz_le=[aft - CG, right, height], chord=chord, airfoil=foil, twist=twist)


def plan(controls=False, fore=0.0, pitch=0.0, roll=0.0, rudder=0.0):
    wings = []
    if not controls:
        wings.append(asb.Wing(name="wing", xsecs=list(map(section, WING)), symmetric=True))
        fin = list(map(section, FIN))
    else:
        for side in (-1, 1):
            parts = []
            for right in (0.0, 0.68, 1.02, 1.056, 2.625, 2.68, 4.737, 4.79, 4.875):
                t = max(0.0, (right - 0.68) / (4.875 - 0.68))
                station = (side * right, -0.65 + t * 5.38, -0.39 - 0.28 * t, 6.18 - t * 5.56)
                angle = -(pitch + roll * side) if 1.04 < right < 4.745 else 0.0
                parts.append(section(station, angle=angle, hinge=4.806))
            wings.append(asb.Wing(name=f"wing{side}", xsecs=(parts if side > 0 else parts[::-1])))
        fin = []
        for height in (0.96, 1.21, 1.26, 1.30, 3.17, 3.22, 3.55):
            low, high = (FIN[0], FIN[1]) if height <= 1.30 else (FIN[1], FIN[2])
            fraction = (height - low[2]) / (high[2] - low[2])
            station = tuple(lo + fraction * (hi - lo) for lo, hi in zip(low, high))
            hinge = 6.47 + (height - 1.25) * (8.33 - 6.47) / (3.21 - 1.25)
            angle = rudder if 1.25 < height < 3.21 else 0.0
            fin.append(section(station, angle=angle, hinge=hinge))
    wings.extend(
        [
            asb.Wing(name="fore", xsecs=[section(s, twist=fore) for s in FORE], symmetric=True),
            asb.Wing(name="fin", xsecs=fin),
            asb.Wing(name="ventral", xsecs=list(map(section, VENTRAL)), symmetric=True),
        ]
    )
    return asb.Airplane(s_ref=S, b_ref=B, c_ref=C, wings=wings)


def run(plane, n, c, alpha=0.0, p=0.0, q=0.0, r=0.0):
    op = asb.OperatingPoint(
        velocity=V, alpha=alpha, p=p * 2 * V / B, q=q * 2 * V / C, r=r * 2 * V / B
    )
    lattice = asb.VortexLatticeMethod(
        airplane=plane,
        op_point=op,
        spanwise_resolution=n,
        chordwise_resolution=c,
        align_trailing_vortices_with_wind=False,
    )
    coeff = lattice.run()
    cx, cy, cz = np.asarray(lattice.force_body) / (op.dynamic_pressure() * S)
    return np.array([cx, cy, cz, coeff["Cl"], coeff["Cm"], coeff["Cn"], coeff["CL"]])


def rate_row(plane, alpha, n, c, h=0.001):
    def diff(axis):
        return (run(plane, n, c, alpha, **{axis: h}) - run(plane, n, c, alpha, **{axis: -h})) / (
            2 * h
        )

    p, q, r = map(diff, ("p", "q", "r"))
    return [alpha, q[0], p[1], r[1], q[2], p[3], r[3], q[4], p[5], r[5]]


def control_slopes(n, c, h=2.0):
    def diff(axis):
        up = run(plan(True, **{axis: h}), n, c)
        down = run(plan(True, **{axis: -h}), n, c)
        return (up - down) / (2 * math.radians(h))

    fore, pitch, roll, yaw = map(diff, ("fore", "pitch", "roll", "rudder"))
    return [fore[4], pitch[4], roll[3], roll[5], yaw[3], yaw[5]]


if __name__ == "__main__":
    base = plan()
    for n, c in [(6, 4), (10, 6), (13, 8)]:
        slope = (run(base, n, c, 0.1) - run(base, n, c, -0.1)) / (2 * math.radians(0.1))
        print(
            "CLalpha",
            n,
            c,
            slope[6],
            "zero-degree rates",
            np.round(rate_row(base, 0, n, c), 5),
            flush=True,
        )
    for angle in (-8, -4, 0, 4, 8, 12, 16):
        print("rates", *[f"{x:.8f}" for x in rate_row(base, angle, 13, 8)], flush=True)
    for n, c in [(2, 6), (3, 9), (4, 12)]:
        print("controls", n, c, *control_slopes(n, c), flush=True)
