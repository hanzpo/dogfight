"""Build the projected paint atlases for finish.py. Run with uv run --with numpy --with pillow."""
from pathlib import Path


OUTPUT = Path("artifacts/dogfight")
SIZE = 2048
# Length, span, nose colour break, wing root and tip (leading and trailing
# stations), fin stencil position, upper base / pattern / underside / nose.
SCHEMES = {
    "f16c": (15.2, 9.9, 5.1, (1.35, .41, -3.38), (4.7, -2.28, -3.58), (-5.96, 1.93, "HL"), "626e7d 959fac b0bac2 787f83"),
    "f15c": (19.7, 13.3, 6.95, (1.95, .42, -4.92), (6.48, -4.12, -5.79), (-7.42, 1.85, "LN"), "8594a3 5e7185 a3acb6 747f86"),
    "fa18c": (17.3, 11.9, 6.8, (1.5, -.32, -4.16), (5.7, -2.27, -4.16), (-5.12, 1.76, "NG"), "858f99 7c8893 a5afb6 999990"),
    "mig29a": (17.6, 11.6, 5.32, (1.97, -.22, -4.41), (5.64, -3.88, -5.12), (-6, 1.55, "24"), "9da7a4 687e78 b3bbc0 555d60"),
    "su27s": (22.2, 15, 8.1, (2.8, -.03, -5.08), (7.2, -4.1, -6.45), (-6.57, 2.47, "52"), "94aec2 527497 b0c6cf d2d2c9"),
    "m2000c": (14.6, 9.35, 4.56, (1.1, 1.49, -5.11), (4.565, -4.11, -4.86), (-5.68, 2.25, "117"), "aabac3 597c9c b5c1cb 70787e"),
    "jas39c": (14.7, 8.3, 4.44, (1.1, -.12, -4.97), (4.0, -3.64, -4.8), (-5.22, 1.97, "215"), "818c94 737f88 b0bac0 696e70"),
    "f5e": (14.6, 8.25, 4.15, (1.0, -.735, -3.38), (3.95, -2.25, -3.17), (-5.09, 2.02, "03"), "96988c 545e51 bebeb3 353b3e"),
}


def rgb(code):
    import numpy as np
    return np.array(list(bytes.fromhex(code)), dtype=np.float32)


def paint(jet, spec):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont

    length, span, nose, root, tip, fin, colours = spec
    upper, second, lower, cone = map(rgb, colours.split())
    rng = np.random.default_rng(sum(map(ord, jet)))
    atlas = Image.new("RGB", (SIZE, SIZE))
    for view, offset, height in [("top", 0, 1024), ("belly", 1024, 512), ("side", 1536, 512)]:
        side = view == "side"
        scale = SIZE / length

        def xy(station, cross):
            return round(SIZE / 2 - station * scale), round(height * ((4.3 - cross) / 6 if side else .5 - cross / span))

        def noise(cols, rows):
            grid = Image.fromarray(rng.random((rows, cols), dtype=np.float32))
            return np.asarray(grid.resize((SIZE, height), Image.Resampling.BICUBIC)) - .5

        y, x = np.indices((height, SIZE), dtype=np.float32)
        station = (.5 - x / SIZE) * length
        cross = 4.3 - 6 * y / height if side else (.5 - y / height) * span
        pattern = noise(8, 3 if side else 6) + .34 * noise(19, 11) + .09 * noise(50, 28)
        if jet == "f16c":
            pattern = station - 1.8 + .28 * pattern
        mask = np.clip(pattern * 16 + .5, 0, 1)
        base = upper + mask[:, :, None] * (second - upper)
        if side:
            blend = np.clip((.06 - cross + pattern * .05) * 4, 0, 1)
            base += blend[:, :, None] * (lower - base)
        if view == "belly":
            base[:] = lower
        if jet == "su27s" and view == "top":
            base[pattern < -.23] = rgb("bbc8ca")
        if jet == "f5e" and view == "top":
            base[pattern < -.23] = rgb("ad9375")
        base[station > nose] = cone
        # Airflow streaks, sun-faded patches, fine grain and grime around the wing roots.
        wear = 12 * noise(24, 16) + 8 * noise(86, 90) + 6 * noise(61, 550) + 8 * noise(SIZE, height)
        if not side:
            wear -= 22 * np.exp(-((abs(cross) - root[0] * .77) / .27) ** 2) * np.exp(-((station + 2) / 3) ** 2)
        panel = Image.fromarray(np.clip(base + wear[:, :, None], 0, 255).astype(np.uint8))
        ink = ImageDraw.Draw(panel, "RGBA")
        seam = (26, 32, 38, 104)

        def line(points, colour=seam, width=2):
            ink.line([xy(*point) for point in points], fill=colour, width=width)

        def disk(z, x, radius, colour, outline=None):
            ink.ellipse([xy(z + radius, x + radius), xy(z - radius, x - radius)], fill=colour, outline=outline, width=2)

        def lettering(z, x, label, size, colour):
            try:
                font = ImageFont.truetype("Arial Bold.ttf", int(size * scale))
            except OSError:
                font = ImageFont.load_default(size=int(size * scale))
            ink.text(xy(z, x), label, fill=colour, font=font, anchor="mm")

        line([(nose, -span), (nose, span)], width=3)
        for z in [nose - .35, nose - 1.18, 1.22, .41, -.6, -2.12, -3.72, -4.3, -5.94, -6.36, -7.06]:
            line([(z, -1.1), (z, 1.05 if side else root[0])], width=2)
        if side:
            z, h, code = fin
            line([(z - .49, h - 1.0), (z - .52, h + 1.55)], width=3)
            line([(z + 2, h + .52), (z - 2, h + .52)])
            lettering(z, h, code, .49, (23, 30, 39, 196))
            lettering(z, h - .43, str(100 + sum(map(ord, jet)) % 890), .23, (29, 33, 37, 182))
            for x in [.02, .44]:
                line([(nose - .35, x), (1.3, x), (.8, x - .2), (-length * .39, x - .2)])
            for i in range(8):
                line([(1.03 - i * .052, .29), (.98 - i * .052, .15)], width=3)
            if jet == "fa18c":
                lettering(-2.95, .19, "NAVY", .31, (30, 35, 40, 160))
        else:
            for sign in [-1, 1]:
                def wing(t, chord):
                    x, front, back = (a + (b - a) * t for a, b in zip(root, tip))
                    return (front + chord * (back - front), x * sign)

                for fraction in [.065, .14, .72, .78]:
                    line([wing(0, fraction), wing(1, fraction)], width=3 if fraction == .78 else 2)
                for t in [.07, .34, .56, .81, .96]:
                    line([wing(t, .065), wing(t, .99 if t == .56 else .78)])
                for t in [.16, .29, .55, .88]:
                    disk(*wing(t, .49), .08, (175, 180, 185, 56), seam)
                for t in np.linspace(.1, .92, 36):
                    disk(*wing(t, .74), .008, (29, 31, 34, 116))
                # Walkways and service doors on the spine and engine covers.
                x = sign * root[0] * .58
                line([(1.1, x * .56), (.42, x), (-4.24, x), (-4.72, x * .83)], width=3)
                for z in [.12, -1.16, -2.68, -4.84]:
                    line([(z, x * .25), (z, x * .75), (z - .6, x * .75), (z - .65, x * .25), (z, x * .25)])
                    disk(z - .15, x * .5, .047, None, seam)
                if view == "top":
                    z, x = wing(.63, .41)
                    if jet == "m2000c":
                        for radius, colour in [(.34, "#973835"), (.24, "#d6d7cf"), (.14, "#345275")]:
                            disk(z, x, radius, colour)
                    elif jet in ("mig29a", "su27s"):
                        angles = np.arange(10) * np.pi / 5
                        radii = np.tile([.44, .18], 5)
                        ink.polygon([xy(z + r * np.cos(a), x + r * np.sin(a)) for a, r in zip(angles, radii)], (157, 42, 37, 209), outline="#dedcd7", width=2)
                    elif jet == "jas39c":
                        disk(z, x, .29, (75, 84, 90, 180), "#9ca7ad")
                        for dx, dz in [(-.1, .07), (.1, .07), (0, -.09)]:
                            lettering(z + dz, x + dx, "W", .11, "#b3bdc4")
                    elif sign == 1:
                        line([(z, x - .47), (z, x + .47)], (49, 57, 64, 175), 20)
                        line([(z, x - .44), (z, x + .44)], (181, 189, 192, 190), 9)
                        disk(z, x, .26, (48, 55, 62, 230))
                        angles = np.arange(10) * np.pi / 5
                        ink.polygon([xy(z + r * np.cos(a), x + r * np.sin(a)) for a, r in zip(angles, np.tile([.235, .095], 5))], "#aeb7bc")
        atlas.paste(panel, (0, offset))
    atlas.save(OUTPUT / f"{jet}.jpg", quality=91, subsampling=0)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for jet, spec in SCHEMES.items():
        paint(jet, spec)
