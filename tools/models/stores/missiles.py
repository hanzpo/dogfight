import math

from kit import ACCENT, BODY, BROWN, DARK, GLASS, LUG_HEIGHT, METAL, PALETTES, Profile, RADOME, Store, YELLOW, cone, dome, ogive, palette

X = (45, 135, 225, 315)


def tail(profile, length, radius, nozzle):
    s = profile.points[-1][0]
    return profile.add([(s, radius), (length - 0.02, radius), (length, nozzle)], BODY)


def rollerons(store, r, s, size=0.042):
    for roll in X:
        a = math.radians(roll)
        store.disc(store.at(s, roll, r), (math.cos(a), -math.sin(a), 0.0), size, 0.007, 10)


def radar_nose(profile, length, radius, tip=0.16):
    """An ogive radome with a rounded tip of `tip` times the body radius."""
    cap = dome(0.0, tip * radius, 2, 60)
    profile.add(cap, RADOME)
    return profile.add(ogive(cap[-1][0], length - cap[-1][0], cap[-1][1], radius, 6), RADOME)


def aim9m(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("aim9m", (1.30, 1.80, 2.30), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.034, 3, 80), GLASS)
    profile.add([(0.034, 0.045), (0.065, 0.047)], METAL).add(cone(0.065, 0.22, 0.047, R), ACCENT)
    tail(profile, L, R, 0.052)
    profile.band(0.22, 0.80, ACCENT).band(0.80, 0.87, DARK).band(0.92, 0.97, YELLOW).band(1.20, 1.25, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 0.26, 0.21), (0.095, 0.33, 0.14), (0.20, 0.455, 0.015)], 0.05)
    store.fins(X, [(R, 2.40, 0.40), (0.32, 2.68, 0.12)], 0.035)
    rollerons(store, 0.295, 2.765)
    store.hangers()
    return store, palette(PALETTES["missile"], accent="#7d7f72")


def aim9p(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("aim9p", (1.45, 1.95, 2.45), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.024, 3, 80), GLASS)
    profile.add(ogive(0.02, 0.16, 0.026, 0.057, 4), ACCENT).add([(0.18, 0.06), (0.19, R)], METAL)
    tail(profile, L, R, 0.052)
    profile.band(0.95, 1.01, DARK).band(1.05, 1.10, YELLOW).band(1.35, 1.40, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 0.35, 0.28), (0.139, 0.54, 0.11), (0.225, 0.565, 0.105)], 0.04)
    store.fins(X, [(R, 2.62, 0.40), (0.28, 2.90, 0.12)], 0.035)
    rollerons(store, 0.255, 2.985, 0.04)
    store.hangers()
    return store, palette(PALETTES["missile"], accent="#3a3434")


def irist(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("irist", (1.25, 2.20), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.036, 3, 85), GLASS)
    profile.add(ogive(0.033, 0.25, 0.042, R, 4))
    tail(profile, L, R, 0.05)
    profile.band(0.62, 0.67, YELLOW).band(1.00, 1.05, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.10, 0.55), (0.135, 1.45, 0.18)], 0.03)
    store.fins(X, [(R, 2.25, 0.62), (0.225, 2.42, 0.46)], 0.025)
    store.hangers()
    return store, palette(PALETTES["missile"])


def r60m(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("r60m", (1.00, 1.60), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.035, 3, 80), GLASS)
    profile.add(cone(0.03, 0.10, 0.038, 0.05)).add(cone(0.10, 0.24, 0.05, R))
    tail(profile, L, R, 0.048)
    store.body(profile, cap=DARK)
    store.fins(X, [(0.05, 0.11, 0.15), (0.11, 0.136, 0.124)], 0.05)
    store.fins(X, [(R, 0.41, 0.125), (0.115, 0.49, 0.045)], 0.05)
    store.fins(X, [(R, 1.37, 0.75), (0.195, 1.88, 0.24)], 0.025)
    rollerons(store, 0.18, 2.07, 0.03)
    store.hangers()
    return store, palette(PALETTES["missile_ru"])


def r73(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("r73", (1.05, 2.05), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.05, 3, 80), GLASS)
    profile.add(ogive(0.041, 0.16, 0.06, R, 4))
    tail(profile, L, R, 0.07)
    store.body(profile, cap=DARK)
    store.fins(X, [(0.075, 0.11, 0.10), (0.15, 0.19, 0.025)], 0.05)
    store.fins(X, [(R, 0.24, 0.34), (0.22, 0.40, 0.18)], 0.035)
    store.fins(X, [(R, 2.28, 0.56), (0.255, 2.50, 0.32)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile_ru"])


def magic2(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("magic2", (0.95, 1.85), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.065, 3, 85), GLASS)
    profile.add([(0.059, 0.068), (0.10, 0.07)], METAL).add(cone(0.10, 0.16, 0.07, R))
    tail(profile, L, R, 0.06)
    profile.band(0.75, 0.80, YELLOW).band(1.10, 1.15, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 0.17, 0.14), (0.195, 0.25, 0.05)], 0.05)
    store.fins(X, [(R, 0.36, 0.16), (0.20, 0.42, 0.09)], 0.05)
    store.fins(X, [(R, 2.13, 0.58), (0.33, 2.25, 0.44)], 0.025)
    store.hangers()
    return store, palette(PALETTES["missile"])


def aim7m(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("aim7m", (1.50, 2.262), LUG_HEIGHT)
    profile = tail(radar_nose(Profile(), 0.58, R, 0.2), L, R, 0.085)
    profile.band(1.05, 1.12, YELLOW).band(2.05, 2.12, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.40, 0.62), (0.51, 1.96, 0.07)], 0.03)
    store.fins(X, [(R, 3.10, 0.50), (0.405, 3.46, 0.14)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile"])


def r27(store_id, d, motor_radius, motor_from, wing_le):
    R, L = 0.115, d["lengthM"]
    store = Store(store_id, (motor_from + 0.35, motor_from + 1.15), LUG_HEIGHT)
    profile = radar_nose(Profile(), 0.66, R)
    if motor_radius > R:
        profile.add([(motor_from - 0.2, R), (motor_from, motor_radius)])
    profile.add([(L - 0.03, motor_radius), (L, motor_radius - 0.02)])
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 0.80, 0.50), (0.24, 1.00, 0.28)], 0.03)
    store.fins(X, [(R, 1.42, 0.12), (0.485, 1.22, 0.40)], 0.03)
    store.fins(X, [(motor_radius, wing_le, 0.72), (d["spanM"] / 2, wing_le + 0.30, 0.40)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile_ru"], radome="#e9e7df")


def r27r(d):
    return r27("r27r", d, 0.115, 1.85, 3.30)


def r27er(d):
    return r27("r27er", d, d["diameterM"] / 2, 1.95, 4.00)


def super530d(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("super530d", (1.40, 2.40), LUG_HEIGHT)
    profile = tail(radar_nose(Profile(), 0.62, R, 0.22), L, R, 0.11)
    profile.band(1.00, 1.07, YELLOW).band(1.80, 1.87, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.55, 1.87), (0.235, 1.72, 1.70)], 0.012)
    store.fins(X, [(R, 3.45, 0.30), (0.31, 3.52, 0.20)], 0.04)
    store.hangers()
    return store, palette(PALETTES["missile"], radome="#eeeeea")


def aim120c(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("aim120c", (1.10, 1.80, 2.50), LUG_HEIGHT)
    profile = tail(radar_nose(Profile(), 0.48, R), L, R, 0.075)
    profile.band(0.95, 1.02, YELLOW).band(1.45, 1.50, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.55, 0.40), (0.225, 1.83, 0.10)], 0.03)
    store.fins(X, [(R, 3.22, 0.36), (0.225, 3.38, 0.17)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile"])


def pl8(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("pl8", (1.05, 1.95), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, 0.06, 3, 80), GLASS)
    profile.add([(0.055, 0.064), (0.12, 0.066)], METAL).add(cone(0.12, 0.40, 0.066, R))
    tail(profile, L, R, 0.06)
    profile.band(0.95, 1.00, YELLOW).band(1.40, 1.45, BROWN)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 0.48, 0.34), (0.28, 0.72, 0.10)], 0.035)
    store.fins(X, [(R, 1.98, 0.66), (0.40, 2.42, 0.24)], 0.025)
    rollerons(store, 0.37, 2.62, 0.04)
    store.hangers()
    return store, palette(PALETTES["missile_ru"])


def pl11(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("pl11", (1.50, 2.262), LUG_HEIGHT)
    profile = tail(radar_nose(Profile(), 0.60, R, 0.2), L, R, 0.085)
    profile.band(1.62, 1.70, BROWN).band(0.92, 0.98, YELLOW)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.10, 0.50), (0.50, 1.38, 0.20)], 0.03)
    store.fins(X, [(R, 2.98, 0.70), (0.42, 3.28, 0.32)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile_ru"])


def pl12(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("pl12", (1.25, 2.55), LUG_HEIGHT)
    profile = tail(radar_nose(Profile(), 0.62, R), L, R, 0.08)
    profile.band(0.50, 0.53, ACCENT).band(0.55, 0.58, ACCENT).band(1.30, 1.35, YELLOW)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, 1.80, 0.42), (0.28, 2.06, 0.12)], 0.03)
    store.fins(X, [(R, 3.45, 0.37), (0.335, 3.60, 0.20)], 0.03)
    store.hangers()
    return store, palette(PALETTES["missile_ru"], radome="#ecebe6", accent="#2a3a8c")


def ground_missile(store_id, d, scheme):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store(store_id, (L * 0.35, L * 0.65), LUG_HEIGHT)
    profile = Profile().add(dome(0.0, R * 0.55, 3, 80), GLASS)
    profile.add(ogive(R * 0.45, L * 0.12, R * 0.45, R, 4), ACCENT)
    tail(profile, L, R, R * 0.8)
    store.body(profile, cap=DARK)
    store.fins(X, [(R, L * 0.24, L * 0.16), (d["spanM"] / 2, L * 0.32, L * 0.08)], 0.03)
    store.fins(X, [(R, L * 0.74, L * 0.18), (d["spanM"] / 2, L * 0.84, L * 0.08)], 0.03)
    store.hangers()
    return store, palette(PALETTES[scheme])


def agm65d(d):
    return ground_missile("agm65d", d, "missile")


def kh29t(d):
    return ground_missile("kh29t", d, "missile_ru")


def as30l(d):
    return ground_missile("as30l", d, "missile")


def kd88(d):
    return ground_missile("kd88", d, "missile_ru")


BUILDERS = {f.__name__: f for f in (aim9m, aim9p, irist, r60m, r73, magic2, aim7m, r27r, r27er, super530d, aim120c, pl8, pl11, pl12, agm65d, kh29t, as30l, kd88)}
