/* =============================================================
   Justus John — Spiel gegen die KI: „Zeichnen gegen die KI"
   Ein echtes Faltungsnetz (CNN), im Browser trainiert-geladen
   (js/qd_model.js + js/qd_infer.js), erkennt live deine Kritzelei.
   Die Seite gibt ein Wort vor, du zeichnest, das Netz raet mit,
   waehrend die Striche entstehen. Erkennt es das Wort rechtzeitig,
   ist die Runde gewonnen.
   ============================================================= */
(function () {
  'use strict';
  const P = window.P2C;
  const register = P ? P.register : (fn) => window.addEventListener('load', fn);
  const reduced = !!(P && P.reduced);

  // Deutsche Labels je Modell-Kategorie (Schluessel = qd_model.cats-Namen)
  const DE = {
    house: 'Haus', tree: 'Baum', car: 'Auto', bicycle: 'Fahrrad', cat: 'Katze',
    dog: 'Hund', fish: 'Fisch', bird: 'Vogel', snake: 'Schlange', butterfly: 'Schmetterling',
    bee: 'Biene', spider: 'Spinne', snail: 'Schnecke', duck: 'Ente', flower: 'Blume',
    cloud: 'Wolke', sun: 'Sonne', star: 'Stern', moon: 'Mond', mountain: 'Berg',
    leaf: 'Blatt', cactus: 'Kaktus', key: 'Schlüssel', clock: 'Uhr', umbrella: 'Regenschirm',
    apple: 'Apfel', pizza: 'Pizza', ladder: 'Leiter', eye: 'Auge', sailboat: 'Segelboot',
    hat: 'Hut', cup: 'Tasse', chair: 'Stuhl', door: 'Tür', book: 'Buch',
    scissors: 'Schere', hammer: 'Hammer', candle: 'Kerze', 'light bulb': 'Glühbirne', 't-shirt': 'T-Shirt',
    pants: 'Hose', shoe: 'Schuh', camera: 'Kamera', envelope: 'Umschlag', pencil: 'Bleistift',
    guitar: 'Gitarre', crown: 'Krone', airplane: 'Flugzeug', bus: 'Bus', train: 'Zug',
    truck: 'Lastwagen', helicopter: 'Hubschrauber', banana: 'Banane', carrot: 'Karotte', bread: 'Brot',
    cake: 'Kuchen', donut: 'Donut', hamburger: 'Hamburger', 'ice cream': 'Eis', cookie: 'Keks',
    mushroom: 'Pilz', strawberry: 'Erdbeere', grapes: 'Trauben', pear: 'Birne', pineapple: 'Ananas',
    watermelon: 'Wassermelone', elephant: 'Elefant', giraffe: 'Giraffe', lion: 'Löwe', horse: 'Pferd',
    cow: 'Kuh', pig: 'Schwein', rabbit: 'Hase', sheep: 'Schaf', bear: 'Bär',
    penguin: 'Pinguin', owl: 'Eule', crab: 'Krabbe', octopus: 'Krake', shark: 'Hai',
    whale: 'Wal', frog: 'Frosch', zebra: 'Zebra', tiger: 'Tiger', monkey: 'Affe',
    snowman: 'Schneemann', tent: 'Zelt', castle: 'Schloss', church: 'Kirche', bridge: 'Brücke',
    lighthouse: 'Leuchtturm', windmill: 'Windmühle', hand: 'Hand', foot: 'Fuß', ear: 'Ohr',
    nose: 'Nase', skull: 'Totenkopf', bed: 'Bett', table: 'Tisch', television: 'Fernseher',
    laptop: 'Laptop', spoon: 'Löffel', fork: 'Gabel', knife: 'Messer', 'wine glass': 'Weinglas',
    broom: 'Besen', bucket: 'Eimer', teapot: 'Teekanne', circle: 'Kreis', square: 'Quadrat',
    triangle: 'Dreieck', sock: 'Socke', eyeglasses: 'Brille', 'soccer ball': 'Fußball', piano: 'Klavier',
    drums: 'Schlagzeug', trumpet: 'Trompete', violin: 'Geige', anchor: 'Anker', axe: 'Axt',
    saw: 'Säge', rainbow: 'Regenbogen', lightning: 'Blitz', snowflake: 'Schneeflocke', rocket: 'Rakete',
  };
  // EN-Fassung: QuickDraw-Kategorien sind original englisch — Rohlabel reicht
  const EN_PAGE = document.documentElement.lang === 'en';
  const label = (c) => (EN_PAGE ? c : (DE[c] || c));

  const DURATION = 24;     // Sekunden pro Runde
  const WIN = 0.55;        // ab dieser Wahrscheinlichkeit gilt das Wort als erkannt
  const MIN_EXT = 0.25;    // die Zeichnung muss mind. so viel der Flaeche fuellen (gegen Instant-Gewinn)
  const INFER_MS = 90;     // Mindestabstand zwischen zwei Erkennungen
  const RES = 112;         // Aufloesung des Vorverarbeitungs-Canvas (wird auf 28 verkleinert)

  register(function buildDraw() {
    const stage = document.getElementById('drawStage');
    if (!stage) return;
    if (!window.QDNet || !window.QD_MODEL) { return; } // Modell nicht geladen

    const canvas = document.getElementById('drawCanvas');
    const ctx = canvas.getContext('2d');
    const vizCanvas = document.getElementById('drawViz');
    const vctx = vizCanvas.getContext('2d');
    const wordEl = document.getElementById('drawWord');
    const scoreEl = document.getElementById('drawScore');
    const barEl = document.getElementById('drawTimerBar');
    const guessEl = document.getElementById('drawGuess');
    const guessWordEl = document.getElementById('drawGuessWord');
    const guessListEl = document.getElementById('drawGuessList');
    const hintEl = document.getElementById('drawHint');
    const resultEl = document.getElementById('drawResult');
    const resultHead = document.getElementById('drawResultHead');
    const nextBtn = document.getElementById('drawNext');
    const clearBtn = document.getElementById('drawClear');
    const skipBtn = document.getElementById('drawSkip');

    const model = window.QDNet.loadModel(window.QD_MODEL);
    const cats = model.cats;
    // Aufgaben-Woerter: bevorzugt die vom Export als zuverlaessig markierten
    const PROMPTS = (model.prompts && model.prompts.length) ? model.prompts.slice() : cats.map((_, i) => i);

    // ---- Canvas / Zeichnen -----------------------------------------
    let dpr = 1, W = 0, H = 0, VW = 0, VH = 0, lastActs = null;
    let strokes = [];          // [[{x,y}...], ...] in CSS-Pixeln
    let cur = null, drawing = false;

    // Offscreen, auf dem einzelne Feature-Maps gezeichnet und dann skaliert werden
    const fmCanvas = document.createElement('canvas');
    const fmctx = fmCanvas.getContext('2d');

    function fit() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const vr = vizCanvas.getBoundingClientRect();
      VW = vr.width; VH = vr.height;
      vizCanvas.width = Math.round(VW * dpr); vizCanvas.height = Math.round(VH * dpr);
      vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw(); renderViz(lastActs);
    }
    function redraw() {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#161513';
      ctx.lineWidth = Math.max(3.5, W * 0.012);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const s of strokes) {
        if (!s.length) continue;
        ctx.beginPath(); ctx.moveTo(s[0].x, s[0].y);
        for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
        if (s.length === 1) ctx.lineTo(s[0].x + 0.1, s[0].y + 0.1);
        ctx.stroke();
      }
    }
    function pos(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // ---- Vorverarbeitung: Striche -> 28x28 (wie der Trainingsdatensatz) ----
    const tmp = document.createElement('canvas'); tmp.width = RES; tmp.height = RES;
    const tg = tmp.getContext('2d');
    const small = document.createElement('canvas'); small.width = 28; small.height = 28;
    const sg = small.getContext('2d');

    function toInput() {
      let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, n = 0;
      for (const s of strokes) for (const p of s) {
        if (p.x < minx) minx = p.x; if (p.y < miny) miny = p.y;
        if (p.x > maxx) maxx = p.x; if (p.y > maxy) maxy = p.y; n++;
      }
      if (n < 2) return null;
      const bw = Math.max(1, maxx - minx), bh = Math.max(1, maxy - miny);
      const pad = RES * 0.14;
      const scale = (RES - 2 * pad) / Math.max(bw, bh);   // laengste Seite einpassen
      const ox = (RES - bw * scale) / 2 - minx * scale;    // Bounding-Box mittig
      const oy = (RES - bh * scale) / 2 - miny * scale;
      tg.fillStyle = '#000'; tg.fillRect(0, 0, RES, RES);
      tg.strokeStyle = '#fff'; tg.lineWidth = RES * 0.055;
      tg.lineJoin = 'round'; tg.lineCap = 'round';
      for (const s of strokes) {
        if (!s.length) continue;
        tg.beginPath(); tg.moveTo(s[0].x * scale + ox, s[0].y * scale + oy);
        for (let i = 1; i < s.length; i++) tg.lineTo(s[i].x * scale + ox, s[i].y * scale + oy);
        if (s.length === 1) tg.lineTo(s[0].x * scale + ox + 0.1, s[0].y * scale + oy + 0.1);
        tg.stroke();
      }
      sg.clearRect(0, 0, 28, 28);
      sg.imageSmoothingEnabled = true;
      sg.drawImage(tmp, 0, 0, 28, 28);
      const im = sg.getImageData(0, 0, 28, 28).data;
      const x = new Float32Array(784);
      for (let i = 0; i < 784; i++) x[i] = im[i * 4] / 255;   // weisse Striche -> hoher Wert
      return x;
    }

    // wie viel der Flaeche fuellt die Zeichnung (0..1)? gegen Instant-Gewinn
    function extent() {
      let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, n = 0;
      for (const s of strokes) for (const p of s) {
        if (p.x < minx) minx = p.x; if (p.y < miny) miny = p.y;
        if (p.x > maxx) maxx = p.x; if (p.y > maxy) maxy = p.y; n++;
      }
      if (n < 2) return 0;
      return Math.max(maxx - minx, maxy - miny) / Math.max(W, H);
    }

    // ---- Visualisierung des echten Netzes --------------------------
    // mittlere Aktivierung je Kanal einer Faltungsschicht, auf 0..1 normiert
    function chanMeans(act) {
      const area = act.dims.h * act.dims.w, C = act.dims.c;
      const out = new Float32Array(C);
      for (let ch = 0; ch < C; ch++) { let s = 0; for (let i = 0; i < area; i++) s += act.data[i * C + ch]; out[ch] = s / area; }
      let mx = 0; for (const v of out) if (v > mx) mx = v;
      if (mx > 0) for (let i = 0; i < C; i++) out[i] /= mx;
      return out;
    }
    // Kanaele mit der meisten „Energie" (zeigen die interessantesten Merkmale)
    function topEnergy(act, k) {
      const area = act.dims.w * act.dims.h, C = act.dims.c, e = [];
      for (let ch = 0; ch < C; ch++) { let s = 0; for (let i = 0; i < area; i++) { const v = act.data[i * C + ch]; s += v * v; } e.push([s, ch]); }
      e.sort((a, b) => b[0] - a[0]);
      return e.slice(0, k).map((x) => x[1]);
    }
    // k groesste Werte eines Arrays, auf das Maximum normiert (0..1)
    function topVals(arr, k) {
      let mx = 0; for (const v of arr) if (v > mx) mx = v;
      const idx = Array.from(arr.keys ? arr.keys() : Array(arr.length).keys()).sort((a, b) => arr[b] - arr[a]).slice(0, k);
      return idx.map((i) => (mx > 0 ? arr[i] / mx : 0));
    }
    // eine echte Feature-Map (Papier -> Terrakotta), skaliert ins Feld
    function drawFeatureMap(act, ch, dx, dy, size) {
      const w = act.dims.w, h = act.dims.h, C = act.dims.c, area = w * h;
      let mx = 0; for (let i = 0; i < area; i++) { const v = act.data[i * C + ch]; if (v > mx) mx = v; }
      fmCanvas.width = w; fmCanvas.height = h;
      const id = fmctx.createImageData(w, h);
      for (let i = 0; i < area; i++) {
        const t = mx > 0 ? act.data[i * C + ch] / mx : 0;
        id.data[i * 4] = 246 + ((181 - 246) * t | 0);
        id.data[i * 4 + 1] = 244 + ((71 - 244) * t | 0);
        id.data[i * 4 + 2] = 240 + ((11 - 240) * t | 0);
        id.data[i * 4 + 3] = 255;
      }
      fmctx.putImageData(id, 0, 0);
      vctx.imageSmoothingEnabled = true;
      vctx.drawImage(fmCanvas, dx, dy, size, size);
      vctx.strokeStyle = 'rgba(22,21,19,0.10)'; vctx.lineWidth = 1;
      vctx.strokeRect(dx + 0.5, dy + 0.5, size - 1, size - 1);
    }
    function vnode(x, y, r, v) {
      vctx.beginPath(); vctx.arc(x, y, r, 0, 6.2832);
      vctx.fillStyle = v > 0.05 ? 'rgba(181,71,11,' + (0.2 + v * 0.8) + ')' : 'rgba(246,244,240,1)';
      vctx.fill();
      vctx.lineWidth = 1; vctx.strokeStyle = 'rgba(22,21,19,0.28)'; vctx.stroke();
    }

    // Röntgenblick: links echte Faltungs-Feature-Maps (die Kanten deiner
    // Zeichnung), rechts das Klassifikations-Netz als feuerndes Neuronen-Diagramm
    function renderViz(acts) {
      vctx.clearRect(0, 0, VW, VH);
      const padTop = 4, labelH = 14, gTop = padTop, gH = VH - labelH - padTop - 2;
      const Lw = VW * 0.44, aw = VW * 0.08, Rx = Lw + aw, Rw = VW - Rx;

      // ---- links: Faltung als Feature-Maps (oben conv1, unten conv2) ----
      const c1 = acts && acts.c1, c2 = acts && acts.c2;
      const cols = 3, rows = 2, gm = 3;
      const mSize = Math.min((Lw - (cols - 1) * gm - 2) / cols, (gH - (rows - 1) * gm) / rows);
      const gw = cols * mSize + (cols - 1) * gm, gh = rows * mSize + (rows - 1) * gm;
      const ox = (Lw - gw) / 2, oy = gTop + (gH - gh) / 2;
      const t1 = c1 ? topEnergy(c1, 3) : [], t2 = c2 ? topEnergy(c2, 3) : [];
      for (let k = 0; k < 6; k++) {
        const dx = ox + (k % 3) * (mSize + gm), dy = oy + ((k / 3) | 0) * (mSize + gm);
        if (k < 3 && c1) drawFeatureMap(c1, t1[k], dx, dy, mSize);
        else if (k >= 3 && c2) drawFeatureMap(c2, t2[k - 3], dx, dy, mSize);
        else { vctx.fillStyle = 'rgba(22,21,19,0.05)'; vctx.fillRect(dx, dy, mSize, mSize); }
      }

      // ---- Pfeil ----
      const ay = gTop + gH / 2;
      vctx.strokeStyle = 'rgba(22,21,19,0.3)'; vctx.lineWidth = 1.2;
      vctx.beginPath(); vctx.moveTo(Lw + 2, ay); vctx.lineTo(Rx - 2, ay); vctx.stroke();
      vctx.beginPath(); vctx.moveTo(Rx - 6, ay - 3); vctx.lineTo(Rx - 2, ay); vctx.lineTo(Rx - 6, ay + 3); vctx.stroke();

      // ---- rechts: Klassifikation als voll verbundenes Neuronen-Diagramm ----
      const counts = [6, 8, 5];
      const vals = acts ? [
        topVals(chanMeans(acts.c3), 6),
        topVals(acts.d1, 8),
        (function () { const pr = acts.probs; let pmx = 0; for (const v of pr) if (v > pmx) pmx = v; return Array.from(pr.keys()).sort((a, b) => pr[b] - pr[a]).slice(0, 5).map((i) => (pmx > 0 ? pr[i] / pmx : 0)); })(),
      ] : [new Array(6).fill(0), new Array(8).fill(0), new Array(5).fill(0)];
      const nr = Math.max(2.5, Math.min(Rw / 13, gH / 18));
      const colX = [Rx + Rw * 0.14, Rx + Rw * 0.5, Rx + Rw * 0.86];
      const yOf = (i, count) => gTop + nr + (gH - 2 * nr) * (count > 1 ? i / (count - 1) : 0.5);
      vctx.strokeStyle = 'rgba(22,21,19,0.10)'; vctx.lineWidth = 1;
      for (let s = 0; s < 2; s++) for (let i = 0; i < counts[s]; i++) for (let j = 0; j < counts[s + 1]; j++) {
        vctx.beginPath(); vctx.moveTo(colX[s], yOf(i, counts[s])); vctx.lineTo(colX[s + 1], yOf(j, counts[s + 1])); vctx.stroke();
      }
      for (let s = 0; s < 3; s++) for (let i = 0; i < counts[s]; i++) vnode(colX[s], yOf(i, counts[s]), nr, vals[s][i]);

      // ---- Labels ----
      vctx.fillStyle = 'rgba(111,106,98,0.9)'; vctx.font = '600 9px Inter, system-ui, sans-serif';
      vctx.textAlign = 'center'; vctx.textBaseline = 'alphabetic';
      vctx.fillText(EN_PAGE ? 'Convolution' : 'Faltung', Lw / 2, VH - 3);
      vctx.fillText(EN_PAGE ? 'Classification' : 'Klassifikation', Rx + Rw / 2, VH - 3);
    }

    // ---- Spielzustand ----------------------------------------------
    let targetIdx = -1, score = 0;
    let active = false, finished = false, timerStarted = false;
    let startT = 0, raf = 0, dirty = false, lastInfer = 0, best = null, pausedAt = 0;

    function pick() {
      let i; do { i = PROMPTS[(Math.random() * PROMPTS.length) | 0]; } while (i === targetIdx && PROMPTS.length > 1);
      return i;
    }

    function newWord() {
      targetIdx = pick();
      wordEl.textContent = label(cats[targetIdx]);
      strokes = []; cur = null; drawing = false; best = null; dirty = false;
      redraw(); lastActs = null; renderViz(null);
      resultEl.hidden = true;
      guessEl.dataset.state = 'idle';
      guessWordEl.textContent = '…';
      guessListEl.innerHTML = '';
      if (hintEl) hintEl.classList.remove('is-gone');
      active = true; finished = false; timerStarted = false; pausedAt = 0;
      barEl.style.width = '100%'; barEl.classList.remove('is-low');
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }

    function loop(now) {
      if (!active) return;
      if (timerStarted) {                 // Uhr laeuft erst ab dem ersten Strich
        const left = Math.max(0, DURATION - (now - startT) / 1000);
        barEl.style.width = (left / DURATION * 100) + '%';
        barEl.classList.toggle('is-low', left < 6);
        if (left <= 0) { lose(); return; }
      }
      if (dirty && now - lastInfer >= INFER_MS) { lastInfer = now; dirty = false; infer(); }
      raf = requestAnimationFrame(loop);
    }

    function infer() {
      const x = toInput();
      if (!x) { guessWordEl.textContent = '…'; guessListEl.innerHTML = ''; lastActs = null; renderViz(null); return; }
      const f = window.QDNet.forward(model, x); lastActs = f;
      const p = f.probs;
      const order = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      best = order[0];
      const topIdx = order[0][1];
      guessEl.dataset.state = topIdx === targetIdx ? 'hot' : 'on';
      guessWordEl.textContent = label(cats[topIdx]) + ' · ' + Math.round(order[0][0] * 100) + ' %';
      guessListEl.innerHTML = '';
      for (let k = 1; k < 4; k++) {
        const li = document.createElement('li');
        li.textContent = label(cats[order[k][1]]) + ' ' + Math.round(order[k][0] * 100) + ' %';
        guessListEl.appendChild(li);
      }
      renderViz(f);
      if (topIdx === targetIdx && order[0][0] >= WIN && extent() >= MIN_EXT) win();
    }

    function stop() { active = false; cancelAnimationFrame(raf); }

    function win() {
      if (finished) return;
      finished = true; stop();
      score++; scoreEl.textContent = score;
      const secs = Math.max(1, Math.round((performance.now() - startT) / 1000));
      guessEl.dataset.state = 'hot';
      resultHead.innerHTML = (EN_PAGE ? 'Guessed: <strong>' : 'Erkannt: <strong>') + label(cats[targetIdx]) + '</strong><span>' + (EN_PAGE ? 'in ' : 'in ') + secs + ' s</span>';
      resultEl.hidden = false;
    }

    function lose() {
      if (finished) return;
      finished = true; stop();
      barEl.style.width = '0%';
      const sawTxt = best ? label(cats[best[1]]) : '?';
      resultHead.innerHTML = EN_PAGE ? ("Time's up.<span>The AI mostly saw: " + sawTxt + '</span>') : ('Zeit um.<span>Die KI sah eher: ' + sawTxt + '</span>');
      resultEl.hidden = false;
    }

    // ---- Eingabe ---------------------------------------------------
    function down(e) {
      if (!active || finished) return;
      e.preventDefault();
      drawing = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      const p = pos(e); cur = [p]; strokes.push(cur);
      ctx.strokeStyle = '#161513'; ctx.lineWidth = Math.max(3.5, W * 0.012);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      if (hintEl) hintEl.classList.add('is-gone');
      if (!timerStarted) { timerStarted = true; startT = performance.now(); } // Uhr startet mit dem ersten Strich
      dirty = true;
    }
    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      const p = pos(e); cur.push(p);
      ctx.lineTo(p.x, p.y); ctx.stroke();
      dirty = true;
    }
    function up() {
      if (!drawing) return;
      drawing = false; dirty = true;
    }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    clearBtn.addEventListener('click', () => {
      if (finished) return;
      strokes = []; cur = null; drawing = false; best = null; dirty = false;
      redraw();
      guessEl.dataset.state = 'idle'; guessWordEl.textContent = '…'; guessListEl.innerHTML = '';
      lastActs = null; renderViz(null);
      if (hintEl) hintEl.classList.remove('is-gone');
    });
    skipBtn.addEventListener('click', newWord);
    nextBtn.addEventListener('click', newWord);

    // ---- Start beim Reinscrollen; pausieren, wenn das Spiel aus dem Bild ist
    //      (sonst tickt die Uhr im Hintergrund weiter) ----
    let started = false;
    const io = new IntersectionObserver((ents) => {
      const vis = ents[0].isIntersecting;
      if (vis) {
        if (!started) { started = true; fit(); newWord(); return; }
        if (active && !raf) {                 // fortsetzen
          if (timerStarted && pausedAt) startT += performance.now() - pausedAt;
          pausedAt = 0; raf = requestAnimationFrame(loop);
        }
      } else if (raf) {                       // pausieren
        cancelAnimationFrame(raf); raf = 0; pausedAt = performance.now();
      }
    }, { threshold: 0.35 });
    io.observe(stage);

    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fit, 150); });
  });
})();
