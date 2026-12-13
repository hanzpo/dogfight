from kit import BODY, LUG_HEIGHT, PALETTES, Profile, Store, boattail, ogive, palette

SPACING = 0.762


def tank(store_id, d, nose, cylinder, tip=0.04, tail_tip=0.03, lug_at=0.47, colour="tank"):
    """Ogive nose of length `nose`, a straight middle of length `cylinder`, then a tail tapering to `tail_tip`."""
    R, L = d["diameterM"] / 2, d["lengthM"]
    mid = lug_at * L
    store = Store(store_id, (mid - SPACING / 2, mid + SPACING / 2), LUG_HEIGHT, count=24)
    profile = Profile().add(ogive(0.0, nose, tip, R, 7))
    profile.add(boattail(nose + cylinder, L, R, tail_tip, 7, 1.8))
    store.body(profile, cap=BODY, cap_nose=BODY)
    store.bomb_lugs(width=0.016, length=0.05)
    return store, palette(PALETTES[colour])


def tank300(d):
    return tank("tank300", d, 1.45, 1.35)


def tank370(d):
    return tank("tank370", d, 1.75, 1.25)


def tank330(d):
    return tank("tank330", d, 1.55, 1.70)


def tank610(d):
    return tank("tank610", d, 2.10, 3.00, tail_tip=0.06)


def tank275(d):
    return tank("tank275", d, 1.65, 1.40, tip=0.015, tail_tip=0.02)


def ptb1150(d):
    return tank("ptb1150", d, 1.80, 1.90, colour="tank_ru")


def rpl522(d):
    return tank("rpl522", d, 1.90, 2.15)


def tank1100(d):
    return tank("tank1100", d, 1.45, 1.65)


def tank1600(d):
    return tank("tank1600", d, 2.10, 2.20, tail_tip=0.05)


def tank800(d):
    return tank("tank800", d, 1.50, 1.55)


BUILDERS = {f.__name__: f for f in (tank300, tank370, tank330, tank610, tank275, ptb1150, rpl522, tank1100, tank1600, tank800)}
