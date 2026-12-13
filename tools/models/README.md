# Aircraft models

The editable source for all nine aircraft is [studio/aircraft.blend](studio/aircraft.blend).
Each collection contains one aircraft. Enable the collection you want to edit in the
Outliner and hide the others. For aircraft with alignment guides, enable the matching
`REF` collection and check the three orthographic views. The reference
objects stay out of the game exports.
Each aircraft’s default paint is packed into the file.

## Check and export

Run from the repository root. These commands use Blender 5 in background mode.
The audit triangulates an inspection copy and checks for degenerate faces, bad
edges, inconsistent winding and intersections within each connected component.
Every closed shell must have positive signed volume. This catches whole
panels facing inward even when every adjacent pair of triangles agrees.
Before welding, it checks every render triangle for collapsed bevels and verifies
that each corner normal lies within 60° of the geometric normal. A separate
[test](../../test/aircraft-normals.test.ts) checks the same angle bound on the
shipped files using the game's glTF loader. On thin surfaces, mark the perimeter
and root seams sharp where the two sides would otherwise share shading.
The cockpit lining has an open rim. The cockpit, seat and pilot must all
clear the canopy glass. The audit checks these triangles in world space
before export. Separate mesh parts such as the helmet and visor can overlap.
In the neutral pose, the audit also checks that each shell connects to the
largest shell through a chain of intersecting surfaces. The check uses world
space so it includes separate control surfaces with their own pivots. For the
nine jets the audit repeats that check at all 103 brake positions.
It reads the travel of each panel from [`airbrake.ts`](../../src/sim/airbrake.ts),
the same values the viewer uses.
The main panel, sleeve and ram must clear the fuselage, the sleeve and ram
must stay connected and neither may cut through the panel. The smaller
attachment fittings may intersect. The MiG has two panels, each with
two parallel struts. Each rod must slide through exactly one sleeve. The
two panels must clear one another. Check the remaining clearances in the
viewer, especially around the canopy and exhausts.

A panel without a `hingeAxis` turns about X. `SpeedbrakeLower` opens by the
negative lower travel and `SpeedbrakeL` and `SpeedbrakeR` each carry their
own axis. Every open brake shows a closed well and a panel with an inner
face. The F-16C petals hang on hinge knuckles beside the nozzle and have no
ram, after the four-element clamshell in T.O. 1F-16A-1, p. 1-8. The Hornet
panel follows the painted outline between the fins (NATOPS A1-F18AC-NFM-000,
2.8.4.8). Its inner face follows the skin because the spine falls away under
the aft point. The F-5E pair sits under the centre fuselage ahead of the main
gear doors (T.O. 1F-5E-1, fig. 1-2 and p. 1-66). The Mirage 2000C has one
panel above and one below each wing root. The Gripen plates open outboard
from a hinge at their front edge, between the narrow hinge fairing and the
wing fillet (IPMS Stockholm, JAS 39 Gripen in detail, part 1). The real
plate also continues above the fairing; the model keeps it below so that the
fairing stays whole.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
MASTER=tools/models/studio/aircraft.blend
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/audit.py
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/export.py
node tools/models/previews.mjs
npm test
```

Pass aircraft IDs after `--` for a partial Blender export or audit. Use the same IDs
after the script name for partial paint and preview builds. A complete
single-aircraft paint update looks like this.

```sh
node tools/models/studio/livery.mjs f16c
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/reload_paint.py -- f16c
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/audit.py
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/export.py -- f16c
node tools/models/previews.mjs f16c
```

The exporter bakes local shading on the assembled aircraft using 96 short
hemisphere rays per sample. On larger triangles it also fits the shade to
three interior samples so a covered root does not darken an entire wing.
Clear glazing, cockpit vertex paint and the moving speedbrake stay separate.
The temporary colour layer is removed after export. The exported GLB uses
8-bit shading, 16-bit texture coordinates and [16-bit normals](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md).
Positions, indices, cockpit colours and livery images keep their original precision.

Export replaces the matching public GLBs. The earlier `build.py` pipeline
recreates the original base meshes of four jets and overwrites those exports.
Use the studio file to preserve the mesh edits, UVs, materials and markings.

### Paint

Edit the vector artwork in `studio/livery.mjs` and regenerate only when changing
the paint. Run the following commands before the checks above. Repacking saves
the Blender file, including the new 2048 × 2048 textures. The artwork and
thumbnail scripts require Playwright Chromium.

```sh
node tools/models/studio/livery.mjs
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/reload_paint.py
```

### Alternate liveries

Choose the paint swatch under the aircraft name in the hangar. Dogfight
remembers the last scheme for each aircraft. Opponents and replays use
per-seat choices, so two copies of the same jet can wear different markings.
The [livery list](../../src/sim/liveries.ts) maps each aircraft to its
built-in scheme and optional WebP maps. Only the selected map downloads.
The viewer preserves glass, metalwork, shading and the flight surfaces.

Pass an aircraft ID and a paint ID separated by a colon to update one
alternate, for example `node tools/models/studio/livery.mjs fa18c:cf18`.
That writes `public/liveries/fa18c/cf18.webp`. Only UV edits and changes to
the embedded scheme need a Blender export.

For the J-10A, see the [studio notes, references and paint workflow](studio/j10a.md).
The default is PLAAF 50655. The Bayi 07 variant uses its own upper and
lower wing patterns and separate lettering for each side.

The CF-18 option applies the markings of
[RCAF 188774](https://www.airteamimages.com/mcdonnell-douglas-cf-18-hornet_188774_canada-royal-canadian-air-force_462065)
to the F/A-18C. The [lower view of 188776](https://www.airteamimages.com/mcdonnell-douglas-cf-18-hornet_188776_canada-royal-canadian-air-force_456174)
shows the false canopy and the [upper view of 188783](https://www.targeta.co.uk/low_level_logs2018d.htm)
shows the reversed placement of the roundel and number. The port light is
painted on. The lower wing panels and inner fins have separate UV islands
to keep those markings off the opposite wing and tail.

The German MiG-29A wears the [JG 73 markings of 29+05](https://jetjournal.net/journal/streitkraefte/abschied-von-den-mig-29-2-fly-out)
from a MiG-29G. The [walkaround](https://www.ipmsstockholm.se/home/mikoyan-gurevich-mig-29a-fulcrum-in-detail/)
shows the grey paint and the asymmetrical wing insignia. The Su-27S
adapts the digital pattern of [Ukrainian Su-27P Blue 58](https://commons.wikimedia.org/wiki/File:Ukrainian_Air_Force_Sukhoi_Su-27P_Flanker_(29583343448).jpg).
Each outer fin has its own markings. The inner faces share a plain pattern.

Hungarian Gripen 30 carries an interpretation of the
[2023 Puma display scheme](https://www.pozsgay.hu/cikk/101_1_puma_squadron_tiger_meet_2023/).
The [Hungarian Air Force photos](https://honvedelem.hu/hirek/magyar-puma-a-tigrisek-kozt.html)
show its use at NATO Tiger Meet. The motto reads in English on the port
side and in Hungarian on the starboard side.

The Aegean Mirage carries [Greek markings for 217](https://www.airhistory.net/photo/187848/217)
on the French 2000C mesh. Compare the [port side](https://www.blogbeforeflight.net/2018/03/hellenic-air-force-mirage-2000.html)
and the [upper pattern](https://www.avionslegendaires.net/2023/09/actu/lelegance-et-la-finesse-du-mirage-2000/)
for the lettering, wing roundels and pale grey patches.

The Patrouille Suisse F-5E uses [J-3081 in profile](https://eastwings.blogspot.com/2020/05/f-5e-tiger-ii-swiss-air-force_12.html)
and its [front quarter at Payerne](https://www.flugzeug-bild.de/bild/militaerflugzeuge~northrop~f-5/71052/swiss-air-force-j-3081-northrop-f-5e.html).
The [team in formation](https://www.retotwerenbold.ch/flugzeuge/patrouille-suisse)
shows how the angled white cross wraps over the wing roots. Compare the
[Swiss Air Force page](https://www.vtg.admin.ch/en/patrouille-suisse-en)
for the upper and lower colours.

The Arctic F-16C follows [86-0314 in its 354 FW markings](https://www.usaf-sig.org/index.php/references/reviews/118-decal-reviews/5-afterburner-decals-ad48-034-arctic-aggressor-f-16s).
Compare the [four views for aircraft A](https://cdn.simba-dickie-group.de/downloads/300061106/300061106_F-16C-N_Aggressor_Adversary.pdf#page=17)
for the different upper and lower bands and [18th AGRS photos](https://www.f-16.net/f-16-news-article2718.html)
for the contrast of the white, grey and charcoal in flight.

The blue F-15C uses [photos of 78-0515](https://www.globalaviationresource.com/v2/2014/09/26/aviation-news-65th-aggressor-squadron-deactivated/)
and the [65th AGRS profiles](https://www.hyperscale.com/2012/reviews/decals/afterburner48081reviewrk_1.htm).
The [upper fuselage of a squadron mate](https://www.airforcetimes.com/news/your-air-force/2019/05/11/aggressor-squadron-will-reactivate-with-fifth-gen-aircraft/)
and a [scale-model guide](https://www.super-hobby.com/products/F-15-C-Eagle-Aggressor-Anthology-Camouflage-Die-cut-Flexible-Mask-for-Accurate-Airframe-Painting-for-GWH-L7205-S7205.html)
helped fill gaps in the upper and underside views. Small crests on both
aircraft are simplified at atlas resolution.

### Drawing comparisons

```sh
"$BLENDER" -b "$MASTER" --python-exit-code 1 -P tools/models/studio/audit.py -- --views
for jet in f5e jas39c su27s m2000c; do
  uv run --with pillow --with numpy python tools/models/compare.py "$jet" artifacts/studio
done
```

The overlay PNGs show agreement in grey, extra model area in red and extra
drawing area in blue. These scores measure silhouette overlap at the fitted
position. They do not measure paint accuracy or fidelity to a particular aircraft.

| Aircraft | Top | Side | Front |
| --- | ---: | ---: | ---: |
| F-5E | 96.8% | 96.7% | 75.6% |
| Gripen C | 96.8% | 96.2% | 85.7% |
| Su-27S | 95.8% | 94.1% | 54.3% |
| Mirage 2000C | 97.9% | 93.4% | 73.3% |

The front views include small features, external loads and landing gear absent
from the game models. The Su-27 drawing uses a separate front-view scale. Even
with the span correction in `references/su27s.json`, its canopy and centre
section still differ. Inspect those regions against photos as well.

### Visual sources

The game uses original artwork. Some liveries combine colours and markings
from different aircraft. The display references include simulator screenshots
and show general typography and composition.

| Aircraft | Exterior | Cockpit or display |
| --- | --- | --- |
| F-5E | [Camouflage](https://www.tapatalk.com/groups/hyperscale/f-5e-tiger-ii-bien-hoa-ab-south-vietnam-1974-t541063.html) | [Cockpit photo](https://aviationsmilitaires.net/v3/galleries/photos/5990/) |
| MiG-29A | [Profile](https://commons.wikimedia.org/wiki/File%3AMikoyan-Gurevich_MiG-29A_%289-12A%29%2C_Czechoslovakia_-_Air_Force_AN0704750.jpg) | [Simulator](https://forum.dcs.world/topic/124007-mig-29-6dof-cockpit-in-dcs-15/page/5/) |
| JAS 39C | [Markings](https://www.fhs.se/en/swedish-defence-university/stories/2019-06-20-why-are-swedish-fighter-jets-gray.html) | [Saab](https://www.saab.com/products/gripen-c-series) |
| Su-27S | [Rear view](https://www.europeanairshows.co.uk/aviation-anniversaries/may/sukhoi-su-27-first-flight) | [Simulator](https://forum.dcs.world/topic/102296-search-layout-pics-of-su-27amp33-cockpit/) |
| F-16C | [Fin](https://www.f-16.net/g3/f-16-photos/album38/album64/88-0419_005) | [Simulator](https://ameblo.jp/taka424-24/entry-12625538037.html) |
| F-15C | [Profile](https://www.planespotters.net/photo/1800892/79-0053-united-states-air-force-mcdonnell-douglas-f-15c-eagle) | [Simulator](https://forum.dcs.world/topic/165401-f-15-flap-extensionretraction-problem/) |
| F/A-18C | [Airshow](https://www.airtattoo.com/the-airshow/aircraft-and-pilots/aircraft-updates/aircraft-2026/mcdonnell-douglas-fa-18c-hornet/) | [Simulator](https://www.aerofly.com/features/aircraft/f18/) |
| Mirage 2000C | [Markings](https://www.planespotters.net/photo/1769517/2-ey-armee-de-lair-french-air-force-dassault-mirage-2000c) | [Simulator](https://forums.mudspike.com/t/dcs-world-mirage-2000-c-the-hunter-is-here/1338) |

Additional views include the [F-5 aggressor](https://theclio.com/entry/101299),
[Gripen 39223](https://www.planespotters.net/photo/1350698/39223-swedish-air-force-saab-jas-39c-gripen) and the
[Swedish airshow banked view](https://www.jn-photo.se/Air-Show-Reviews/2016/Flygdagarna-2016).

The JAS 39C follows the fin numerals, grey nose and canopy of 39223 above.
Compare the [head-on photograph](https://www.targeta.co.uk/lulea_2020.htm)
for the intake openings and canard roots, and the
[overhead view](https://www.airtattoo.com/the-airshow/aircraft-and-pilots/aircraft-updates/aircraft-2026/saab-jas-39c-gripen/)
for the size and orientation of the [low-visibility crowns](https://commons.wikimedia.org/wiki/File:Roundel_of_Sweden_%E2%80%93_Low_Visibility.svg).
The [exhaust detail](https://www.flying-tigers.co.uk/2018/saab-jas-39-gripen-aviation-72-updates-and-air-commander-latest-announcement/)
shows the finish and dark notches at the panel edges. These share one image with
the paint. Keep the upper left corner of the top view free for the recessed
intakes, titanium and fairings. Fine service lettering and weathering are approximate.
The [canard detail](https://commons.wikimedia.org/wiki/File:Saab_JAS_39_Gripen_Canard.jpg)
shows the stepped inner edge and bearing on a two-seater. Use 39223 for
the single-seat cockpit and intake markings. Keep both foreplanes on the
nose section, with their pivots in the cutouts in the intake fairings.
Their pitch animation reverses the tailplane motion. Travel and mixing
are visual estimates based on the game's control state.

The Su-27S wears the blue 388 scheme from Le Bourget in 1989. Compare the
[canopy, nose lettering and rear views](https://ipms.nl/walkarounds/walkaround-jets/walkaround-sukhoi-flanker)
with the [close-ups from the show](https://b-domke.de/AviationImages/Flanker.html),
especially the different tips on the [two](https://b-domke.de/AviationImages/Flanker/0977.html)
[fins](https://b-domke.de/AviationImages/Flanker/0980.html). The red stars face
outward. Separate UV islands cover the inner fin faces, the recessed inlets
and the metal exhaust panels. The fixed [tail fairings](https://b-domke.de/AviationImages/Flanker/0974.html)
use the strip above the forebody in the side view, next to the wingtip
parts. Check the seam at full travel in both directions. Use the
[front photograph](https://asian-defence-news.blogspot.com/2016/10/russian-air-force-su-27-in-lipetsk-air.html)
to check the cant of the inlets and the [display photos](https://www.europeanairshows.co.uk/performers/ukrainian-air-force-su-27-flanker-display-team)
to check the dorsal panel outline. Compare the raised brake with the
[rear view](https://vpk.name/images/i881563.html) and
[underside details](https://pikabu.ru/story/o_vizualnyikh_razlichiyakh_istrebiteley_semeystva_su27_5133292).
These show other airframes. The panel opens 54°, as in the simulation.
Small stencils and heat discolouration are visual estimates.

The MiG-29A follows Blue 10 at Farnborough in 1988. Check the
[profile](https://b-domke.de/AviationImages/Fulcrum/0624.html),
[canopy](https://b-domke.de/AviationImages/Fulcrum/0625.html),
[inlet shape](https://b-domke.de/AviationImages/Fulcrum/0635.html)
and [fin markings](https://b-domke.de/AviationImages/Fulcrum/0637.html).
The white numerals and red stars appear on the outer fin faces only.
Compare the [plan and profile drawings](https://www.eduard.com/out/media/1157.pdf#page=9)
with the [view from above](https://commons.wikimedia.org/wiki/File:Polish_MiG-29_Fulcrum.jpg).
Use the [rear view](https://www.flugzeug-bild.de/bild/militaerflugzeuge~mig~mig-29/70319/triebwerk-und-seitenleitwerk-der-polnischen-mig-29.html)
and [raised and lowered brake panels](https://www.mycity-military.com/slika.php?slika=139754_52461480_MIG-29+AIR+BRAKE.jpg)
for the split opening around the fixed centre housing. The last three
photographs show other aircraft. The doors open 56° and 60°, as in the
simulation. Fine stencils and weathering are estimates. The recesses and metal bands share the paint atlas.

The Mirage 2000C follows [2-EY, no. 42 at Orange](https://www.planespotters.net/photo/1769517/2-ey-armee-de-lair-french-air-force-dassault-mirage-2000c).
Compare the [front quarter at Albacete](https://commons.wikimedia.org/wiki/File:FRA_Mirage_2000,_Albacete_AFB,_Spain,_NATO_Trident_Juncture_15_(22721915166).jpg)
for the intake shoulders and canopy. The [view from above](https://commons.wikimedia.org/wiki/File:Mirage_2000C_in-flight.jpg)
and [Luc Colin's walkaround](http://www.primeportal.net/hangar/luc_colin3/mirage_2000c_french_af/)
show other aircraft. See photos 16, 19, 20 and 23 for the exhaust plates,
wing markings, scoops and fin fairing. The recess and plating use the
corners of the main livery. The starboard insignia, minor stencils and
weathering are interpretations. The three-view shows an open canopy and
omits the refuelling probe. In photos
[19](https://data3.primeportal.net/hangar/luc_colin3/mirage_2000c_french_af/images/mirage_2000c_french_af_19_of_64.jpg)
and [20](https://data3.primeportal.net/hangar/luc_colin3/mirage_2000c_french_af/images/mirage_2000c_french_af_20_of_64.jpg)
the walkway dashes stop at the elevons and the stencils face aft.
The two panels on each wing share an origin and a local Blender
`hingeAxis` vector. Export converts it to glTF coordinates. The viewer
mixes pitch and roll from the simulated actuators as a visual estimate.
The mesh audit clips the triangles at the joint and checks for contact
on either side of the cut throughout travel.

The F-16C, F-15C, F/A-18C, MiG-29A, Su-27S and F-5E have separate all-moving
tailplanes. Place each object's origin in its root rib and apply scale
and rotation before export. On the F-5E the two halves move together
in pitch. Check the root against the [display aircraft](https://www.ydn.com.tw/tw/News/ugC_News_Detail.aspx?ID=634612)
and [Meiringen photographs](https://www.targeta.co.uk/meiringen_2005.htm).
The other jets mix the simulated pitch and roll positions in aircraft
coordinates. The roll contribution is a visual estimate. Compare the
landing silhouettes of the
[F-16C](https://www.f-16.net/g3/f-16-photos/album38/album68/89-2076),
[F-15C](https://abpic.co.uk/pictures/view/1773673),
[F/A-18C](https://blog.livedoor.jp/koyapop01/archives/56927160.html)
and [MiG-29A](https://commons.wikimedia.org/wiki/File%3AMikoyan-Gurevich_MiG-29A_%289-12A%29%2C_Czechoslovakia_-_Air_Force_AN0704750.jpg).
Blender checks each half-degree of travel between the simulated stops in
[`airframes.ts`](../../src/sim/airframes.ts) against the fixed airframe. The [viewer tests](../../test/flight-surfaces.test.ts)
compare moving vertices before and after damage and check replay seeks.

### Trailing edges

The F-16C and Su-27S use one flaperon per wing. The other four flap-equipped
jets have independent inboard flaps and outboard ailerons. Keep each panel
on its own local `hingeAxis` with the origin on that line. The Hornet's two
links per flap pivot below the wing and move with the slotted panel. The
[Blender checks](studio/audit.py) sweep the panels in half-degree steps,
including simultaneous neighbouring deflections and clearance from the tail.

Check the projected area of both sides aft of the hinge against the
[F-5E dimensions](https://ntrs.nasa.gov/api/citations/19980227417/downloads/19980227417.pdf#page=21),
[F-16A planform](https://www.aahs-online.org/resources/e-library/fm/USAF-F16A_B-Flight-Manual.pdf#page=37),
[MiG-29 summary](https://studylibit.com/doc/7573024/dcs-mig-29-flight-manual-en)
and [Su-27 geometry](https://dspace.library.khai.edu/xmlui/bitstream/handle/123456789/7465/Nikolenko.pdf?isAllowed=y&sequence=1#page=22).
The [Eagle plan view](https://drawingdatabase.com/mcdonnell-douglas-f-15-eagle/)
helps locate the break between the two surfaces. The roll mix and hinge offsets
are estimates. The [Su-27SK manual](https://ru.djvu.online/file/aZDrdK2pk5MFY)
gives the differential limits at 18° flap. The [Hornet manual](https://www.vmfa251.org/pdffiles/F18-ABCD-000.pdf#page=127)
gives 30° of aileron droop at HALF and 42° at FULL. The Hornet now records aileron droop separately so AUTO can deflect the
inboard flap alone. Older tracks fall back to the inboard angle.

The Hornet's leading-edge flaps hinge ahead of the front spar and follow
the simulated `leadingEdgeRad`, 0° to 34° down. The audit sweeps that
range with the panel ahead of its hinge.

The F-16C's leading-edge flaps run full span from the strake to the
launcher rail. Their hinge follows the panel line of the
[F-16A planform](https://www.aahs-online.org/resources/e-library/fm/USAF-F16A_B-Flight-Manual.pdf#page=37)
at mid-thickness. They follow the same `leadingEdgeRad`, from the 2° up
ground hold to 25° down. A round nose on the panel turns inside a matching
cove in the wing, so no gap opens through that range.

The MiG-29A's leading-edge flaps run from just outboard of the wing break
to the fixed tip, along the panel line in the
[Eduard plan view](https://www.eduard.com/out/media/1157.pdf#page=9). They
are built like the F-16's, with a round nose in a cove. The audit reads the
travel from `FULCRUM_LEF` in `src/sim/fulcrum.ts`, as it reads the F-16's
from `src/sim/viper.ts`. The exporter skips the shade bake on the part of
each panel behind its hinge. That part sits inside the cove at rest and
would otherwise bake dark.

The Su-27S's leading-edge flaps follow the panel line of the
[Su-27 plan view](https://commons.wikimedia.org/wiki/File:Sukhoi_Su-27_3-view_line_drawing.svg)
from the wing break to just short of the launcher rail. The travel comes
from `FLANKER_LE` in `src/sim/flanker.ts`.

A root segment, `LeadingEdgeRoot_L` and `_R`, runs the flap in to the real
inboard end on the Su-27S, the Gripen and the F-5E. It stays with the
fuselage when a wing comes off and droops by the same `leadingEdgeRad`.
Each root segment has its own hinge 2 cm above the lower skin. Its outer
end is square to that hinge, so the end does not move sideways as it
droops. The fracture test cuts the whole model with linear crossings on
long skin edges. Some retained probes depend on one long edge, so the root
segments keep those edges whole:

- On the Su-27S the root segment ends on the extra leading-edge vertex at
  x = ±3.61. The leading-edge edge from the junction at x = 3.03 to that
  vertex stays whole inside the segment, and a short fixed band remains
  ahead of the outboard flap.
- On the Gripen the root segment ends at the dog-tooth, 2.085 m out for
  `_L` and 2.055 m for `_R`, for the same reason. `_R` stops shorter
  because that wing has no probe there, and the body must stay inside the
  probe hull.
- On the F-5E three long wing edges run along the front spar line from the
  fuselage to the 2.47 m station. The root segment hinges 16 mm ahead of
  them, and a guard cut 6 mm ahead of each edge keeps it whole. The
  segment runs from 1.40 m to the wing break. The leading edge from the
  break to the outboard flap stays fixed.

The Mirage 2000C has an inboard and an outboard slat on each wing, with a
gap between them as in the
[view from above](https://commons.wikimedia.org/wiki/File:Mirage_2000C_in-flight.jpg).
They hinge on the slat line already grooved in the wing, a third of the
way up from the lower skin so the lower edge clears the wing at 30°. Both
slats on a wing are one object with one hinge, like the elevons. The inboard
slat starts outboard of the wing break, and two extra skin vertices keep the
break seam at the retained probes. The travel comes from the Mirage
`leadingEdge` entry in `src/sim/airframes.ts`.

The Gripen's inboard and outboard leading-edge flaps share the rear line of
the [Gripen plan view](https://commons.wikimedia.org/wiki/File:Saab_JAS_39_Gripen_3-view.svg)
and split at the dog-tooth, so both flaps on a wing are one object with one
hinge. The real inboard flap runs further in, to the root segment above.
The ends are
streamwise, like the real flaps. On a swept hinge such an end moves
sideways as the flap droops, so the gap at the inboard end widens toward
the nose and toward the lower skin, and the gap at the tip widens toward
the upper skin. The travel comes from `LEADING_EDGE_FLAP` in
`src/sim/gripen.ts`.

The F-5E's leading-edge flaps hinge on the front spar line of the
[F-5E 3-view](https://commons.wikimedia.org/wiki/File:Northrop_F-5E_Tiger_II_3-view.svg).
That line gives about the flap area in the
[NASA F-5E data](https://ntrs.nasa.gov/api/citations/19980227417/downloads/19980227417.pdf#page=21).
The outboard flap starts at the 2.47 m station, where the long stub edges
end. The root segment above covers the leading edge inboard of the break.
Both ends are
streamwise with a 6 mm gap, and the flap stops short of the launcher rail.
A round nose on the panel turns inside a matching cove, as on the F-16.
The travel comes from `TIGER_LE_MAX_RAD` in `src/sim/tiger.ts`.

The Gripen's two elevons on each wing share one hinge and one object, as on
the Mirage and J-10A. The actuator fairings below the wing split at the
hinge. The fixed half has a slanted aft face so the moving half clears it
at full travel.

### Exhaust nozzles

All nine engines have variable nozzles. The model shows each nozzle at its
maximum opening. A `Nozzle` shape key on the object that carries the
petals closes them to the minimum exit area: every vertex behind the hinge
ring and inside the petal radius moves toward the engine axis in proportion
to its distance behind the ring, so the exit radius falls to 78% of the open
value. The export keeps only the moved positions, as a sparse glTF morph
target without normals. The hinge ring sits where the petals leave the fixed
fairing, at 0.42 m ahead of the exit on the Mirage and up to 0.8 m on the
Flankers, Fulcrum and J-10A. The audit also checks the closed shape.

The viewer sets the shape from the spooled engine power: open to 85% at
idle, at minimum area at military power, and fully open at maximum
afterburner, as on the F100, F404, RD-33 and AL-31F schedules. The exhaust
plume shrinks with the exit. A replay has only the throttle, so the replay
runs the engine's own spool over the preceding frames to get the power.
The 78% and the idle opening are estimates for all nine engines.

### Landing gear doors

Each jet has a pair of nose doors hinged on their outer edges and one main
door per side hinged on its inboard edge, as children of
`GearDoorAssembly_<jet>`. Every door is a 16 mm slab cut from the lower skin,
with a 4 mm gap on its free edges (8 mm on the nose centreline) and two hinge
knuckles. Its `hingeAxis` and `travel` (88° nose, 92° mains) go to the glTF
extras. The hole is closed by a shallow well in the `Gear well` material, as
deep as the structure above allows, up to 0.45 m.

The outlines grow from the stowed wheel position of the procedural gear in
`src/sim/gear-geometry.ts` toward the mount, and stop where the skin steps,
creases more than 25°, meets another part, has less than 7 cm of room above,
or bends away from a straight hinge by more than 16 mm (12 mm for the nose
pair). Each strut pivot stays 10 cm clear of its door, on fixed structure.
The shapes are rough: they cover the gear bay, not each aircraft's real door
split. The audit swings every door through its travel against the skin and
the other doors.

The viewer opens the doors through the first 16% of the gear travel, so they
are open whenever the gear moves or is down and flush when it is up. The
landing gear poses them for the player's jet and for other players.

### Rudders

Every jet has a moving rudder on each fin. Keep the origin on the hinge
line and a local `hingeAxis` that points up the fin. As with the other
panels, `Rudder_L` is on the Blender −X side. Small fittings such as the
MiG's dischargers stay on the panel and must touch its skin. The audit
sweeps ±30° in half-degree steps against the fin, fuselage and every
pitch stop of the tailplane. The panel stays with its own fin through
damage. Hinge lines are estimates from the fin outline.

### Studio guides

The F-16C, F/A-18C, F-15C and MiG-29A guides are original sketches for comparing
proportions. Their source links are also saved on the corresponding
Blender collections. Perspective, configuration and focal length vary.

For the F-16C, check the [profile](https://skywarriors-gallery.com/usaf%2036fs-f16-10.html),
[canopy and pilot](https://www.dvidshub.net/image/8482522/edwards-afb-50th-anniversary-f-16-fighting-falcon-flies-over-desert-southern-california), [plan view](https://www.dvidshub.net/image/8321255/f-16-viper-demonstration-team-attends-2024-heritage-flight-training-course),
[front view](https://www.dvidshub.net/image/9514727/allied-aircraft-train-during-red-flag-nellis-26-1) and [exhaust](https://www.dvidshub.net/image/8392265/balikatan-24-13th-fighter-squadron-maritime-strike).
The [older three-view](https://commons.wikimedia.org/wiki/File:General_Dynamics_F-16_Fighting_Falcon_3-view_line_drawing.svg) has a different fin and wingtip
outline. The chequers, crest and block lettering follow this
[close-up of the Hill fin](https://www.f-16.net/g3/f-16-photos/album38/album64/88-0419_005).

The F/A-18C follows 164251, AC 301, photographed at Leeuwarden in 1995.
Compare the [profile](https://www.flickr.com/photos/109661044%40N07/50548097398)
and [forward quarter](https://www.flickr.com/photos/109661044%40N07/50548826516/)
for the fin code, canopy frame, nose and squadron markings. The
[three-view](https://www.aviastar.org/air/usa/mcdonnel_hornet.php) gives the
general planform. Check the [head-on photo](https://www.fle-photography.com/fotos/2024-1/aviatik-5/militaerflugplatz-emmen),
[underside](https://koyapop01.livedoor.blog/archives/2018-07.html) and
[exhausts and stowed hook](https://www.simmentalzeitung.ch/Simmental/St-Stephan/Uebungen-mit-FA-18-Jets-als-Hoehepunkt-42133.html)
for details that are hard to see in the profile.
The [Axalp underside photographs](https://www.fulldiscaviation.com/stories/axalp-21)
show the hinge fairings and outer wing panels. Both ailerons use the
model's own canted axes. The Hornet faces the opposite direction in
Blender, so both the audit and viewer check the pivots in aircraft
coordinates. Deflection is a visual estimate from the simulated roll
actuator. Each outboard underside has its own UV island, and the two
inboard panels share a third island.

The F-5E wears the black 53 with a yellow outline from these two
[profile](https://commons.wikimedia.org/wiki/File:527th_Tactical_Fighter_Training_Aggressor_Squadron_-_Northrop_F-5E_Tiger_II_-_74-01553.jpg)
and [rear quarter](https://commons.wikimedia.org/wiki/File:Northup_F-5E_74-1553.jpg)
photos of Alconbury 74-1553. The two sides have separate texture islands so
the serial and nose code read forwards on both. The camouflage continues
around the spine and fin. The wing pattern and unphotographed side are
approximations. The [formation photograph](https://commons.wikimedia.org/wiki/File:Three_F-5E_Tiger_II_from_527th_Tactical_Fighter_Training_Aggressor_Squadron.jpg)
shows another scheme with red numbers. Check the intake lips, fin and
tapered metal fairings against the [Swiss side views](https://www.targeta.co.uk/meiringen_2005.htm)
and [underside at Axalp](https://www.flying-wings.com/airshows/axalp-fliegerschiessen-airshow-shooting-swiss-2017/).

The Tiger's ailerons sit between the inboard flap and a fixed tip. Compare
the [three-view](https://commons.wikimedia.org/wiki/File:Northrop_F-5E_Tiger_II_3-view.svg)
and the [underside](https://aerospaceweb.org/aircraft/fighter/f5/f5_10.jpg).
Both moving skins have closed ribs and a local `hingeAxis`. The animation
follows roll independently from the tail and stays with the parent wing
through damage and playback. Hinge locations and travel are estimates.

On the F-5E, F-15C and F-16C check the star and bars on the port upper
and starboard lower wings against the
[Air Force marking history](https://media.defense.gov/2011/Mar/07/2001329906/-1/-1/0/Worman%20Evolution%20Markings.pdf#page=32).
The marking on the lower wing has its own patch of the 2048 sheet.
Keep its UV island aligned with the square texels of `wingPatches` in
`studio/livery.mjs` when changing the wing. The plain belly strip has
too little resolution across the span for small painted details.

For the F-15C, check the [profile](https://www.aviationsmilitaires.net/v2/base/view/Model/445.html),
[plan view](https://drawingdatabase.com/mcdonnell-douglas-f-15-eagle/) and
[brake photos](http://www.clubhyper.com/reference/f15cspeedbrake/F-15_SpeedBrake.htm).
The Lakenheath markings follow [86-0154 in formation](https://commons.wikimedia.org/wiki/File:493rd_Fighter_Squadron_supports_Bomber_Task_Force_(6141683).jpg)
and [a close-up of its fin](https://commons.wikimedia.org/wiki/File:86-0154_LN_F-15C_Eagle_(4542952203).jpg).
The LN codes and serials use separate outer islands. The two caps have
different sections, so the ground contact check uses each cap independently.
Compare the [rear view](https://www.dvidshub.net/image/5209424/raf-lakenheath-f-15-operations)
and [underside of 86-0156](https://commons.wikimedia.org/wiki/File:20210803_F-15C_Eagle_Tail_86-0156_RAF_Lakenheath-1.jpg)
for the clipped wing tips, intakes and metalwork. The upper camouflage is
an approximation based on [other Lakenheath Eagles](https://aviationweek.com/defense/budget-policy-operations/usaf-ends-f-15cd-operations-europe).

### HUD lettering

The three original stroke alphabets are drawn in [lettering.py](../hud/lettering.py).
Run `uv run tools/hud/lettering.py` from the repository root to rebuild the
WOFF2 files. The game uses a darker green than the photographed light to
retain contrast over sunlit terrain without adding shadows. The Gripen
composition also uses this [cockpit view](https://faq-fra.aviatechno.net/militaire/gripen.php)
and [runway photograph](https://forum.warthunder.com/t/saaf-jas-39c-technical-data-and-discussion/51757?page=231)
for visual reference. The game lettering and displays are interpretations.

## Airfield

[apron.svg](apron.svg) is the original texture sheet for the airfield. The
[mesh](../../src/viewer/apron.ts) uses pixel coordinates measured from its
upper left corner. Keep the gutters around the individual panels so filtered
texture samples stay inside the right panel. Rasterize the sheet at 1024 by
1024, then export it as lossless WebP. With resvg and cwebp installed, run

```sh
resvg tools/models/apron.svg /tmp/apron.png
cwebp -z 9 /tmp/apron.png -o src/viewer/apron.webp
```

The [St. John's and Savannah photographs](https://aircrafthangardoors.com/wp-content/uploads/2025/08/Spec-Dor-Catalogue-A4.pdf#page=11)
show sliding leaves, windows, numbered side pockets and tracks.
The [Barkley Regional Airport photos B-20 and B-21](https://www.faa.gov/sites/faa.gov/files/PAH%20ATCT%20Final%20EA%2008April2025signed.pdf#page=76)
show the tapered control cab, deck rails and smaller adjoining building.
The fictional field combines those details at its own scale.

Run `npm run check:viewer` to compare all three baked shadow channels
against the actual shapes viewed from the sun. The mesh tests cover the
folds, roofline and door openings.

## Icons

Regenerate the hangar thumbnails after changing a model or its paint. Run
`node tools/models/previews.mjs` from the repository root with Playwright
Chromium installed. It writes transparent WebP images to `public/previews/`.

The lobby uses vector silhouettes traced from the same models at one scale.

```sh
$BLENDER -b --python tools/models/icons.py -- /tmp/icons f16c=public/F16_Clean.glb fa18c=public/aircraft/fa18c.glb@180 ...
NODE_PATH=<dir with potrace and pngjs> node tools/models/trace-icons.mjs /tmp/icons f16c mig29a fa18c f15c su27s m2000c f5e jas39c j10a
```

## References

The drawings in `references/` are from Wikimedia Commons:

- F-5E: [Northrop F-5E Tiger II 3-view](https://commons.wikimedia.org/wiki/File:Northrop_F-5E_Tiger_II_3-view.svg), Kaboldy, CC BY-SA 3.0
- Gripen: [Saab JAS 39 Gripen 3-view](https://commons.wikimedia.org/wiki/File:Saab_JAS_39_Gripen_3-view.svg), Kaboldy, CC BY-SA 3.0
- Mirage 2000C: [Dassault Mirage 2000C 3-view line drawing](https://commons.wikimedia.org/wiki/File:Dassault_Mirage_2000C_3-view_line_drawing.gif), retraced by Henrickson, CC BY-SA 3.0
- Su-27: [Sukhoi Su-27 3-view line drawing](https://commons.wikimedia.org/wiki/File:Sukhoi_Su-27_3-view_line_drawing.svg), Malyszkz, public domain

They are redistributed here under those licences, converted to greyscale PNG.

## Weapon stores

`stores/` builds one GLB per store in `src/sim/weapons/catalog.ts` into
`public/stores/<id>.glb`, plus `public/stores/manifest.json`. The scripts read
length, diameter and kind from the catalogue. `kit.py` holds the shared lathe,
fin, lug and export helpers on top of `jetkit.py`. `missiles.py`, `bombs.py`,
`pods.py` and `tanks.py` describe each family in stations measured aft from the nose.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
"$BLENDER" -b --python-exit-code 1 -P tools/models/stores/build.py
```

Pass store IDs after `--` to rebuild only those. Add `--previews DIR` to
render side, plan, front and three-quarter views. Then put them beside the
reference pictures with
`uv run --with pillow python tools/models/stores/sheet.py DIR`.

Each file has one node named by the store ID. The nose points along +z, up is +y
and the store's left is +x, in metres. The origin is on the long axis halfway
between the outer suspension lugs or rail hangers. `lugTopY` in the manifest is
the height of the lug tops, which the rack touches: half the catalogue diameter
plus the 2 cm `LUG_HEIGHT_M` in `src/sim/weapons/mounts.ts`. Missiles and bombs carry their
fins in the X layout, with the hangers or lugs on top between the upper fins.
US 500 lb bombs and the US rocket pods use 14 in lug spacing. The Mk 84 and the
fuel tanks use 30 in, and Russian stores use 250 mm. The manifest also lists the
measured bounding box, triangles, file size and the mesh check counts.

[stores/references](stores/references/references.md) lists the photos and
drawings used for each store, with their licences.

## Pylons, racks and launchers

`mounts/` builds every pylon, rack and launcher named in
`src/sim/weapons/hardpoints.ts` into `public/stores/mounts/<id>.glb`. It also
measures where each station meets the skin of each jet and writes
`src/sim/weapons/hardpoint-positions.ts` and `src/sim/weapons/mount-geometry.ts`.
`parts.py` describes the parts, `stations.py` says where each station sits
(span plus distance behind the leading edge, or a fuselage point), and
`build.py` casts rays at the jet models, sinks each pylon top into the skin,
exports the GLBs and writes the two TS files.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/models/mounts/build.py
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/models/mounts/preview.py -- DIR [jet ...] [--close=STATION ...]
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/models/mounts/preview.py -- DIR --parts
```

The preview hangs sample loads on each jet, renders front, side, below and
three-quarter views and prints every store that cuts the jet, another store or
another station's parts. `--parts` renders each part on its own.

Units are metres, nose +z, up +y, left +x. A part's origin is where it hangs
from the part above. Pylons carry a `bottom` empty, launchers `slot-0` and racks
`slot-0` to `slot-n`, each on the lug line of the store below. Shoulder slots
are rolled about z; positive roll turns the store's underside to the right.
TER and MBD3 list the shoulder slots before the bottom ones, so a part load
fills the shoulders first. The BRU-33 (`ver`) holds its two stores side by
side, canted 30°, as on the real rack. `measured.json` keeps the raw station
measurements and part sizes. [mounts/references.md](mounts/references.md)
lists the photos used and their licences.
