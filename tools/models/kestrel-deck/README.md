# Kestrel 42 flight deck

Edit `kestrel.svg` for the deck plan, numerals, paint, steel panels and fittings.
One SVG unit is one metre. The bow is at the top and port is on the left.
A point at ship coordinates `(x,z)` maps to SVG coordinates `(41-x,164-z)`.
For changes to the ship outline, lane or rails, keep those SVG groups aligned
with [the sim layout](../../../src/sim/carrier-layout.ts).

Run this from the repository root with Playwright Chromium installed.

```sh
node --import tsx tools/models/kestrel-deck/bake.mjs
```

The baker uses the layout for the rubber marks and cable sockets. It applies
seeded surface wear and exports one opaque 1024 × 4096 sRGB map to
`public/models/kestrel-deck.webp`. Pass an output path as the last argument
for a test bake. The renderer adds cables, rail slots, shuttles and lamps.

The original vector artwork draws on photographs of [landing-area wear](https://www.dvidshub.net/image/1338419/uss-george-hw-bush),
[bow lettering](https://www.dvidshub.net/image/7981878/uss-nimitz-out-sea),
[elevator borders and wheel tracks](https://www.dvidshub.net/image/7892493/nimitz-returns-home-port)
and [nonskid and tie-downs](https://hymyers.blogspot.com/2015/08/uss-george-h-w-bush-cvn-77-flight-deck.html).
