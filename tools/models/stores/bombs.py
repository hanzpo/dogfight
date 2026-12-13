from kit import BODY, DARK, LUG_HEIGHT, METAL, PALETTES, Profile, Store, YELLOW, boattail, cone, ogive, palette

X = (45, 135, 225, 315)


def bomb(fuze, nose, R, cylinder_end, tail, end):
    """Fuze (radius, length), ogive nose length, body radius, then boattail to (station, radius) and a cone to (station, radius)."""
    fuze_r, fuze_len = fuze
    profile = Profile().add([(0.0, fuze_r), (fuze_len, fuze_r)], METAL)
    profile.add(ogive(fuze_len, nose - fuze_len, fuze_r * 1.4, R, 6))
    profile.add(boattail(cylinder_end, tail[0], R, tail[1], 4))
    profile.add(cone(tail[0], end[0], tail[1], end[1]))
    return profile


def mk82(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("mk82", (0.742, 1.098), LUG_HEIGHT)
    profile = bomb((0.02, 0.05), 0.86, R, 1.45, (1.88, 0.085), (L, 0.045)).band(0.12, 0.22, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(0.085, 1.88, 0.28), (d["spanM"] / 2, 1.97, 0.20)], 0.035)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_us"])


def mk82se(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("mk82se", (0.742, 1.098), LUG_HEIGHT)
    profile = bomb((0.02, 0.05), 0.86, R, 1.45, (1.82, 0.09), (1.92, 0.07))
    profile.add([(1.92, 0.05), (L - 0.03, 0.05), (L - 0.03, 0.085), (L, 0.085)], METAL).band(0.12, 0.22, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(0.08, 1.52, 0.72), (d["spanM"] / 2, 1.60, 0.66)], 0.035, material=BODY)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_us"])


def mk84(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("mk84", (1.419, 2.181), LUG_HEIGHT)
    profile = bomb((0.03, 0.07), 1.50, R, 2.55, (3.30, 0.14), (L, 0.11)).band(0.26, 0.40, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(0.14, 3.28, 0.54), (d["spanM"] / 2, 3.46, 0.36)], 0.03)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_us"])


def m62(store_id, d, lugs, nose, cylinder_end, fin_le, fin_tip_le, ring_chord, end_r):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store(store_id, lugs, LUG_HEIGHT)
    profile = Profile().add([(0.0, 0.02), (0.02, 0.02)], METAL)
    profile.add(ogive(0.02, nose, 0.045, R, 6))
    profile.add(cone(cylinder_end, L - 0.02, R, end_r)).add([(L, end_r * 0.7)])
    store.body(profile, cap=DARK, cap_nose=METAL)
    tip = d["spanM"] / 2
    store.fins(X, [(profile.radius(fin_le), fin_le, L - 0.012 - fin_le), (tip, fin_tip_le, L - 0.012 - fin_tip_le)], 0.03)
    store.ring(L - 0.004 - ring_chord, ring_chord, tip + 0.004, 0.01)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_ru"])


def fab250(d):
    return m62("fab250", d, (0.355, 0.605), 0.30, 0.78, 1.38, 1.50, 0.13, 0.045)


def fab500(d):
    return m62("fab500", d, (0.79, 1.04), 0.62, 1.38, 1.86, 1.95, 0.20, 0.05)


def sampt25(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("sampt25", (0.82, 1.176), LUG_HEIGHT)
    profile = bomb((0.02, 0.05), 0.80, R, 1.50, (1.98, 0.09), (L, 0.06)).band(0.14, 0.22, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(0.09, 1.90, 0.45), (d["spanM"] / 2, 2.06, 0.30)], 0.035)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_fr"])


def b250_3(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("b250_3", (0.83, 1.08), LUG_HEIGHT)
    profile = bomb((0.02, 0.05), 0.82, R, 1.42, (1.86, 0.085), (L, 0.05)).band(0.14, 0.22, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(0.085, 1.80, 0.38), (d["spanM"] / 2, 1.94, 0.24)], 0.035)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_ru"])


def gbu12(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("gbu12", (1.05, 1.55), LUG_HEIGHT)
    profile = bomb((0.025, 0.08), 0.92, R, 2.05, (2.82, 0.075), (L, 0.04)).band(0.16, 0.28, YELLOW)
    store.body(profile, cap=METAL, cap_nose=METAL)
    store.fins(X, [(R, 0.72, 0.38), (0.42, 0.92, 0.18)], 0.025)
    store.fins(X, [(0.075, 2.60, 0.40), (d["spanM"] / 2, 2.82, 0.22)], 0.03)
    store.bomb_lugs()
    return store, palette(PALETTES["bomb_us"])


def kab500l(d):
    return m62("kab500l", d, (1.25, 1.75), 0.72, 2.35, 2.90, 3.08, 0.20, 0.05)


def ls500j(d):
    return m62("ls500j", d, (1.20, 1.70), 0.70, 2.25, 2.78, 2.96, 0.20, 0.05)


BUILDERS = {f.__name__: f for f in (mk82, mk82se, mk84, fab250, fab500, sampt25, b250_3, gbu12, kab500l, ls500j)}
