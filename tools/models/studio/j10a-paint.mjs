// Original artwork for the J-10A paint islands in aircraft.blend.
// The alignment guides use 1,089 drawing units for 16.43 m.
// This function is passed to Playwright by livery.mjs.
export function paintJ10(bayi) {
  const source = document.createElement("canvas");
  source.width = source.height = 4096;
  const c = source.getContext("2d", { alpha: false });
  c.scale(2, 2);
  const k = 2048 / 1152;
  const blue = "#1c3662", dark = "#17284d", white = "#e9ebeb", scarlet = "#be1631";
  const navy = "#152849", sun = "#ecba47", vermilion = "#bb2023";
  const seam = bayi ? "#070f1d42" : "#1b283327";
  const highlight = bayi ? "#ecf5ff18" : "#f6ffff30";

  function gradient(x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [x, colour] of stops) g.addColorStop(x, colour);
    return g;
  }
  function path(shape, colour, stroke, width = .6) {
    const p = new Path2D(shape);
    if (colour) { c.fillStyle = colour; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
  }
  function rect(x, y, w, h, colour) {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  }
  function oval(x, y, rx, ry, colour, stroke, width = .5) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (colour) { c.fillStyle = colour; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function line(shape, width = .44, colour = seam) {
    path(shape, null, colour, width);
  }
  function panel(shape, width = .5, colour = seam) {
    c.save();
    c.translate(.28, .43);
    line(shape, width, highlight);
    c.restore();
    line(shape, width, colour);
  }
  function access(x, y, w, h, r = 1.7) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    c.fillStyle = "#ffffff06";
    c.fill(p);
    c.strokeStyle = seam;
    c.lineWidth = .54;
    c.stroke(p);
    for (const a of [x + 1.56, x + w - 1.56]) {
      for (const b of [y + 1.57, y + h - 1.57]) oval(a, b, .37, .37, "#161e2a60");
    }
  }
  function rivets(shape) {
    c.save();
    c.setLineDash([.12, 2.44]);
    c.lineCap = "round";
    line(shape, .59, "#0a182843");
    c.restore();
  }
  function vents(x, y, count, length, pitch = 1.97) {
    for (let i = 0; i < count; i++) {
      const p = x + i * pitch;
      line("M" + p + " " + y + "l-.36 " + length, 1.07, "#15212f9c");
      line("M" + (p + .59) + " " + y + "l-.36 " + length, .49, "#bfcbd868");
    }
  }
  function star(x, y, r, colour, rotation = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.scale(r, r);
    path("M0 -1L.225 -.309H.951L.364 .118L.588 .809L0 .382L-.588 .809L-.364 .118L-.951 -.309H-.225Z", colour);
    c.restore();
  }
  function insignia(x, y, width, turn = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(width / 80, width / 80);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      path("M40 -5.05H17L9.1 .02L10.8 5.05H40Z", sun);
      path("M38.64 -3.82H17.41L10.74 .54L11.69 3.84H38.64Z", vermilion);
      c.restore();
    }
    star(0, .56, 17, sun);
    star(0, .56, 13.17, vermilion);
    line("M-1.15 -2.65L-1.52 -.8L-2.65 .28M.22 -3.31H1.31L1.87 -1.35L3.2 .02M-2.67 2.02H2.81", 1.05, sun);
    c.restore();
  }
  function flag() {
    rect(-14.85, -9.9, 29.7, 19.8, scarlet);
    star(-9.9, -4.95, 3.12, "#ffcf3d");
    for (const [x, y] of [[-4.95,-7.92], [-2.97,-5.94], [-2.97,-2.97], [-4.95,-.99]]) {
      star(x, y, 1.02, "#ffcf3d", Math.atan2(y + 4.95, x + 9.9) - Math.PI / 2);
    }
  }
  // Outline lettering is independent of the machine's font set.
  const number = {
    "0": "M2.2 0H8L10 2V14L8 16H2L0 14V2ZM2.7 2.4V13.6H7.3V2.4Z",
    "5": "M0 0H10V2.37H2.62V6.21H8L10 8.24V14L8 16H2L0 14V11.77H2.6V13.68H7.38V8.52H0Z",
    "6": "M2 0H8L10 2V4.45H7.37V2.36H2.6V6.19H8L10 8.22V14L8 16H2L0 14V2ZM2.6 8.54V13.65H7.37V8.54Z",
    "7": "M0 0H10V16H7.11V2.12H2.07V4.27H0Z",
  };
  function code(digits, x, y, w, h, colour, reverse) {
    const pitch = 12.41;
    c.save();
    c.translate(x, y);
    c.scale((reverse ? -w : w) / (digits.length * pitch - 2.41), h / 16);
    c.translate(-(digits.length * pitch - 2.41) / 2, -8);
    c.fillStyle = colour;
    for (const char of digits) {
      c.fill(new Path2D(number[char]), "evenodd");
      c.translate(pitch, 0);
    }
    c.restore();
  }
  function airForce(x, y, reverse) {
    c.save();
    c.translate(x, y);
    c.scale(reverse ? -1.07 : 1.07, 1.06);
    c.translate(-43.65, -10);
    // 中国空军
    for (const glyph of [
      "M2 13V5H18V13ZM10 .1V20",
      "M2 1.6H18V18.6H2ZM5 5H15M5.7 9.3H14.2M4.55 14.8H15.5M10 5V15M12.9 11.3L14.8 13.1",
      "M9 .2L10.6 2.8M2.14 7.9V3.46H17.94V7.6M7.4 5.25L3 9.13M12 5.41L16.45 9.37M3.49 11.13H16.7M10 11.45V18.47M1.2 18.46H18.85",
      "M2 6V1.89H18V6M4 6.66H16M9 3.11L4.1 11.97H17M11.35 8.37V20M1.09 15.78H18.86",
    ]) {
      line(glyph, 2.3, "#ae1830");
      c.translate(22.44, 0);
    }
    c.restore();
  }
  function teamCrest(x, y) {
    c.save();
    c.translate(x, y);
    oval(0, 0, 16.1, 16.1, "#ae1928", "#ecd1a1", .7);
    oval(0, 0, 14.67, 14.67, "#112741", "#d8a848", .68);
    path("M-12 2L-3 5L0 3L3 5L12 2L5 8H-5Z", sun);
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      path("M3 -2L4 -8L5 -3L9 -1L5 -1L4 3L3 -1H.9Z", sun);
      path("M8 -.8L9 -5L10 -1L12 1H10L9 2L7 1H6Z", "#e3bd64");
      c.restore();
    }
    path("M0 -13L1 -8L4 -4L1 -5L0 -.5L-1 -5L-4 -4L-1 -8Z", "#f5dd9b");
    for (let i = -4; i <= 4; i++) star(i * 2.7, 12 - i * i * .325, .91, sun);
    c.restore();
  }


  function side(reverse) {
    c.save();
    c.translate(reverse ? 2048 : 0, reverse ? 1680 : 1320);
    c.scale(reverse ? -k : k, 1);
    const skin = gradient(0, 0, 0, 335, bayi ? [
      [0, dark], [.54, blue], [.72, "#19325a"], [1, "#172d50"],
    ] : [
      [0, "#8e9fac"], [.48, "#94a6b4"], [.63, "#9badbc"], [.81, "#b3bfc8"], [1, "#bfc9cd"],
    ]);
    rect(0, 0, 1152, 355, skin);
    if (bayi) {
      path("M72 205L168 208L176 274L63 278Z", navy);
      path("M185 238.5L506 224.4L766 201.6L1099 100L1151 95V169L1109 208L1017 216L847 208Z", "#9aa7bc");
      path("M193 238.22L519 224L765 201.61L1124 139V205H1026L871 221Z", white);
      path("M183 238.33L510 221.54L768 201.21L1118 162V215L1029 234L808 238L494 234Z", scarlet);
      path("M182 238.31L348 234.45L516 230.43L785 225.88L1019 223.32L1033 277.78L764 268.39L462 254.2Z", white);
      path("M810 202.7L1022 184L1137 169V192H1096Z", "#e11e3530");
      path("M1106 154H1130V196H1113L1106 192Z", "#d5d8d5");
      path("M1061 8H1070L1071 19L1065 21H1055Z", white);
    } else {
      // A cooler upper surface and the sprayed, slightly lighter lower band.
      const lower = gradient(0, 230, 0, 286, [[0, "#c7cfd200"], [1, "#d5dbdc24"]]);
      path("M173 225H1022V317H272L262 270H163Z", lower);
      path("M406 172L736 197H792L842 168H1022L1029 205Q840 208 762 204L420 185Z", "#34465d0e");
      path("M1071 13H1141V36H1104L1095 30H1045Z", "#7e92a45d");
      path("M1028 38L1043 30L1055 39L989 84L984 79Z", "#ffffff0b");
      path("M0 164H162L168 212.2L176 269.06V339H0Z", "#252933");
      path("M66 249Q114 226 168 212.4L169 214Q117 227 66 249Z", "#afbfc32a");
      path("M76 251L172 241.55L175.7 268H65Z", "#1b21280f");
      line("M91 241Q126 225 167 217M98 259Q134 267 174 264.5", .48, "#abb1b96b");
    }

    // Vertical tail, rudder, chute door and dielectric panels.
    panel("M840 168L1058 18M852 169L1037 38L1106 37M891 168L1082 37M1006 166L1102 34");
    line("M1009 167L1105 36", .68, "#141d2a5a");
    rivets("M861 165L1041 38M1003 167L1100 35M1024 162L1094 57");
    panel("M850 168L1106 167M870 175L1105 175M894 168V203M981 167L980 201M1043 168V200M1104 171V200");
    line("M1060 13H1138V35H1106", .52);
    for (const x of [1075, 1089, 1103, 1117]) access(x, 21, 10, 11, 1.9);
    path("M1135 17H1143V35H1136Z", "#243344");
    panel("M1045 182L1051 185H1106M840 169V201M965 198H1098V186");
    access(829, 182, 7, 13, 1);
    access(858, 181, 23, 10);
    oval(1040, 176.11, 2.19, 2.19, "#132132ae", "#a8b0b267");
    oval(1100.4, 190.4, 1.78, 1.12, "#202632");
    line("M1108 166L1107 185", .81, "#16243072");
    if (!bayi) {
      code("50655", 980.61, 124.37, 74.16, 16.87, "#d48d2e", reverse);
      path("M1057.2 11H1068V18H1057Z", "#bfc3bd");
    }
    // Flank seams follow the longitudinal stringers and pressure bulkheads.
    panel("M170 211L176 269M217 205L223 268M253 206L255 266M320 205L299 263");
    panel("M167 213L255 205M177 250L299 244L427 239M180 265Q253 264 334 257");
    panel("M262 207L414 200L451 198L486 194L532 193M419 179L422 201L406 228M453 180V258M484 181V255");
    panel("M531 185V257M568 191V257M621 197V255M706 202V260M736 202V260M842 208V263");
    panel("M512 265Q572 226 697 238L844 255M775 205L887 204L982 201M887 206V218L894 225H928");
    panel("M475 253L523 254M449 291L521 284M676 291L879 295M938 201V221L948 226H1019");
    rivets("M454.8 186V241M486 189V255M566.3 192V256M619 201V249M708 207V245M843.7 212V252");
    rivets("M516 261Q582 223 698 236L843 253M176 247L281 243");
    for (const a of [
      [181,233,8,6], [381,208,14,8], [411,235,12,7], [463,229,11,9], [499,226,15,8],
      [588,219,18,12], [646,232,22,7], [696,238,11,13], [711,208,22,9], [740,241,12,8],
      [801,211,29,9], [814,246,14,10], [845,237,11,12], [966,212,20,8], [984,218,11,13],
    ]) access(...a);
    for (const [x,y] of [[737,251],[771,246],[817,259],[846,265],[971,268]]) {
      oval(x, y, 1.13, 1.13, null, seam, .63);
    }
    path("M847 263Q850 257 856 261Q861 266 857 269Q851 268 847 266Z", "#1b2632");
    path("M743 237Q747 235 755 237L764 240L744 243Z", "#1d2a3540");
    line("M744 238L760 240", .82, highlight);
    panel("M786 261L897 274L981 276M924 284L1035 281V313L951 331Z");
    line("M952 329L1034 311M938 288L1026 285", .52);
    for (const a of [[943,290,15,8],[993,287,11,8],[1006,305,19,6]]) access(...a);
    if (bayi) {
      airForce(843.8, 248, reverse);
      code("07", 392.1, 286.1, 35.66, 29.8, "#bd263c", reverse);
      teamCrest(458, 286);
      path("M412 284H428V282L435 286L428 290V288H412Z", null, "#e6ead68c", .66);
    }
    c.save();
    c.translate(946.95, 250.27);
    c.scale(reverse ? -1 : 1, 1);
    insignia(0, 0, bayi ? 68.85 : 78.75);
    c.restore();
    oval(935.23, 271.1, 4.6, 1.8, "#ac2024", "#5c4543", .4);
    oval(934.35, 270.53, 1.44, .55, "#ffbfc0");
    panel("M980 226V239M980 264V276M1006 204V279M1020 205V280");
    rivets("M1004 206V275M1017 207V274M894 227H931");
    // Windscreen, moving hood, split lines and cockpit rescue details.
    path("M391 177L395 173L412 178L411 182L398 181L388 191L380 201L373 202L384 188Z", bayi ? "#172d58" : "#a0aeb7");
    line("M394 173L390 181L385 188.72L373 202.28M203 205L257 204L267 207L408 200", .67, "#1017207b");
    line("M267 206L365 203L378 202", .49, highlight);
    line("M390 188L399 189L399 193L390 193", .71, "#17203368");
    path("M273 210H286L279 222Z", null, bayi ? "#c4cbd584" : "#25303e8c", .61);
    path("M276 212H283L279.3 218Z", bayi ? "#c8d1d4b3" : "#545c63bd");
    if (bayi) {
      c.save();
      c.translate(319.5, 216.57);
      c.scale(reverse ? -1 : 1, 1);
      flag();
      c.restore();
    } else {
      line("M304 210H322M306 212H324M309 214H318", .71, "#4b52588a");
      path("M354 221H368V219L373 222.21L368 225V223.4H354Z", "#f1cf587d", "#2731327a", .45);
    }
    panel("M316 236L321 235H332L336 238L333 242H318L314 239Z");
    // Compression ramp and splitter grilles.
    panel("M281 274L333 270L390 266L422 259M332 272L349 282H425M340 309V284M390 263V308M452 268V310");
    vents(307, 273.96, 6, 5.61, 1.86);
    vents(320, 273.27, 5, 8.49);
    vents(331.5, 272.69, 3, 10.03);
    if (!bayi) {
      for (const a of [[354,286,14,7],[403,279,8,9],[415,286,7,7],[425,277,10,8],[455,287,12,7]]) access(...a);
      line("M446 275L513 271M460 292L514 288M384 301L429 294", .53);
    }
    rivets("M342 289V307M391.8 282V306M455 270V305M554 182L568 182");
    c.restore();
  }


  function plan(upper) {
    c.save();
    c.translate(0, upper ? 330 : 990);
    c.scale(k, 1);
    const base = bayi ? (upper ? blue : "#19315a") : (upper ? "#abb8c2" : "#bfc9ce");
    rect(0, -330, 1152, 660, base);
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(1, sign);
      if (bayi && upper) {
        // Display scheme. The thin upper white stripe continues aft on the spine.
        path("M65 0H208V30H65Z", navy);
        path("M65 0H209V4.5Q120 4.1 67 0Z", white);
        path("M410 0H757L688 4.8L431 5L410 0Z", white);
        path("M342 35L435 41L508 48L508 55L369 57Z", white);
        path("M467 125L531 141L528 148L478 135Z", white);
        path("M558 31L791 80L865 98L830 136L935 134L934 53L812 53L704 58Z", white);
        path("M801 265Q861 297 925 299L925 310Q848 308 801 276Z", white);
      } else if (bayi) {
        // The blue lightning bolt reverses on the light underside of the delta.
        path("M512 52L934 49V327H650Z", "#d7dce0");
        path("M512 38H938V174L845 147L865 181L737 137L535 83Z", "#1c345b");
        path("M339 42L452 50L504 61L531 161H455L341 65Z", "#e2e5e8");
        path("M343 43L507 61L504 79L395 68L344 62Z", blue);
      } else {
        const leading = gradient(690, 50, 856, 298, [
          [0, "#7e96af0f"], [.54, "#9cabb817"], [.93, "#d2d6d918"], [1, "#626c750b"],
        ]);
        path("M515 41L874 327L918 320L923 71Z", leading);
        path("M520 39L844 295L852 290L686 144L640 144Z", "#ffffff08");
        path("M876 70L924 70L923 176L876 176Z", "#74818d0d");
        path("M356 47L499 147L525 147L491 47Z", "#788d9d0b");
        if (upper) {
          rect(153, 0, 60, 19, "#9badbc");
          rect(401, 0, 365, 15, "#96a8b6");
          path("M66 0H168L168.9 20H66Z", "#252933");
        }
      }
      // Foreplane fit, leading edge and slim tip caps.
      panel("M357 46L495 144H522M351 48L491 146M454 49L504 121");
      rivets("M362 46L498 143");
      access(432, 68, 8, 9);
      access(460, 90, 7, 7);
      line("M421 45H453M419 48H445", .68, "#17263d75");
      // Slat, inspection covers and elevon hinges, kept light at oblique angles.
      panel("M513 44L842 299L851 291L764 211L686 144H640M644 144H874M763 211H875");
      panel("M622 85L686 144M705 96V144M773 96L804 144M805 211L775 144M840 83V212");
      panel("M514 46L582 67L622 84Q685 106 797 94L875 83M581 51L628 57Q748 54 845 74");
      panel("M875 70V323M880 70V321M876 176H922M891 73L902 266L905 309");
      line("M875 70V322M876 176H922", .66, "#0f213242");
      rivets("M538 60L845 302M689 142L847 288M873 72V315M841.8 82V212");
      rivets("M646 146H868M771 209H867M903 195L907 300");
      for (const [x, y, w, h] of [
        [587,69,18,5], [697,118,12,8], [718,134,12,6], [820,132,11,8],
        [821,147,11,7], [787,184,12,5], [855,165,14,6], [849,247,19,7],
      ]) access(x, y, w, h, 1.5);
      for (const u of [98, 144, 201, 228, 266, 290]) {
        rect(873.8, u, 5.63, 3.54, "#232f3e4d");
        rect(874.5, u + .67, 4.83, 2.14, "#f3f4f34c");
      }
      for (const [x, y, r] of [[654,113,2.12],[742,133,2.28],[793,154,2.55],[862,232,1.76],[878,80,1.29]]) {
        oval(x, y, r, r, "#46596b0f", seam);
      }
      if (upper || !bayi) {
        c.save();
        c.translate(bayi ? 843 : 816, 221);
        c.scale(1, sign);
        insignia(0, 0, bayi ? 64 : 74, -Math.PI / 2);
        c.restore();
      }
      const port = upper === (sign > 0);
      oval(863.72, 269.41, 4.54, 2.55, "#48546373", highlight);
      oval(863.44, 269.41, 3.21, 1.86, port ? "#b32332" : "#246346");
      oval(862.88, 268.95, 1.09, .52, port ? "#ffa499" : "#b3efcc");
      path("M843 294L849 300L856 295L850 289Z", "#202b3c8e", highlight);
      if (!upper) {
        // Recessed outlines of the gear doors, not a second set of moving gear.
        panel("M316 2H447L454 10V19H346L340 13L316 11ZM467 0V23L573 23L613 15H736V1");
        panel("M630 19L647 34L639 64H667L667 97L728 96L734 67L708 57L708 24Z");
        rivets("M634 22L650 34L642 62H669V94H727M344 17H442");
        access(487, 8, 27, 8);
        access(569, 9, 17, 6);
        access(776, 12, 20, 8);
        vents(590, 72, 5, 7.6);
        line("M664 68H705L718 96M712 56L731 24", .71);
      }
      c.restore();
    }
    c.restore();
  }
  plan(true);
  plan(false);
  side(false);
  side(true);
  [bayi ? blue : "#9babb7", navy, "#b65c34", "#ac2633", "#8896a3"].forEach(
    (colour, i) => rect(16 + 32 * i, 1360, 32, 32, colour),
  );
  // Windscreen bow. Gaskets on both sides of a painted metal strip.
  rect(204, 1354, 122, 38, "#181f28");
  rect(233, 1354, 63, 38, bayi ? blue : "#98a8b4");

  // Thermal bands and 16 separate leaf seams use the space ahead of the
  // belly UVs. The steel shares the image but keeps its own PBR material.
  c.save();
  c.translate(34, 688);
  c.scale(5.21, 1);
  c.translate(-1019, 0);
  const heat = gradient(1019, 0, 1101, 0, [
    [0, "#a9a697"], [.06, "#b1a78f"], [.2, "#a29881"], [.247, "#786951"],
    [.254, "#5b554b"], [.267, "#4c6980"], [.37, "#687c88"], [.48, "#586b7e"],
    [.55, "#525862"], [.566, "#72695c"], [.66, "#8b8474"], [.84, "#81796b"],
    [.95, "#776955"], [1, "#5a5144"],
  ]);
  rect(1015, -14, 92, 604, heat);
  for (let i = -1; i <= 16; i++) {
    const y = 36 * i;
    const patina = ["#1c314627", "#cdb5800d", "#16263937", "#be975321", "#2d374a29"];
    rect(1040, y, 24, 36, patina[(i + 6) % 5]);
    rect(1064, y, 40, 36, patina[(i + 8) % 5]);
    rect(1064, y - 1.7, 41, 3.4, "#1a1a20bc");
    rect(1039, y - .44, 26, .88, "#201e21b9");
    for (const sign of [-1, 1]) {
      rect(1064, y + sign * 4, 39, .67, "#f1dcab8c");
      rect(1063, y + sign * 5.11, 37, .92, "#2d2c2f89");
      rect(1063, y + sign * 13.6, 34, .3, "#302728a9");
      oval(1098.79, y + sign * 7.76, 1.12, 1.76, "#252731a0", "#baa78066", .39);
    }
    rect(1039, y + 17.7, 26, .67, "#14171f7f");
    rect(1022, y + 17.8, 17, .5, "#59473682");
    for (const x of [1025.61,1034.88,1046.58,1053.03,1060.87]) {
      for (const v of [y+1.92,y+19.92]) {
        oval(x, v, .56, 1.06, "#1a1b21b0");
        oval(x-.18, v-.29, .35, .79, "#e0c583ac");
      }
    }
  }
  c.restore();

  // Heat-darkened inner liners alternate narrow seams with broad ceramic tiles.
  const ceramic = gradient(1820, 0, 2012, 0, [
    [0, "#252328"], [.34, "#3e3936"], [.63, "#665d54"], [1, "#978879"],
  ]);
  rect(1814, 672, 220, 607, ceramic);
  for (let i = 0; i <= 16; i++) {
    const y = 688 + i * 36;
    rect(1814, y - 2.14, 220, 4.28, "#18181b99");
    rect(1814, y + 2.25, 220, .98, "#ffffff2c");
    rect(1814, y + 17.45, 220, 1.1, "#150f0d56");
    for (let x = 1836; x < 2012; x += 15.3) {
      rect(x, y + 2.62, 2.8, 30.76, "#17110f48");
      rect(x + 3, y + 3.04, 1.39, 29.92, "#d8c4a529");
    }
  }

  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = 2048;
  const out = atlas.getContext("2d", { alpha: false });
  out.imageSmoothingQuality = "high";
  out.drawImage(source, 0, 0, 2048, 2048);
  // Broad shifts between paint batches, fine dry pigment and lengthwise fading.
  let seed = 0x102d71;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  }
  function layer(w, h) {
    const field = Float32Array.from({ length: w * h }, noise);
    return (x, y) => {
      const u = x * (w - 1) / 2048, v = y * (h - 1) / 2048;
      const i = Math.floor(u), j = Math.floor(v), index = i + j * w;
      const a = u - i, b = v - j;
      const top = field[index] * (1 - a) + field[index + 1] * a;
      const low = field[index + w] * (1 - a) + field[index + w + 1] * a;
      return top * (1 - b) + low * b;
    };
  }
  const mottling = layer(53, 105), grain = layer(71, 769);
  const pixels = out.getImageData(0, 0, 2048, 2048);
  for (let y = 0; y < 2048; y++) {
    for (let x = 0; x < 2048; x++) {
      const i = (y * 2048 + x) * 4;
      const value = (mottling(x, y) * 7.2 + grain(x, y) * 3.1 + noise() * 4.1) * (bayi ? .68 : 1);
      for (let j = 0; j < 3; j++) pixels.data[i + j] += value;
    }
  }
  out.putImageData(pixels, 0, 0);
  return atlas.toDataURL(bayi ? "image/webp" : "image/jpeg", .952);
}
