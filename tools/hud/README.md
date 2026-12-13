# Flight display artwork

The SVGs and monoline fonts are original artwork for the game. These links record visual checks, not a specification for a particular aircraft or software revision. Photos with the display unlit establish the cockpit context only. Simulator captures are secondary references for spacing and shape.

The cockpit and chase readouts use the same ideal calibrated airspeed.
The [SFTE handbook, sections 4.2–4.4](https://society-of-flight-test-engineers.github.io/quarto-handbook/04-pitot-statics.html)
gives the pressure relations. Above Mach one a [normal shock](https://www.grc.nasa.gov/www/BGH/normal.html)
reduces pitot pressure. The readout then finds the speed that would produce
the same pressure difference at standard sea level. It assumes perfect
instruments with zero position error. Flight controls still use dynamic
pressure for their airspeed schedules.

| Aircraft | Visual references | Game interpretation |
| --- | --- | --- |
| F-16C | [Falcon BMS captures](https://forums.mudspike.com/t/falcon-bms-4-screenshots-2022/14488) | Boxed figures beside tall scales, low compass and round marker. |
| F-15C | [Flaming Cliffs visibility mod screenshot](https://www.digitalcombatsimulator.com/en/files/3342860/) | Open rails with side pointers and an upper compass baseline. The mod changes contrast. |
| F/A-18C | [Hornet simulator captures](https://forums.mudspike.com/t/need-landing-tips-for-hornet/6218) | Short upper row with three-digit labels and boxed figures. |
| MiG-29A | [DCS cockpit captures](https://forums.mudspike.com/t/dcs-mig-29a/17562?page=5) and [airshow photos](https://natemat.pl/150291%2Ckapitan-artur-rojek-oto-pilot-ktorego-akrobacje-robia-furore-i-budza-podziw-na-calym-swiecie) | High metric figures, underlined speed and compact heading strip. |
| Su-27S | Project owner's supplied screenshot and [cockpit video still in TWZ](https://www.twz.com/our-first-detailed-look-at-russian-su-27-flanker-jets-in-the-ukraine-war) | Stacked numbers with a compact compass, segmented centre mark and moving horizon. The left gauge shows game climb rate. |
| Mirage 2000C | [cockpit photo](https://faq-fra.aviatechno.net/avion/IA6.php) and [DCS captures](https://forum.dcs.world/topic/238272-angle-of-attack-importance-during-and-after-landing/) | High unboxed row and smaller trailing altitude digits. |
| F-5E | [forward cockpit photos](https://www.primeportal.net/hangar/bill_spidle_f-5e/f-5e_74-1558_fwd_cockpit/) and [cockpit photo repost](https://in.pinterest.com/pin/cockpit-of-northrop-f5e-tiger-ii--590112357459670680/) | Analogue panel. Minimal digital speed, altitude and heading retained as game aids. |
| JAS 39C | [Saab C-series gallery](https://www.saab.com/products/gripen-c-series) and [community cockpit images](https://forum.warthunder.com/t/saaf-jas-39c-technical-data-and-discussion/51757?page=231) | Short compass between uprights and small side posts. |
| J-10A | [Cockpit and display walkaround](https://thelexicans.wordpress.com/2013/12/25/chengdu-j-10-photo-walkaround/) | The upper compass, metric readouts and five-degree pitch ladder are a game interpretation. The cockpit photographs do not establish an exact display layout. |

Run `uv run tools/hud/lettering.py` to rebuild the fonts. The game uses the same shadowless contrast treatment on all displays. Mobile layout, English labels, cues and chase-view placement are adaptations.

## Control and display references

The combined desktop layout draws on [X-Plane's mouse and keyboard controls](https://www.x-plane.com/manuals/desktop/) and [Flight Simulator's control settings](https://flightsimulator.zendesk.com/hc/en-us/articles/16459737949980-Controller-Settings-FAQ). The game keeps the stick position while the player holds the look button.

[Squadrons' gameplay settings](https://www.ea.com/able/resources/star-wars/star-wars-squadrons/pc/gameplay-settings) provided a reference for optional HUD assists. [Xbox accessibility guideline 103](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103) informed the use of shape and text to distinguish states. All aircraft share the same green. Aircraft-specific letterforms, scales and symbols remain independent of that choice.

The mission cues reflect game rules. Hollow and filled markers show whether the game will accept an action. The display has no real-world ballistics or laser guidance model.

