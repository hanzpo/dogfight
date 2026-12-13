from kit import DARK, LUG_HEIGHT, METAL, PALETTES, Profile, Store, boattail, cone, palette


def hydra_pod(store_id, d, lugs, rings):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store(store_id, lugs, LUG_HEIGHT, count=24)
    profile = Profile().add([(0.0, R - 0.012), (0.012, R)], METAL)
    profile.add(cone(0.012, L - 0.30, R, R)).add(boattail(L - 0.30, L, R, R - 0.03, 3))
    store.body(profile, cap=DARK, cap_nose=METAL)
    store.tubes(0.0, rings, 0.036, 0.30)
    store.recess(L, R - 0.05, 0.08, forward=False)
    store.bomb_lugs()
    return store, palette(PALETTES["pod_us"])


def lau68(d):
    return hydra_pod("lau68", d, (1.025, 1.381), [(0.0, 1, 0), (0.077, 6, 0)])


def lau61(d):
    return hydra_pod("lau61", d, (0.927, 1.283), [(0.0, 1, 0), (0.078, 6, 0), (0.153, 12, 15)])


def b8m1(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("b8m1", (1.25, 1.50), LUG_HEIGHT, count=24)
    profile = Profile().add([(0.0, 0.0), (0.03, 0.022)], METAL)
    profile.add([(0.03, 0.022), (0.30, R - 0.006), (0.34, R)])
    profile.add(cone(0.34, L - 0.32, R, R)).add(boattail(L - 0.32, L, R, R - 0.045, 3))
    store.body(profile, cap=DARK)
    store.tubes(0.0, [(0.112, 8, 22.5), (0.203, 12, 0)], 0.04, 0.42)
    store.recess(L, R - 0.07, 0.08, forward=False)
    store.bomb_lugs()
    return store, palette(PALETTES["pod_ru"])


def hf7(d):
    R, L = d["diameterM"] / 2, d["lengthM"]
    store = Store("hf7", (0.90, 1.15), LUG_HEIGHT, count=24)
    profile = Profile().add([(0.0, R - 0.014), (0.014, R)], METAL)
    profile.add(cone(0.014, L - 0.42, R, R)).add(boattail(L - 0.42, L, R, R - 0.075, 3))
    store.body(profile, cap=DARK, cap_nose=METAL)
    store.tubes(0.0, [(0.0, 1, 0), (0.115, 6, 0)], 0.047, 0.34)
    store.recess(L, R - 0.11, 0.08, forward=False)
    store.bomb_lugs()
    return store, palette(PALETTES["pod_ru"])


BUILDERS = {f.__name__: f for f in (lau68, lau61, b8m1, hf7)}
