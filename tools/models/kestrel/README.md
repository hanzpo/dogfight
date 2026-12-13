# Kestrel 42

Kestrel is an original fictional ship. The Blender file holds the hull, the gallery openings, four static lift platforms, the island and the rigging. The game adds the walking surface and its paint separately. In Blender, switch to Material Preview for the lettering, weathering and glazing. The default solid view shows the vertex colours.

## Placement

Use metres and keep the ship's origin on the flight deck. Blender uses +X to port, −Y towards the bow and +Z up. The exported glTF uses +X to port, +Z towards the bow and +Y up.

- The 27 vertices along the top of the rim follow [DECK_OUTLINE](../../../src/sim/carrier-layout.ts) at Y = 0. The inset underlay sits 0.31 m below the walking surface.
- The waterline sits at Y = −19. The dark stripe straddles it so that ship motion can expose the underwater paint.
- All geometry above Y = 0 fits inside the island rectangle, X from −33 to −21 and Z from −75 to −37. The mast reaches Y = 44.44.
- The lift recesses and edge beams align with the deck paint. The port lift's inner edge sits at X = 24.7 to clear the angled stripe.

## Moving deflector

[The second Blender file](deflector.blend) holds one two-metre section, shown raised. Its three collections have separate origins at the deck hinge, lower arm and upper link. Edit the geometry in Edit Mode to keep those pivots. The exporter strips the preview transforms in memory and stores the three prototypes below the deck. The viewer draws six instances of each only on the active track. The upper face uses the same patch of deck paint in both poses.

The ribs, paired arms and striped lip were drawn from [this view of the back of a raised panel](https://www.dvidshub.net/image/6325344/uss-carl-vinson-cvn-70-sailor-signals-jet-blast-deflector-raised). The dimensions and linkage are fitted to Kestrel. [The viewer](../../../src/viewer/carrier-deflector.ts) solves the joint positions from the bar animation. The panel is a visual detail.

## Editing and export

Open `kestrel.blend` in Blender 5.0. Its nine assembly collections keep the shell, galleries, lift wells, deckhouses and small fittings editable. The hidden `REF • Kestrel lofting` collection contains orthographic guides and a packed broadside for scale comparison. Toggle its eye in the Outliner to check proportions.

The steel material multiplies the packed atlas by `Tone`, a per-corner colour layer carrying paint variations and baked local occlusion. The other two materials use this layer for tinted glass and warm lights. Preserve the layer when editing. Changes to geometry may need touch-ups in Vertex Paint, especially under overhangs. Export keeps the current shading.

Edit `kestrel.svg` to change the hull paint or markings. The upper strip holds the waterline plating, the middle contains hardware and general steel, and the lower half contains the island markings, crest, shutters and stern name. The number and lettering are paths. Rasterise with SVG filters enabled at 2048 × 2048 in sRGB. The supplied JPEG used Chromium's canvas encoder at quality 0.85. Replace `Kestrel • topsides atlas` in Blender's Image Editor, pack the image and save the blend.

From the repository root, run in a fresh Blender process.

```sh
blender --background --factory-startup tools/models/kestrel/kestrel.blend \
  --python-exit-code 1 --python tools/models/kestrel/export.py
```

This writes [the runtime GLB](../../../public/models/kestrel.glb). The helper joins the visible assemblies in memory, exports the three materials and reuses the fleet's glTF attribute packing. The reference collection stays out of the export. The static hull has 34,590 triangles and three draw calls. The deflector adds 1,516 triangles per section across three additional instanced draws when raised. Check the rim, lift corners and island bounds against the game deck after changing the shape.

## Visual references

- [Congressional Budget Office, *An Analysis of the Navy’s 2025 Shipbuilding Plan*, PDF p. 41](https://www.govinfo.gov/content/pkg/GOVPUB-Y10-PURL-gpo237793/pdf/GOVPUB-Y10-PURL-gpo237793.pdf#page=41). The editable file contains a crop of the broadside illustration, scaled to the fictional 325 m deck. CBO credits Casey Labrack for graphics.
- [US Navy overhead photograph](https://www.dvidshub.net/image/1338419/uss-george-hw-bush). The photograph informed the relationship between the deck edge, overhangs and island.
- [Danny DeAngelis, Norfolk Naval Shipyard, October 2020, PDF p. 6](https://media-cdn.dvidshub.net/pubs/pdf_56331.pdf#page=6). The side view shows the interrupted catwalks and deep openings below the edge.
- [Puget Sound Naval Shipyard, *Salute*, 17 February 2022, cover](https://media-cdn.dvidshub.net/pubs/pdf_62058.pdf#page=1). The low angle shows the flare of the bow and the silhouette of the mast.
- [Dry dock stern view](https://commons.wikimedia.org/wiki/File:Stern_view_of_USS_Nimitz_%28CVN-68%29_in_Dry_Dock_No._6_of_the_Puget_Sound_Naval_Shipyard,_5_March_2018_%28180305-N-CC918-007%29.JPG) and [Norfolk arrival, 1981](https://commons.wikimedia.org/wiki/File:USS_Nimitz_%28CVN-68%29_returning_to_Norfolk_1981.JPEG). The two stern views show the underside of the overhangs and the projecting service platforms.

All shipped geometry and paint are original. None of the reference photographs are embedded in the ship.
