import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAR_REACH } from "../sim/carrier-layout";

export const PAINT = 0xb6bfc2, DARK = 0x42494c, STEEL = 0x808687, EDGE = 0xd5d9d7;
// Each rigid piece has a single draw call.
export function painted(part: T.BufferGeometry, colour: number, indexed = false) {
  const geo = part.index && !indexed ? part.toNonIndexed() : part;
  geo.deleteAttribute("uv");
  const count = geo.getAttribute("position").count;
  const colours = new T.Uint8BufferAttribute(new Uint8Array(count * 3), 3, true);
  const c = new T.Color(colour);
  for (let i = 0; i < count; ++i) colours.setXYZ(i, c.r, c.g, c.b);
  return geo.setAttribute("color", colours);
}

export function pin(colour: number, y: number, z: number, radius: number, width: number, sides = 12) {
  return painted(new T.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2).translate(0, y, z), colour);
}

// Outlines are drawn in the side view, in forward/up order about the hinge.
export function plate(colour: number, x: number, width: number, outline: [number, number][]) {
  const shape = new T.Shape(outline.map(([z,y]) => new T.Vector2(z,y)));
  const leaf = new T.ExtrudeGeometry(shape, {
    depth: width, bevelThickness: .002, bevelSize: .002, bevelSegments: 1,
  });
  return painted(leaf.translate(0,0,-width/2).rotateY(-Math.PI/2).translate(x,0,0), colour);
}

// Both tyres turn on the same axle and share one draw. Trace the section
// from the inner lip, across four tread grooves, into the recessed outer hub.
// [radius, distance along the axle, finish], in multiples of tyre radius.
function twinWheels(radius: number) {
  const side = 0x24252a, rubber = 0x303033, groove = 0x0b0c0e;
  const profile: [number, number, number][] = [
    [.14,-.212,STEEL], [.24,-.13,PAINT], [.46,-.128,PAINT], [.54,-.218,EDGE],
    [.555,-.218,side], [.72,-.284,side], [.854,-.265,side], [.958,-.221,side],
    [.992,-.17,rubber], [.996,-.149,rubber], [.98,-.137,groove], [.998,-.125,rubber],
    [1,-.061,rubber], [.983,-.05,groove], [1,-.039,rubber],
    [1,.039,rubber], [.983,.05,groove], [1,.061,rubber],
    [.998,.125,rubber], [.98,.137,groove], [.996,.149,rubber], [.992,.17,rubber],
    [.958,.221,side], [.854,.265,side], [.72,.284,side], [.555,.218,side],
    [.548,.239,EDGE], [.496,.239,EDGE], [.43,.102,PAINT], [.24,.099,PAINT],
    [.212,.214,DARK], [.168,.25,EDGE], [.115,.25,STEEL], [.115,-.212,DARK], [.14,-.212,STEEL],
  ];
  const lathe = new T.LatheGeometry(profile.map(([r, x]) => new T.Vector2(r*radius, x*radius)), 24);
  lathe.rotateZ(-Math.PI/2);
  const count = lathe.getAttribute("position").count;
  const colours = new T.Uint8BufferAttribute(new Uint8Array(count * 3), 3, true);
  const palette = profile.map(([, , colour]) => new T.Color(colour));
  for (let i = 0; i < count; ++i) {
    const c = palette[i % palette.length]!;
    colours.setXYZ(i, c.r, c.g, c.b);
  }
  lathe.setAttribute("color", colours).deleteAttribute("uv");
  const halfTrack = radius * .84;
  const rim = mergeGeometries([
    lathe,
    ...[0, 1, 2, 3, 4, 5].map(i => {
      const a = i * Math.PI/3;
      const bolt = new T.CylinderGeometry(.032*radius, .032*radius, .029, 6).rotateZ(Math.PI/2);
      bolt.translate(.12*radius, .34*radius*Math.sin(a), .34*radius*Math.cos(a));
      return painted(bolt, i === 1 ? 0xb4904d : DARK, true);
    }),
  ]).translate(halfTrack,0,0);
  const tread = mergeGeometries([rim, rim.clone().rotateY(Math.PI)]);
  const wheel = new T.Mesh(tread, new T.MeshStandardMaterial({ vertexColors:true, roughness:.72 }));
  wheel.name = "tyre";
  return { wheel, halfTrack };
}

type Point = [number,number,number];
const UP = new T.Vector3(0,1,0);
function tube(colour: number, r: number, a: Point, b: Point, segments = 12) {
  const axis = new T.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
  const pipe = new T.CylinderGeometry(r,r,axis.length(),segments);
  pipe.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, axis.normalize()));
  return painted(pipe.translate((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2), colour);
}

function upperBarrel() {
  return mergeGeometries([
    tube(PAINT,.083,[0,-.08,0],[0,-.512,0]),
    tube(EDGE,.101,[0,-.391,0],[0,-.453,0]),
    tube(DARK,.087,[0,-.485,0],[0,-.525,0]),
    tube(PAINT,.098,[0,-.517,0],[0,-.55,0]),
    // Swept brace, polished sleeve and the two inset pivot bosses.
    tube(PAINT,.056,[0,-.422,-.147],[0,-.12,-.61]),
    tube(STEEL,.061,[0,-.40,-.18],[0,-.34,-.272]),
    tube(PAINT,.07,[0,-.335,-.263],[0,-.179,-.502]),
    ...[-.069,.069].map(x => plate(PAINT,x,.024,[
      [-.003,-.317],[-.057,-.318],[-.166,-.386],[-.173,-.448],[-.141,-.483],[-.067,-.467],[0,-.416],
    ])),
    pin(STEEL,-.428,-.131,.034,.176), pin(EDGE,-.428,-.131,.022,.19,6),
    // Front light, bezel and the three small coloured lenses.
    tube(PAINT,.069,[.033,-.33,.046],[.033,-.33,.136],16),
    tube(DARK,.055,[.033,-.33,.131],[.033,-.33,.14],16),
    tube(0x858e8c,.049,[.033,-.33,.139],[.033,-.33,.144],16),
    tube(0xb3b8b5,.04,[.033,-.33,.143],[.033,-.33,.147],16),
    tube(STEEL,.014,[.033,-.33,.144],[.033,-.33,.151],10),
    painted(new T.BoxGeometry(.061,.129,.084).translate(-.054,-.409,.094),PAINT),
    ...[0x194435,0x985631,0x742324].map((c,i) =>
      tube(c,.016,[-.054,-.368-i*.041,.132],[-.054,-.368-i*.041,.14],8)),
    tube(DARK,.010,[-.085,-.438,.069],[-.085,-.215,.035],6),
  ]);
}

// The sleeve travels with the piston. This geometry uses a unit-length
// strut, whereas its two rigid end pieces are drawn at their final size.
function piston() {
  return mergeGeometries([
    tube(0xc7d0d4,.048,[0,-.53,0],[0,-.83,0]),
    tube(PAINT,.076,[0,-.31,0],[0,-.606,0]),
    tube(STEEL,.079,[0,-.593,0],[0,-.618,0]),
    tube(EDGE,.085,[0,-.561,0],[0,-.585,0]),
    tube(DARK,.059,[0,-.615,0],[0,-.632,0]),
    // Twin return lines, a small recessed inspection plate and a rear lug.
    ...[-.075,.075].map(x => tube(DARK,.008,[x,-.552,-.017],[x,-.315,-.051],6)),
    painted(new T.BoxGeometry(.051,.026,.008).translate(0,-.514,.075),0x475655),
    plate(PAINT,0,.107,[[-.039,-.469],[-.111,-.478],[-.142,-.548],[-.095,-.57],[-.052,-.566]]),
    pin(STEEL,-.529,-.111,.026,.135),
    pin(EDGE,-.529,-.111,.014,.141,6),
  ]);
}

function lowerFork(track: number, height: number, forward: number) {
  return mergeGeometries([
    // Non-spinning through axle and its flanged shoulders, between both rims.
    pin(DARK,0,0,.033,2*track+.155),
    pin(PAINT,0,0,.057,2*track-.092),
    ...[-1,1].map(sign => pin(STEEL,0,0,.064,.021).translate(sign*(track-.068),0,0)),
    tube(PAINT,.066,[0,.003,0],[0,.183,0]),
    tube(STEEL,.052,[0,.171,0],[0,.291,0]),
    tube(PAINT,.084,[0,.262,0],[0,.339,0]),
    // Paired cheeks and diagonal webs carry the forward knuckle.
    ...[-.057,.057].flatMap(x => [
      plate(PAINT,x,.026,[
        [-.056,.176],[-.053,-.026],[-.017,-.056],[.032,-.05],[.064,-.014],
        [.063,.109],[.111,.177],[forward,.244],[.118,.285],[-.018,.27],
      ]),
      plate(PAINT,x,.047,[
        [-.101,.253],[-.113,.309],[-.063,.352],[.009,.337],[forward,.35],
        [forward+.028,height+.018],[forward+.022,height-.031],[.066,.221],[.014,.249],
      ]),
    ]),
    pin(EDGE,0,0,.031,.154,6).translate(0,0,.039),
    pin(STEEL,.30,-.071,.031,.176), pin(EDGE,.30,-.071,.018,.195,6),
    pin(DARK,height,forward,.034,.171), pin(EDGE,height,forward,.021,.183,6),
  ]);
}

function launchBar(length: number, toe: number, down: number) {
  return mergeGeometries([
    plate(PAINT,0,.067,[
      [-.035,.016],[.012,.042],[.136,.032],[length-.045,.022],[length,.020],
      [length,-.019],[length-.069,-.021],[.087,-.03],[.009,-.044],[-.031,-.023],
    ]),
    ...[-.035,.035].map(x => plate(STEEL,x,.003,[
      [.089,-.012],[.119,.015],[length-.094,.009],[length-.076,-.009],
    ])),
    // Index both rings so a vertex lands exactly on the shuttle, avoiding
    // the offset a low-sided cylinder would leave between adjacent facets.
    pin(PAINT,0,0,toe,.149).rotateX(-down).translate(0,0,length),
    pin(DARK,0,0,.015,.152).rotateX(-down).translate(0,0,length),
  ]);
}

export function hornetNose(radius: number) {
  const { wheel, halfTrack } = twinWheels(radius);
  const height = .31, forward = .164, toe = .024;
  const reach = BAR_REACH - forward, drop = height + radius - toe;
  const down = Math.atan2(drop, reach);
  const length = Math.hypot(reach, drop);
  const enamel = new T.MeshStandardMaterial({vertexColors:true, roughness:.48, metalness:.25});
  const leg = new T.Mesh(piston(),enamel);
  const upper = new T.Mesh(upperBarrel(),enamel);
  const fork = new T.Mesh(lowerFork(halfTrack,height,forward),enamel);
  const bar = new T.Mesh(launchBar(length,toe,down),enamel);
  leg.name = "NosePiston";
  upper.name = "NoseBarrel";
  fork.name = "LaunchFork";
  bar.name = "LaunchBar";
  bar.position.set(0,height,forward);
  fork.position.y = -1;
  fork.add(bar);
  leg.add(upper,fork);

  function pose(extension: number, steering: number, barFraction: number) {
    // Only the piston telescopes. Its children keep their rigid proportions.
    upper.scale.y = fork.scale.y = 1 / leg.scale.y;
    fork.rotation.y = steering;
    wheel.quaternion.premultiply(leg.quaternion);
    // Stow parallel to the strut in the bay. With the leg down, lower
    // the raised toe as the strut shortens to clear the underside.
    const raised = -Math.atan2(leg.scale.y - leg.position.y - height - .72, length);
    const stowed = T.MathUtils.lerp(-Math.PI/2, raised, extension);
    bar.rotation.x = T.MathUtils.lerp(stowed,down,barFraction);
  }
  return { wheel, leg, pose };
}
