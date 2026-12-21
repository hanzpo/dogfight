// GPU regression checks. Use the real viewer, deterministic camera poses and
// a local Vite server. No UI, remote calls, stored accounts or active matches.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";

async function coastline(page) {
  const result = await page.evaluate(async () => {
    const { DogfightViewer } = await import("/src/viewer/index.ts");
    const { SEA_LEVEL_M, sampledElevation } = await import("/src/sim/terrain.ts");
    const { fieldElevation } = await import("/src/sim/airfield.ts");
    const viewer = new DogfightViewer(document.body, true);
    const { camera, scene, renderer, ground } = viewer;
    // Mark land red and water green without changing any tests, interpolation,
    // depth calculations or geometry. Remove buildings that could occlude them.
    for (const obj of scene.children) obj.visible = [ground.terrain, ground.water].includes(obj.material);
    for (const [material, colour] of [[ground.water, "0.,1.,0."], [ground.terrain, "1.,0.,0."]]) {
      material.fragmentShader = material.fragmentShader.replace(/}\s*$/, "gl_FragColor = vec4(" + colour + ",1.);\n}");
    }
    const gl = renderer.getContext();
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const rgba = new Uint8Array(width * height * 4);
    const ray = camera.position.clone();
    const poses = [
      [[-4100, 428, -5250], [-4100, 9, 2200]],
      [[-4100, 423, -5148], [-4100, 22, 2590]],
      [[-6550, 155, -2940], [-7400, -140, -1980]],
      [[-6400, 1890, -3240], [-7100, 10, -2000]],
      [[-5972, 460, 890], [-7120, 0, -1300]],
    ];
    const stats = { land: 0, water: 0, missing: 0, worstMetres: 0 };
    for (const [from, to] of poses) {
      camera.position.set(...from);
      camera.lookAt(...to);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      // The low coastal plain is unobstructed for these downward rays.
      // At each pixel centre, get the simulator's height at the water plane.
      for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) {
        ray.set(2 * (x + .5) / width - 1, 2 * (y + .5) / height - 1, .2)
          .unproject(camera).sub(camera.position).normalize();
        if (ray.y >= -.12) continue;
        const distance = (SEA_LEVEL_M - from[1]) / ray.y;
        const h = sampledElevation(from[0] + distance * ray.x, from[2] + distance * ray.z, fieldElevation) - SEA_LEVEL_M;
        if (Math.abs(h) >= 26) continue;
        const i = 4 * (x + y * width);
        if (rgba[i + 1] > 127) {
          stats.water++;
          stats.worstMetres = Math.max(stats.worstMetres, h);
        } else if (rgba[i] > 127) {
          stats.land++;
          stats.worstMetres = Math.max(stats.worstMetres, -h);
        } else stats.missing++;
      }
    }
    viewer.dispose();
    return stats;
  });
  assert(result.land > 1000 && result.water > 1000);
  assert.equal(result.missing, 0);
  assert(result.worstMetres < .03, "shoreline error " + result.worstMetres + "m");
  return result;
}

// Compare the same rays after moving the camera with the wind and after
// shifting the lens one sample to the right. A screen-space pattern moves
// relative to the clouds, even when the mean coverage looks identical.
async function clouds(page) {
  const results = await page.evaluate(async () => {
    const { DogfightViewer } = await import("/src/viewer/index.ts");
    const viewer = new DogfightViewer(document.body);
    const { camera, clouds, scene, renderer } = viewer;
    for (const obj of scene.children) obj.visible = false;
    const width = 840, height = 464;
    renderer.setDrawingBufferSize(width, height, 1);
    const out = [];
    for (const quality of [1, .5]) {
      const read = (t, offset) => {
        const x = 650 + t * 11, z = 3000 + t * 5;
        camera.setViewOffset(width, height, offset, 0, width, height);
        camera.position.set(x, 6000, z);
        camera.lookAt(x, 5390, z - 6000);
        camera.updateMatrixWorld(true);
        clouds.render(scene, camera, t, quality);
        const { width: w, height: h } = clouds.mist;
        const pixels = new Uint8Array(w * h * 4);
        renderer.readRenderTargetPixels(clouds.mist, 0, 0, w, h, pixels);
        return pixels;
      };
      const original = read(0, 0);
      const wind = read(20, 0);
      const shift = read(0, width / clouds.mist.width);
      let sum = 0, maxDrift = 0, error = 0;
      for (let i = 3; i < original.length; i += 4) {
        if (Math.floor(i / 4) % clouds.mist.width === 0) continue;
        sum += original[i];
        maxDrift = Math.max(maxDrift, Math.abs(original[i] - wind[i]));
        error += Math.abs(original[i] - shift[i - 4]);
      }
      out.push({ coverage: sum / (original.length / 4 * 255), maxDrift, relativeError: error / sum });
    }
    viewer.dispose();
    return out;
  });
  for (const { coverage, maxDrift, relativeError } of results) {
    assert(coverage > .02 && coverage < .22, "cloud coverage " + coverage);
    assert(maxDrift < 6, "wind drift " + maxDrift);
    assert(relativeError < .001, "camera shift " + relativeError);
  }
  return results;
}

// The last visible ocean pixels must reach the same colour as the sky,
// even when the edge of the ocean square cuts diagonally through the view.
async function horizon(page) {
  const maximum = await page.evaluate(async () => {
    const { DogfightViewer } = await import("/src/viewer/index.ts");
    const viewer = new DogfightViewer(document.body);
    const { camera, ground, renderer, scene, sky } = viewer;
    const sea = scene.children.find(o => o.material === ground.water);
    for (const obj of scene.children) obj.visible = false;
    const gl = renderer.getContext();
    const read = obj => {
      obj.visible = true;
      renderer.render(scene, camera);
      const pixels = new Uint8Array(4);
      gl.readPixels(gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      obj.visible = false;
      return pixels;
    };
    let peak = 0;
    camera.fov = .5;
    camera.updateProjectionMatrix();
    for (const altitude of [2200, 6000, 12000, 18000]) {
      for (const x of [0, 170000, -225000]) {
        camera.position.set(0, altitude, 0);
        camera.lookAt(x, 0, -246000);
        sky.position.copy(camera.position);
        const air = read(sky);
        const water = read(sea);
        if (air[2] < 40) throw new Error("missing sky");
        for (let c = 0; c < 3; c++) peak = Math.max(peak, Math.abs(air[c] - water[c]));
      }
    }
    viewer.dispose();
    return peak;
  });
  assert(maximum <= 1, "horizon discontinuity " + maximum);
  return maximum;
}

// Use nine subpixel samples of the actual model as a reference. Keep the
// camera, weather, tone mapping and animation time fixed for all three draws.
async function aircraftEdges(page) {
  const scores = await page.evaluate(async () => {
    const { DogfightViewer } = await import("/src/viewer/index.ts");
    const { airframe } = await import("/src/sim/airframes.ts");
    const { hangarPosition } = await import("/src/viewer/hangar.ts");
    const viewer = new DogfightViewer(document.body);
    const { renderer, clouds, camera, scene } = viewer;
    const gl = renderer.getContext();
    const width = 720, height = 360;
    const read = (ratio, filter) => {
      renderer.setDrawingBufferSize(width, height, ratio);
      clouds.composite.onBeforeRender = () => {
        if (!filter) clouds.composite.uniforms.edgeDepth.value = 0;
      };
      clouds.render(scene, camera, 0, 1);
      const rgba = new Uint8Array(width * height * ratio * ratio * 4);
      gl.readPixels(0, 0, width * ratio, height * ratio, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      return rgba;
    };
    viewer.showHangar(document.body);
    const results = [];
    for (const [id, angle, up, bank] of [["fa18c", 2.34, .37, .21], ["f15c", 1.008, .372, -.376]]) {
      await viewer.loadModel(airframe(id));
      viewer.bearing = angle;
      viewer.elevation = up;
      const orientation = camera.quaternion.clone().setFromEuler(camera.rotation.clone().set(0, 0, bank)).toArray();
      viewer.render({
        time: 0,
        aircraft: [{ id: "blue-1", airframe: id, team: "blue", alive: true, rails: [],
          orientation, position: hangarPosition(0) }],
        tracers: [],
      });
      const ordinary = read(1, false);
      const smooth = read(1, true);
      const reference = read(3, false);
      let raw = 0, filtered = 0, count = 0;
      for (let i = 0; i < ordinary.length; i += 4) {
        // Only include changed pixels, so clouds and distant terrain cannot
        // dominate the measurement with their own resolution-dependent detail.
        if (ordinary[i] === smooth[i] && ordinary[i + 1] === smooth[i + 1] &&
            ordinary[i + 2] === smooth[i + 2]) continue;
        const rowStride = width * 3 * 4;
        const px = (i / 4) % width, py = Math.floor(i / 4 / width);
        const start = py * 3 * rowStride + px * 3 * 4;
        for (let channel = 0; channel < 3; channel++) {
          let sum = 0;
          for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
            sum += reference[start + y * rowStride + x * 4 + channel];
          }
          raw += (ordinary[i + channel] - sum / 9) ** 2;
          filtered += (smooth[i + channel] - sum / 9) ** 2;
        }
        count++;
      }
      results.push({id, count, ratio: Math.sqrt(filtered / raw), error: gl.getError()});
    }
    viewer.dispose();
    return results;
  });
  for (const {id, count, ratio, error} of scores) {
    assert.equal(error, 0);
    assert(count > 200 && count < 720 * 360 / 4, id + " changed pixels " + count);
    assert(ratio < .9, id + " edge RMS relative to unfiltered " + ratio);
  }
  return scores;
}

// Vary cloud transmission and density independently. This separates
// direct sunlight on the airframe from reflected clouds on the glazing.
async function aircraftLight(page) {
  const result = await page.evaluate(async () => {
    const { DogfightViewer } = await import("/src/viewer/index.ts");
    const { airframe } = await import("/src/sim/airframes.ts");
    const { LOW, WIND } = await import("/src/viewer/weather.ts");
    const viewer = new DogfightViewer(document.body);
    const { renderer, camera, clouds, scene } = viewer;
    const { weather } = clouds;
    await viewer.loadModel(airframe("f16c"));
    const jet = viewer.models.get("f16c").clone();
    const test = new scene.constructor();
    for (const object of scene.children) if (object.isLight) test.add(object.clone());
    test.add(jet);
    const gl = renderer.getContext();
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    const { width, height, depth } = weather.image;
    const data = new Uint8Array(weather.image.data.length);
    weather.image = { width, height, depth, data };
    const field = (low, high, density = 0, stripe = false) => {
      // RG and BA store density and transmitted sunlight in the two decks.
      const row = new Uint8Array(width * 4);
      for (let x = 0; x < width; x++) {
        row.set([density, stripe && x > width/2 ? 255 : low, 0, high], x*4);
      }
      for (let i = 0; i < data.length; i += row.length) data.set(row, i);
      weather.needsUpdate = true;
    };
    function light(y, time = 0, x = 0, omitHaze = false) {
      jet.position.set(x,y,0);
      camera.position.set(x + 13, y + 5, 4);
      camera.lookAt(jet.position);
      // Omit the foreground volume for the reflected light comparison.
      if (omitHaze) renderer.render(test, camera);
      else clouds.render(test, camera, time, 1);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let total = 0;
      for (let i = 1; i < pixels.length; i += 4) total += pixels[i];
      return total;
    }
    field(255,255);
    const clear = [light(650),light(2600),light(6000)];
    const canopy = light(650,0,0,true);
    field(255,255,255);
    const reflection = light(650,0,0,true) / canopy;
    field(0,255);
    const lower = [light(650),light(2600),light(6000)].map((n,i) => n / clear[i]);
    field(255,0);
    const upper = [light(650),light(2600),light(6000)].map((n,i) => n / clear[i]);
    field(0,255,0,true);
    const x = LOW.period * .13;
    const before = light(650,0,x);
    const wind = light(650,2*x/WIND.x,x) / before;
    const rewind = light(650,0,x) / before;
    viewer.dispose();
    return { lower, upper, wind, rewind, reflection, error: gl.getError() };
  });
  assert.equal(result.error, 0);
  assert(result.lower[0] < .94 && result.upper[0] < .94 && result.upper[1] < .94);
  for (const x of [result.lower[1],result.lower[2],result.upper[2],result.rewind]) {
    assert(Math.abs(x - 1) < .0001, "unexpected change in light " + x);
  }
  assert(result.wind > 1.05 && result.reflection > 1.0001);
  return result;
}

async function resolution(page) {
  const result = await page.evaluate(async () => {
    const { resolutionCheck } = await import("/tools/ui-check/resolution.mjs");
    return resolutionCheck();
  });
  assert.deepEqual(result, { hidden: 0, stripes: 47 * 4, peak: 0, error: 0 });
  return result;
}

async function exhaust(page) {
  const result = await page.evaluate(async () => {
    const { exhaustCheck } = await import("/tools/ui-check/exhaust.mjs");
    return exhaustCheck();
  });
  assert.equal(result.error, 0);
  assert.equal(result.leaks, 0);
  assert.equal(result.dry, 0);
  assert.equal(result.stopped, 0);
  assert.equal(result.restart, 0);
  assert(result.minimum > 450 && result.haze > 55000 && result.haze < 80000, JSON.stringify(result));
  return result;
}

async function apron(page) {
  const result = await page.evaluate(async () => {
    const { apronCheck } = await import("/tools/ui-check/apron.mjs");
    return apronCheck();
  });
  assert.equal(result.error, 0);
  assert.equal(result.width, 1024);
  for (const {channel,count,diff} of result.result) {
    assert(count > (channel === 2 ? 15000 : 78000) && diff < 110, JSON.stringify(result));
  }
  return result;
}

async function pavement(page) {
  const result = await page.evaluate(async () => {
    const { pavementCheck } = await import("/tools/ui-check/pavement.mjs");
    return pavementCheck();
  });
  assert.equal(result.error, 0);
  assert.equal(result.missing, 0);
  assert.equal(result.mismatch, 0);
  assert(result.paint > 130000 && result.wrong < result.paint * .005, JSON.stringify(result));
  return result;
}

async function runway(page) {
  const result = await page.evaluate(async () => {
    const { runwayCheck } = await import("/tools/ui-check/resolution.mjs");
    return runwayCheck();
  });
  assert.equal(result.error, 0);
  assert(result.count > 8000 && result.rms < 9 && result.peak <= 1, JSON.stringify(result));
  return result;
}

async function localShadow(page) {
  const result = await page.evaluate(async () => {
    const { shadowCheck } = await import("/tools/ui-check/shadow.mjs");
    return shadowCheck();
  });
  assert.equal(result.error, 0);
  assert(result.lit > .998 && result.transparent > .998 && result.blocked < .8, JSON.stringify(result));
  return result;
}

const server = await createServer({
  configFile: false, logLevel: "silent",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
});
await server.listen();
const base = "http://127.0.0.1:" + server.httpServer.address().port;
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 912, height: 465 } });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (url.pathname === "/") return route.fulfill({ contentType: "text/html",
          body: "<!doctype html><style>body{margin:0;height:100vh;overflow:hidden}</style><body>" });
        return route.continue();
      });
      await page.goto(base);
      console.log(engine.name(), "shoreline", await coastline(page));
      console.log(engine.name(), "clouds", await clouds(page));
      console.log(engine.name(), "horizon error", await horizon(page));
      console.log(engine.name(), "aircraft edges", await aircraftEdges(page));
      console.log(engine.name(), "aircraft light", await aircraftLight(page));
      console.log(engine.name(), "exhaust light", await exhaust(page));
      console.log(engine.name(), "surface shadows", await localShadow(page));
      console.log(engine.name(), "split resolution", await resolution(page));
      console.log(engine.name(), "runway paint", await runway(page));
      console.log(engine.name(), "pavement and lettering", await pavement(page));
      console.log(engine.name(), "airfield shadows", await apron(page));
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
