// Browser-Test fuer NEON VELOCITY 3D: echtes WebGL, Desktop und Mobil.
//
// Aufruf:  node tools/browsertest.cjs [baseUrl] [outDir]
// Prueft:  Menue, Fahrzeugwechsel, Lack, Tag/Nacht, Wetter, Spielstart,
//          Beschleunigung, Bremsen, Lenken, Kurvenfahrt, Verkehr, Kollision,
//          Pause, Game Over, Qualitaetsstufen, Konsole auf Fehler.
// Legt Screenshots in outDir ab.

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PW_PATH || 'C:/Users/racim/node_modules/playwright');

const BASE = process.argv[2] || 'http://localhost:8931/index.html';
const OUT = process.argv[3] || path.join(__dirname, '..', '_shots');
fs.mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log(...a);
const results = [];

async function newPage(browser, width, height, touch) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: !!touch,
    isMobile: !!touch
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  return { ctx, page, errors };
}

async function waitGame(page) {
  await page.waitForFunction(() => window.__game && window.__game.flow && window.__game.scene3d, { timeout: 45000 });
  await page.waitForTimeout(600);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });

  // ================= Desktop 1440x900 =================
  {
    const { ctx, page, errors } = await newPage(browser, 1440, 900, false);
    await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await waitGame(page);
    const webgl = await page.evaluate(() => {
      const c = document.querySelector('#game-canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      return !!gl;
    });
    await page.screenshot({ path: path.join(OUT, 'desktop-01-menu.png') });

    // Fahrzeug- und Farbwechsel im Menue
    await page.click('.car-btn[data-model="viper"]');
    await page.click('.paint-btn[data-paint="red"]');
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, 'desktop-02-viper-rot.png') });
    const modelState = await page.evaluate(() => ({
      model: window.__game.car.modelId,
      paint: window.__game.car.paintId,
      name: document.getElementById('car-name').textContent,
      specs: document.getElementById('car-specs').innerText.replace(/\n/g, ' | ')
    }));

    // Titan + Nacht
    await page.click('.car-btn[data-model="titan"]');
    await page.click('.paint-btn[data-paint="silver"]');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, 'desktop-03-titan.png') });

    // Phantom, Tag, Sonne
    await page.click('.car-btn[data-model="phantom"]');
    await page.click('.mode-btn[data-mode="day"]');
    await page.click('.weather-btn[data-weather="sun"]');
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT, 'desktop-04-tag-sonne.png') });

    // Nacht + Regen
    await page.click('.mode-btn[data-mode="night"]');
    await page.click('.weather-btn[data-weather="rain"]');
    await page.waitForTimeout(1400);

    // Spiel starten und Beschleunigung messen
    await page.click('#btn-start');
    await page.waitForTimeout(400);
    const accel = await page.evaluate(async () => {
      const g = window.__game;
      const samples = [];
      const t0 = performance.now();
      const s0 = g.car.s;
      const v0 = g.car.speed;
      // Gaspedal wirklich halten: vorher wurde nur ein lokales Objekt gebaut,
      // das die Spiellogik nie gesehen hat (gemessen wurde Leerlauf-Tempo).
      g.flow.input.state.forward = true;
      return await new Promise((resolve) => {
        const timer = setInterval(() => {
          const t = (performance.now() - t0) / 1000;
          samples.push({ t: +t.toFixed(2), kmh: +g.car.speedKmh.toFixed(1), s: +g.car.s.toFixed(1), lat: +g.car.lat.toFixed(2) });
          if (t > 7) {
            clearInterval(timer);
            g.flow.input.state.forward = false;
            resolve({ samples, v0, s0 });
          }
        }, 500);
      });
    });
    await page.screenshot({ path: path.join(OUT, 'desktop-05-fahrt.png') });

    // Bremstest
    const brake = await page.evaluate(async () => {
      const g = window.__game;
      const flow = g.flow;
      // Tempo auf ca. 100 km/h bringen ist bereits passiert; Bremse halten
      const s0 = g.car.s;
      const v0 = g.car.speedKmh;
      const inp = flow.input.state;
      inp.brake = true;
      let t = 0;
      await new Promise((resolve) => {
        const iv = setInterval(() => {
          t += 0.1;
          if (t > 4 || g.car.speedKmh < 2) { clearInterval(iv); resolve(); }
        }, 100);
      });
      inp.brake = false;
      return { fromKmh: +v0.toFixed(1), toKmh: +g.car.speedKmh.toFixed(1), metres: +(g.car.s - s0).toFixed(1) };
    });

    // Lenk- und Kurventest: erst das Auto in die Spurmitte setzen, damit die
    // Messung nicht von einer vorherigen Wandberuehrung verfaelscht wird.
    const steer = await page.evaluate(async () => {
      const g = window.__game;
      const inp = g.flow.input.state;
      // Verkehr und Hindernisse aus dem Weg raeumen, sonst landet das Auto
      // waehrend der Messung in einem Zusammenstoss und das HUD verschwindet.
      g.flow.traffic.cars.slice().forEach((c) => g.flow.traffic.remove(c));
      g.flow.obstacles.items.slice().forEach((it) => g.flow.obstacles.remove(it));
      g.flow.obstacles.spawnAt = g.car.s + 100000;
      // Der Bremstest hat das Auto auf 0 km/h gebracht: erst wieder Schwung holen,
      // Lenkung bei Schrittgeschwindigkeit sagt nichts aus.
      inp.forward = true;
      await new Promise((resolve) => {
        const iv = setInterval(() => {
          if (g.car.speedKmh > 95) { clearInterval(iv); resolve(); }
        }, 60);
        setTimeout(() => { clearInterval(iv); resolve(); }, 9000);
      });
      // Sauberer Ausgangszustand vor jeder Richtung: Spurmitte, geradeaus,
      // keine Quer- oder Giergeschwindigkeit, Laengsgeschwindigkeit beibehalten.
      // Die Weltgeschwindigkeit MUSS aus der aktuellen Streckenrichtung kommen:
      // bei s > 0 steht die Fahrbahn nicht mehr in -z, ein festes -z knallt
      // das Auto in die Wand (gemessen: lat -1.77 statt +).
      const { sampleRoad } = await import('./src/engine/road.js');
      const geradeaus = () => {
        const ph = g.car.physics;
        const v = Math.max(ph.speed, 20);
        const h = sampleRoad(ph.s, {}).h;
        ph.lat = 6.1; ph.psi = 0; ph.r = 0; ph.steer = 0;
        ph.vwx = -Math.sin(h) * v;
        ph.vwz = -Math.cos(h) * v;
      };
      const messe = async (key) => {
        geradeaus();
        await new Promise((r) => setTimeout(r, 120));
        const start = g.car.lat;
        const kmh = g.car.speedKmh;
        inp[key] = true;
        await new Promise((r) => setTimeout(r, 1200));
        inp[key] = false;
        await new Promise((r) => setTimeout(r, 60));
        return { start: +start.toFixed(2), ende: +g.car.lat.toFixed(2), weg: +(g.car.lat - start).toFixed(2), kmh: +kmh.toFixed(0) };
      };
      const rechts = await messe('right');
      const links = await messe('left');
      inp.forward = false;
      return { rechts, links, state: g.flow.state };
    });
    await page.screenshot({ path: path.join(OUT, 'desktop-06-kurve.png') });

    // Verkehr wieder aufsetzen (fuhr fuer die Lenkmessung aus dem Weg)
    await page.evaluate(() => {
      const g = window.__game;
      g.flow.traffic.reset(g.car.s);
      g.flow.obstacles.spawnAt = g.car.s + 230;
    });
    await page.waitForTimeout(600);

    // Verkehr pruefen: Anzahl, Geschwindigkeiten, Bremslichter
    const traffic = await page.evaluate(() => {
      const t = window.__game.flow.traffic;
      return {
        count: t.cars.length,
        speeds: t.cars.slice(0, 8).map((c) => ({ type: c.type.id, kmh: +(c.speed * 3.6).toFixed(0), accel: +c.accel.toFixed(2), brake: +c.brakeDecel.toFixed(1), oncoming: c.oncoming })),
        oncoming: t.cars.filter((c) => c.oncoming).length
      };
    });

    // Pause
    await page.evaluate(() => { const g = window.__game; if (g.flow.state !== 'playing') g.flow.startGame(); });
    await page.waitForTimeout(200);
    await page.click('#btn-pause');
    await page.waitForTimeout(300);
    const paused = await page.evaluate(() => ({
      state: window.__game.flow.state,
      pauseVisible: !document.getElementById('pause').classList.contains('hidden')
    }));
    await page.screenshot({ path: path.join(OUT, 'desktop-07-pause.png') });
    await page.click('#btn-resume');
    await page.waitForTimeout(200);

    // Kollision erzwingen (Game Over)
    const beforeCrash = await page.evaluate(() => window.__game.flow.state);
    await page.evaluate(() => {
      const g = window.__game;
      // Hindernis direkt vor das Auto setzen
      g.flow.obstacles.addDrone(g.car.s + 4, g.car.lat, 'drone');
    });
    await page.waitForTimeout(900);
    const afterCrash = await page.evaluate(() => ({
      state: window.__game.flow.state,
      gameoverVisible: !document.getElementById('gameover').classList.contains('hidden'),
      distance: document.getElementById('go-distance').textContent
    }));
    await page.screenshot({ path: path.join(OUT, 'desktop-08-gameover.png') });

    const fps = await page.evaluate(() => window.__game.scene3d.quality.lastFps);
    const quality = await page.evaluate(() => ({ level: window.__game.scene3d.quality.index, name: window.__game.scene3d.quality.name, gpu: window.__game.scene3d.quality.gpu }));

    results.push({ name: 'Desktop 1440x900', webgl, errors, modelState, accel: accel.samples, brake, steer, traffic, paused, beforeCrash, afterCrash, fps: +fps.toFixed(1), quality });
    await ctx.close();
  }

  // ================= Mobil 390x844 (Hochformat) =================
  {
    const { ctx, page, errors } = await newPage(browser, 390, 844, true);
    await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await waitGame(page);
    await page.screenshot({ path: path.join(OUT, 'mobil-01-menu.png') });
    await page.click('#btn-start');
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(OUT, 'mobil-02-fahrt.png') });
    // Ueberlappung pruefen: Touch-Knoepfe vs. Nitro-Leiste vs. Aktionsknoepfe
    const boxes = await page.evaluate(() => {
      const r = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), visible: b.width > 0 && b.height > 0 };
      };
      // Nur sichtbare HUD-Bloecke vergleichen; die volle Leiste .hud-top ist ein
      // Container mit Innenabstand und wuerde jeden Knopf "ueberlappen".
      const blocks = [...document.querySelectorAll('.hud-top > .hud-block')]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map((el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), visible: b.width > 0 }; });
      return {
        boost: r('.hud-boost'), nitro: r('#touch-nitro'), brake: r('#touch-brake'),
        left: r('#touch-left'), right: r('#touch-right'),
        pause: r('#btn-pause'), mute: r('#btn-mute'), hudBlocks: blocks
      };
    });
    const overlap = (a, b) => {
      if (!a || !b || !a.visible || !b.visible) return false;
      return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    };
    const overlaps = {
      boost_nitro: overlap(boxes.boost, boxes.nitro),
      boost_brake: overlap(boxes.boost, boxes.brake),
      pause_mute: overlap(boxes.pause, boxes.mute),
      // jeder sichtbare HUD-Block gegen beide Aktionsknoepfe
      hud_pause: boxes.hudBlocks.some((bl) => overlap(bl, boxes.pause) || overlap(bl, boxes.mute)),
      left_brake: overlap(boxes.left, boxes.brake),
      right_brake: overlap(boxes.right, boxes.brake)
    };
    results.push({ name: 'Mobil 390x844 hoch', errors, boxes, overlaps, state: await page.evaluate(() => window.__game.flow.state) });
    await ctx.close();
  }

  // ================= Mobil 844x390 (Querformat) =================
  {
    const { ctx, page, errors } = await newPage(browser, 844, 390, true);
    await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await waitGame(page);
    await page.screenshot({ path: path.join(OUT, 'mobil-03-quer-menu.png') });
    await page.click('#btn-start');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(OUT, 'mobil-04-quer-fahrt.png') });
    const overlapsQ = await page.evaluate(() => {
      const r = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), visible: b.width > 0 && b.height > 0 };
      };
      return { boost: r('.hud-boost'), nitro: r('#touch-nitro'), brake: r('#touch-brake'), pause: r('#btn-pause'), hudTop: r('.hud-top') };
    });
    results.push({ name: 'Mobil 844x390 quer', errors, overlapsQ });
    await ctx.close();
  }

  await browser.close();

  // ---------- Bericht ----------
  for (const r of results) {
    log('\n=== ' + r.name + ' ===');
    if (r.webgl !== undefined) log('WebGL:', r.webgl);
    log('Konsolenfehler:', r.errors.length);
    r.errors.slice(0, 10).forEach((e) => log('   !', e.slice(0, 220)));
    if (r.modelState) log('Fahrzeugwechsel:', JSON.stringify(r.modelState));
    if (r.accel) log('Beschleunigung:', JSON.stringify(r.accel));
    if (r.brake) log('Bremsung:', JSON.stringify(r.brake));
    if (r.steer) log('Lenkung:', JSON.stringify(r.steer));
    if (r.traffic) log('Verkehr:', JSON.stringify(r.traffic));
    if (r.paused) log('Pause:', JSON.stringify(r.paused));
    if (r.afterCrash) log('Game Over:', JSON.stringify(r.afterCrash), 'vorher:', r.beforeCrash);
    if (r.fps !== undefined) log('FPS:', r.fps, 'Qualitaet:', JSON.stringify(r.quality));
    if (r.boxes) log('Boxen:', JSON.stringify(r.boxes));
    if (r.overlaps) log('Ueberlappungen:', JSON.stringify(r.overlaps));
    if (r.overlapsQ) log('Quer-Boxen:', JSON.stringify(r.overlapsQ));
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
})().catch((e) => { console.error('TEST-FEHLER:', e); process.exit(1); });
