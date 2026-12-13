from kit import BODY, LUG_HEIGHT, PALETTES, Profile, Store, boattail, dome, ogive, palette

SPACING = 0.762
X = (45, 135, 225, 315)


def tank(store_id, d, nose, cylinder, tip=0.04, tail_tip=0.03, lug_at=0.47, colour="tank", blunt=0.0, power=1.8, fins=None):
    """
    A nose of length `nose`, a straight middle of length `cylinder`, then a
    tail tapering to `tail_tip`. With `blunt`, the nose starts as a rounded cap
    of that radius instead of a point. `fins` is (leading edge from the tail,
    root chord, tip chord, sweep) for four small fins in the X layout.
    """
    R, L = d["diameterM"] / 2, d["lengthM"]
    mid = lug_at * L
    store = Store(store_id, (mid - SPACING / 2, mid + SPACING / 2), LUG_HEIGHT, count=24)
    profile = Profile()
    if blunt:
        cap = dome(0.0, blunt, 4, 55.0)
        profile.add(cap)
        start, r0 = cap[-1]
        profile.add(ogive(start, nose - start, r0, R, 7)[1:])
    else:
        profile.add(ogive(0.0, nose, tip, R, 7))
    profile.add(boattail(nose + cylinder, L, R, tail_tip, 8, power))
    store.body(profile, cap=BODY, cap_nose=BODY)
    if fins:
        back, root, chord, sweep = fins
        span = d["spanM"] / 2
        lead = L - back
        store.fins(X, [(profile.radius(lead + root / 2), lead, root), (span, lead + sweep, chord)], 0.025)
    store.bomb_lugs(width=0.016, length=0.05)
    return store, palette(PALETTES[colour])


def tank300(d):
    return tank("tank300", d, 1.35, 1.45, blunt=0.16, tail_tip=0.04, power=1.5)


def tank370(d):
    return tank("tank370", d, 1.6, 1.5, blunt=0.17, tail_tip=0.035, power=1.4)


def tank330(d):
    return tank("tank330", d, 1.7, 1.55, tip=0.02, tail_tip=0.05, power=1.6, fins=(1.0, 0.55, 0.3, 0.25))


def tank610(d):
    return tank("tank610", d, 1.25, 4.35, blunt=0.3, tail_tip=0.11, power=2.2)


def tank275(d):
    return tank("tank275", d, 1.05, 2.3, blunt=0.14, tail_tip=0.03, power=1.1)


def ptb1150(d):
    return tank("ptb1150", d, 2.15, 1.05, tip=0.008, tail_tip=0.012, colour="tank_ru", power=1.3)


def rpl522(d):
    return tank("rpl522", d, 1.75, 2.35, tip=0.05, tail_tip=0.07, power=1.9)


def tank1100(d):
    return tank("tank1100", d, 1.05, 1.95, blunt=0.2, tail_tip=0.08, power=2.0)


def tank1600(d):
    return tank("tank1600", d, 2.2, 1.6, tip=0.03, tail_tip=0.05, power=1.6)


def tank800(d):
    return tank("tank800", d, 1.45, 1.25, tip=0.03, tail_tip=0.04, power=1.7)


BUILDERS = {f.__name__: f for f in (tank300, tank370, tank330, tank610, tank275, ptb1150, rpl522, tank1100, tank1600, tank800)}
