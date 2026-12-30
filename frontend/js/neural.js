/* =============================================================
   Plain2Code — Akt 3 · KI-Lösungen
   Die Kundenfrage durchläuft sichtbar einen Transformer:
   Tokenisierung → Embedding-Matrix (Wort wird Zahlensäule) →
   Self-Attention (3 Heads = 3 Markenfarben) → Feed-Forward-
   Block (Layer-Zähler ×12) → autoregressive Generierung: die
   Antwort-Tokens tippen die Einsatzfeld-Karten, jeder Abschluss
   läuft als Loop zurück an die Sequenz (Kontext wächst).
   Nutzt die window.P2C API aus main.js.
   ============================================================= */
(function () {
  'use strict';
  const P = window.P2C;
  if (!P) { console.warn('P2C core not ready'); return; }
  const { reduced, $, $$, register } = P;
  const END = (mult) => '+=' + Math.round(window.innerHeight * mult);

  register(function buildAkt3() {
    const section = $('#akt3'); if (!section) return;
    const ai = $('.ai', section);
    const editor = $('.ai__editor', section);
    const promptEl = $('.ai__prompt', section);
    const typed = $('.ai__typed', section);
    const ghost = $('.ai__ghost', section);
    const hint = $('.ai__hint', section);
    const caretAi = $('.caret--ai', section);
    const tf = $('.tf', section);
    const net = $('.tf__net', section);
    const canvas = $('.tf__canvas', section);
    const cards = $$('.tf-card', section);
    const fns = cards.map((c) => $('.tf-card__fn', c));
    const metas = cards.map((c) => $('.tf-card__meta', c));
    const stich = $('.stichwort', section);
    if (!canvas || !net || !cards.length) return;

    // Sprachfassung: /en/ nutzt den englischen Satz samt eigener
    // Token-Zerlegung (Subword busi|ness statt Unter|nehmen). HTML-
    // Kartentitel und CARD_TOKENS müssen je Sprache 1:1 zusammenpassen!
    const EN = P.lang === 'en';
    const T1 = EN ? 'What can AI' : 'Was kann KI';
    const T2 = EN ? ' do for my business?' : ' für mein Unternehmen tun?';

    /* ================= Modell-Daten ================= */
    const TOKENS = EN ? [
      { t: 'What',   id: 3923 },
      { t: 'can',    id: 649  },
      { t: 'AI',     id: 15837 },
      { t: 'do',     id: 466  },
      { t: 'for',    id: 329  },
      { t: 'my',     id: 1820 },
      { t: 'busi',   id: 26722, sub: true },
      { t: 'ness',   id: 1108, sub: true },
      { t: '?',      id: 30   },
    ] : [
      { t: 'Was',    id: 2861 },
      { t: 'kann',   id: 4177 },
      { t: 'KI',     id: 751  },
      { t: 'für',    id: 1867 },
      { t: 'mein',   id: 3092 },
      { t: 'Unter',  id: 8104, sub: true },
      { t: 'nehmen', id: 8105, sub: true },
      { t: 'tun',    id: 1454 },
      { t: '?',      id: 63   },
    ];
    const N = TOKENS.length;

    // Self-Attention: wer schaut auf wen? (Query, Key, Head 0–2)
    const ARCS = EN ? [
      { a: 2, b: 3, h: 0 }, // AI → do
      { a: 2, b: 6, h: 0 }, // AI → busi(ness)
      { a: 0, b: 3, h: 1 }, // What → do
      { a: 1, b: 3, h: 1 }, // can → do
      { a: 5, b: 6, h: 2 }, // my → busi
      { a: 6, b: 7, h: 2 }, // busi → ness
      { a: 4, b: 7, h: 2 }, // for → ness
    ] : [
      { a: 2, b: 7, h: 0 }, // KI → tun
      { a: 2, b: 5, h: 0 }, // KI → Unter(nehmen)
      { a: 0, b: 7, h: 1 }, // Was → tun
      { a: 1, b: 7, h: 1 }, // kann → tun
      { a: 4, b: 5, h: 2 }, // mein → Unter
      { a: 5, b: 6, h: 2 }, // Unter → nehmen
      { a: 3, b: 6, h: 2 }, // für → nehmen
    ];
    const HEADS = ['#0f172a', '#2563eb', '#06b6d4'];

    // Generierung: die Kartentitel entstehen Token für Token
    const CARD_TOKENS = EN ? [
      ['Auto', 'mation'],
      ['Self-', 'learn', 'ing sys', 'tems'],
      ['Fore', 'casts'],
      ['AI ', 'assis', 'tants'],
      ['Custom', ' mod', 'els'],
    ] : [
      ['Auto', 'matisierung'],
      ['Selbst', 'lernende', ' Sys', 'teme'],
      ['Prog', 'nosen'],
      ['KI-', 'Assis', 'tenten'],
      ['Indivi', 'dual', 'lösungen'],
    ];
    // Kandidaten fürs jeweils erste Token (das Modell „entscheidet")
    const CANDS = EN ? [
      [['Auto', 84], ['Process', 9], ['Work', 4]],
      [['Self-', 78], ['Adap', 12], ['Learn', 6]],
      [['Fore', 81], ['Pre', 11], ['Trend', 5]],
      [['AI ', 88], ['Chat', 7], ['Voice', 3]],
      [['Custom', 83], ['Bespoke', 10], ['Special', 4]],
    ] : [
      [['Auto', 84], ['Prozess', 9], ['Abläufe', 4]],
      [['Selbst', 78], ['Adap', 12], ['Lern', 6]],
      [['Prog', 81], ['Vorher', 11], ['Trend', 5]],
      [['KI-', 88], ['Chat', 7], ['Sprach', 3]],
      [['Indivi', 83], ['Maß', 10], ['Spezial', 4]],
    ];

    // FFN-Block: 3 Knoten-Schichten, Kanten zwischen Nachbarschichten
    const FLC = [4, 6, 5];
    const ffnNodes = [];
    FLC.forEach((count, l) => {
      for (let i = 0; i < count; i++) {
        ffnNodes.push({ l, fx: 0.16 + 0.34 * l, fy: 0.12 + 0.76 * ((i + 0.5) / count), ph: Math.random() * Math.PI * 2 });
      }
    });
    const ffnEdges = [];
    for (let l = 0; l < FLC.length - 1; l++) {
      const A = ffnNodes.filter((n) => n.l === l), B = ffnNodes.filter((n) => n.l === l + 1);
      A.forEach((a) => B.forEach((b) => ffnEdges.push({ a, b, l, ph: Math.random() })));
    }

    /* ================= DOM-Bausteine ================= */
    const mk = (cls, parent, html) => {
      const el = document.createElement('div');
      el.className = cls;
      if (html) el.innerHTML = html;
      (parent || net).appendChild(el);
      return el;
    };

    // Embedding-Vektoren (für alle Modi: auch reduced zeigt die Sequenz)
    const vecs = TOKENS.map(() => {
      const v = mk('tf__vec');
      for (let i = 0; i < 6; i++) {
        const c = document.createElement('div');
        c.className = 'c';
        c.style.backgroundColor = HEADS[(Math.random() * 3) | 0];
        c.style.opacity = (0.2 + Math.random() * 0.6).toFixed(2);
        v.appendChild(c);
      }
      return v;
    });

    // Phasen-Tags + Layer-Zähler
    const tags = {
      tokens: mk('tf__tag', net, 'tokens'),
      embed: mk('tf__tag', net, 'embedding'),
      att: mk('tf__tag', net, 'self-attention'),
      ffn: mk('tf__tag', net, 'feed-forward'),
      loop: mk('tf__tag', net, 'autoregressiv'),
    };
    const layerchip = mk('tf__layerchip', net, 'layer 01/12');

    // Token-Chips, Matrix & Kandidaten nur mit Motion
    let chips = [], mat = null, matRows = [], cands = [];
    if (!reduced) {
      chips = TOKENS.map((tok) => {
        const el = mk('tf__tok' + (tok.sub ? ' tf__tok--sub' : ''), net,
          '<b></b><i></i>');
        $('b', el).textContent = tok.t;
        $('i', el).textContent = tok.id;
        return el;
      });
      mat = mk('tf__mat');
      matRows = TOKENS.map(() => {
        const r = document.createElement('div');
        r.className = 'r';
        for (let i = 0; i < 12; i++) {
          const c = document.createElement('div');
          c.className = 'c';
          c.style.backgroundColor = HEADS[(Math.random() * 3) | 0];
          c.style.opacity = (0.12 + Math.random() * 0.5).toFixed(2);
          r.appendChild(c);
        }
        mat.appendChild(r);
        return r;
      });
      cands = cards.map((card, j) => {
        const el = mk('tf__cands', card);
        CANDS[j].forEach(([w, p], i) => {
          const s = document.createElement('span');
          if (i === 0) s.className = 'is-win';
          s.innerHTML = '<em></em>';
          s.insertBefore(document.createTextNode(w + ' '), s.firstChild);
          $('em', s).textContent = p + '%';
          el.appendChild(s);
        });
        return el;
      });
    }

    // zentrierende Transform-Anker
    gsap.set([...vecs, ...chips, ...(mat ? [mat] : [])], { xPercent: -50, yPercent: -50 });
    gsap.set(Object.values(tags), { xPercent: -50 });
    gsap.set(layerchip, { xPercent: -100 });

    /* ================= Geometrie (bei Resize neu) =================
       DOM-Elemente leben in .tf__net (net-lokal), der Canvas deckt
       das ganze .tf ab — NO verschiebt net-lokal → canvas-lokal. */
    const ctx = canvas.getContext('2d');
    let TW = 0, TH = 0, DPR = 1;
    let NO = { x: 0, y: 0 }, NW = 0, NH = 0;
    const G = {
      chip: [], chipShift: 0, vec: [], vecH: 64,
      matIn: { x: 0, y: 0 }, matOut: { x: 0, y: 0 },
      ffn: { x: 0, y: 0, w: 0, h: 0 },
      card: [], tokStart: { x: 0, y: 0 },
    };

    function measure() {
      const isMobile = window.innerWidth <= 768 || ('ontouchstart' in window);
      DPR = isMobile ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2);
      TW = tf.clientWidth || window.innerWidth;
      TH = tf.clientHeight || (isMobile ? 300 : 400);
      canvas.width = Math.round(TW * DPR);
      canvas.height = Math.round(TH * DPR);
      const trc = tf.getBoundingClientRect();
      const nrc = net.getBoundingClientRect();
      NO = { x: nrc.left - trc.left, y: nrc.top - trc.top };
      NW = nrc.width || TW; NH = nrc.height || TH;

      // Kompakt (mobil): die Blase liegt als Overlay ÜBER dem Netz —
      // die Chips landen erst UNTER ihr (sichtbarer Wortflug), rücken
      // nach ihrem Verschwinden um G.chipShift an die Netz-Oberkante,
      // und Matrix/Vektoren stapeln sich kollisionsfrei darunter.
      const compact = NW < 700;
      const topRowY = compact ? 46 : NH * 0.07 + 14;
      let chipsBottom = topRowY + 20;

      // Token-Chips: eine Reihe, wenn's passt, sonst zwei (mobil)
      if (chips.length) {
        const gap = 8;
        const ws = chips.map((c) => c.offsetWidth);
        const total = ws.reduce((a, b) => a + b, 0) + gap * (N - 1);
        const rows = [[], []];
        if (total <= NW * 0.96) {
          rows[0] = TOKENS.map((_, i) => i);
        } else {
          let cum = 0;
          TOKENS.forEach((_, i) => {
            rows[cum + ws[i] / 2 > total / 2 ? 1 : 0].push(i);
            cum += ws[i] + gap;
          });
        }
        // Landeplatz: kompakt direkt unter der Blase (deren Unterkante),
        // sonst die Netz-Oberkante; Chip+ID sind ~38px hoch → 46er-Versatz.
        // Nur gegen die Netz-Unterkante klemmen — ein zu früher Clamp
        // schob die Reihen zurück HINTER die Blase (iPhone: NH ist klein)
        const er0 = editor.getBoundingClientRect();
        const nr0 = net.getBoundingClientRect();
        const belowY = Math.min(er0.bottom - nr0.top + 28, NH - 96);
        const baseY = compact ? belowY : topRowY;
        G.chipShift = compact ? baseY - topRowY : 0;
        const rowGap = compact ? 46 : 36;
        rows.forEach((row, ri) => {
          if (!row.length) return;
          const wsum = row.reduce((a, i) => a + ws[i], 0) + gap * (row.length - 1);
          let x = (NW - wsum) / 2;
          row.forEach((i) => {
            G.chip[i] = { x: x + ws[i] / 2, y: baseY + ri * rowGap };
            x += ws[i] + gap;
          });
        });
        chipsBottom = topRowY + (rows[1].length ? rowGap : 0) + 20;
        gsap.set(tags.tokens, { x: NW * 0.5, y: Math.max(2, topRowY - 40) });
      }

      G.vecH = vecs[0].offsetHeight || 64;

      // Kompakt: Säulenzeile FEST an der Netz-Unterkante verankern
      // (mit Platz fürs „self-attention"-Label darunter) — die Matrix
      // ordnet sich dann DAZWISCHEN ein, statt in die Säulen zu laufen
      const vecY = compact ? NH - G.vecH / 2 - 28 : NH * 0.84;

      // Embedding-Matrix (Größe aus dem DOM, Position analytisch);
      // kompakt zwischen Chip-Reihen und Säulenzeile — wird es eng,
      // rückt sie nach oben (kurzer Kontakt mit den ohnehin gerade
      // abfliegenden Chips ist unkritischer als Dauerkontakt mit den
      // Säulen, die die ganze Phase stehen)
      if (mat) {
        const mw = mat.offsetWidth, mh = mat.offsetHeight;
        const mx = NW * 0.5;
        const my = compact
          ? Math.min(
              Math.max(NH * 0.47, chipsBottom + 26 + mh / 2),
              vecY - G.vecH / 2 - 10 - mh / 2)
          : NH * 0.47;
        gsap.set(mat, { x: mx, y: my });
        G.matIn = { x: mx, y: my - mh / 2 - 8 };
        G.matOut = { x: mx, y: my + mh / 2 + 8 };
        // Label kompakt LINKS NEBEN die Matrix (vertikal zentriert):
        // darunter tauchen die Zahlensäulen auf, darüber sitzen die
        // Token-IDs von Reihe 2 — beides lief sonst durch den Text
        if (compact) gsap.set(tags.embed, { x: mx - mw / 2 - 42, y: my - 7 });
        else gsap.set(tags.embed, { x: mx, y: my + mh / 2 + 14 });
      }
      for (let i = 0; i < N; i++) {
        G.vec[i] = { x: NW * (0.06 + 0.74 * (i / (N - 1))), y: vecY };
      }

      // FFN-Block
      G.ffn = {
        x: NW * 0.5, y: NH * 0.34,
        w: Math.min(NW * 0.52, 320), h: Math.min(NH * 0.42, 170),
      };
      ffnNodes.forEach((n) => {
        n.x = G.ffn.x - G.ffn.w / 2 + G.ffn.w * n.fx;
        n.y = G.ffn.y - G.ffn.h / 2 + G.ffn.h * n.fy;
      });
      gsap.set(tags.ffn, { x: G.ffn.x, y: G.ffn.y + G.ffn.h / 2 + 12 });
      gsap.set(layerchip, { x: G.ffn.x + G.ffn.w / 2, y: G.ffn.y - G.ffn.h / 2 - 26 });
      // kompakt: „self-attention" UNTER die Säulenzeile (der vec-Clamp
      // oben lässt dafür Platz), „autoregressiv" mit Luft DARÜBER —
      // beide liefen sonst durch die Blöcke
      const attY = compact ? vecY + G.vecH / 2 + 12 : Math.min(NH - 12, vecY + 44);
      const loopY = compact ? vecY - G.vecH / 2 - 24 : attY;
      gsap.set(tags.att, { x: NW * 0.4, y: attY });
      gsap.set(tags.loop, { x: NW * 0.8, y: loopY });

      // Karten (linke Kante, Mitte) in tf-lokalen Koordinaten,
      // aktuelle Tweens (x/y) herausgerechnet
      cards.forEach((card, j) => {
        const r = card.getBoundingClientRect();
        const cx = parseFloat(gsap.getProperty(card, 'x')) || 0;
        const cy = parseFloat(gsap.getProperty(card, 'y')) || 0;
        G.card[j] = { x: r.left - cx - trc.left, y: r.top + r.height / 2 - cy - trc.top };
      });

      // Startpunkt der Chips: Unterkante des Editors
      const er = editor.getBoundingClientRect();
      const ex = parseFloat(gsap.getProperty(editor, 'x')) || 0;
      const ey = parseFloat(gsap.getProperty(editor, 'y')) || 0;
      G.tokStart = {
        x: er.left + er.width / 2 - ex - nrc.left,
        y: er.bottom - ey - nrc.top + 8,
      };
    }

    /* ================= Zustand & Rendering =================
       seq: Sequenz da · att/attOut: Attention rein/raus · ffnA: Block
       sichtbar · fin: Einspeisung · ffn: Welle · lay: Layer-Zähler ·
       gen: 0→5, Bruchteil = Fortschritt der aktiven Karte */
    const S = { seq: 0, att: 0, attOut: 0, ffnA: 0, fin: 0, ffn: 0, lay: 0, gen: 0 };
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    const qBez = (a, c, b, t) => {
      const u = 1 - t;
      return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
    };
    const cBez = (a, c1, c2, b, t) => {
      const u = 1 - t;
      return {
        x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
        y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
      };
    };
    function strokeCurve(fn, t0, t1, steps) {
      ctx.beginPath();
      const n = steps || 22;
      for (let s = 0; s <= n; s++) {
        const p = fn(t0 + (t1 - t0) * (s / n));
        s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    }
    function glowDot(p, r, col, blur) {
      ctx.fillStyle = col;
      const isMobile = window.innerWidth <= 768 || ('ontouchstart' in window);
      ctx.shadowColor = col; ctx.shadowBlur = isMobile ? 0 : (blur == null ? 6 : blur);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    let lastLayer = -1;
    function render(t) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, TW, TH);
      const X = (p) => ({ x: NO.x + p.x, y: NO.y + p.y });
      const vp = G.vec.map((p) => X(p));
      const seqTop = (i) => ({ x: vp[i].x, y: vp[i].y - G.vecH / 2 - 5 });
      const shimmer = (ph) => 0.82 + 0.18 * Math.sin(t * 0.0016 + ph);

      /* Sequenz-Basislinie + angehängte generierte Tokens */
      if (S.seq > 0) {
        const done = Math.min(cards.length, Math.floor(S.gen + 1e-6));
        const endX = vp[N - 1].x + done * 13;
        ctx.strokeStyle = 'rgba(22,21,19,' + (0.12 * S.seq).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(vp[0].x, vp[0].y); ctx.lineTo(endX, vp[0].y); ctx.stroke();
        for (let k = 0; k < done; k++) {
          const gx = vp[N - 1].x + (k + 1) * 13;
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = 'rgba(37,99,235,.28)';
          ctx.strokeStyle = 'rgba(37,99,235,.55)';
          roundRect(gx - 3.5, vp[0].y - 14, 7, 28, 2);
          ctx.fill(); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      /* Self-Attention: Bögen in 3 Head-Farben, gestaffelt gezeichnet */
      if (S.att > 0 && S.attOut < 1) {
        const m = 1 - S.attOut;
        ARCS.forEach((arc, i) => {
          const p = clamp01((S.att - (i / ARCS.length) * 0.55) / 0.45);
          if (p <= 0) return;
          const a = seqTop(arc.a), b = seqTop(arc.b);
          const lift = 30 + Math.abs(b.x - a.x) * 0.18 + arc.h * 18;
          const c = { x: (a.x + b.x) / 2, y: Math.max(NO.y + 8, a.y - lift) };
          const col = HEADS[arc.h];
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.3;
          ctx.globalAlpha = (p < 1 ? 0.75 : 0.4) * m;
          strokeCurve((tt) => qBez(a, c, b, tt), 0, p);
          if (p > 0 && p < 1) {
            ctx.globalAlpha = 0.95 * m;
            glowDot(qBez(a, c, b, p), 2.4, col);
          }
          // die beteiligten Vektoren glühen, solange ihr Bogen aktiv ist
          const g = Math.sin(Math.PI * Math.min(p, 1)) * 0.45 * m;
          if (g > 0.02) {
            [a, b].forEach((pt) => {
              ctx.globalAlpha = g;
              glowDot({ x: pt.x, y: pt.y + 3 }, 3, col, 8);
            });
          }
          ctx.globalAlpha = 1;
        });
      }

      /* FFN-Block: Panel + Echo-Stapel, Einspeisung, Welle */
      if (S.ffnA > 0) {
        const A = S.ffnA;
        const F = G.ffn;
        const fx = NO.x + F.x, fy = NO.y + F.y;
        for (let k = 2; k >= 1; k--) {
          const ea = A * 0.3 * clamp01(S.lay * 3 - k * 0.9);
          if (ea <= 0) continue;
          ctx.globalAlpha = ea;
          ctx.strokeStyle = 'rgba(22,21,19,.4)';
          ctx.lineWidth = 1;
          roundRect(fx - F.w / 2 + k * 8, fy - F.h / 2 - k * 8, F.w, F.h, 12);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.globalAlpha = A;
        ctx.fillStyle = 'rgba(255,255,255,.94)';
        ctx.strokeStyle = 'rgba(22,21,19,.16)';
        ctx.lineWidth = 1;
        roundRect(fx - F.w / 2, fy - F.h / 2, F.w, F.h, 12);
        ctx.fill(); ctx.stroke();

        // Einspeisung: Pulse von den Vektoren hoch in den Block
        for (let i = 0; i < N; i++) {
          const p = clamp01(S.fin * 1.35 - i * 0.04);
          if (p <= 0 || p >= 1) continue;
          const a = seqTop(i);
          const b = { x: fx - F.w / 2 + F.w * (0.15 + 0.7 * (i / (N - 1))), y: fy + F.h / 2 };
          const c = { x: a.x, y: (a.y + b.y) / 2 + 24 };
          const col = HEADS[1];
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = 0.3 * A;
          strokeCurve((tt) => qBez(a, c, b, tt), Math.max(0, p - 0.2), p, 8);
          ctx.globalAlpha = 0.9 * A;
          glowDot(qBez(a, c, b, p), 2.2, col);
          ctx.globalAlpha = 1;
        }

        // Kanten + Welle (die Aktivierung läuft durch den Block)
        const dw = S.ffn * 2;
        ffnEdges.forEach((e) => {
          const prog = clamp01(dw - e.l);
          const ea = X({ x: e.a.x, y: e.a.y }), eb = X({ x: e.b.x, y: e.b.y });
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(22,21,19,' + ((0.05 + 0.08 * prog) * A).toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(ea.x, ea.y); ctx.lineTo(eb.x, eb.y); ctx.stroke();
          if (prog > 0.02 && prog < 0.98) {
            const pp = clamp01(prog + (e.ph - 0.5) * 0.12);
            const col = HEADS[Math.min(2, e.l + 1)];
            const lx = ea.x + (eb.x - ea.x) * pp, ly = ea.y + (eb.y - ea.y) * pp;
            const tx = ea.x + (eb.x - ea.x) * Math.max(0, pp - 0.18), ty = ea.y + (eb.y - ea.y) * Math.max(0, pp - 0.18);
            ctx.strokeStyle = col;
            ctx.globalAlpha = 0.35 * A;
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(lx, ly); ctx.stroke();
            ctx.globalAlpha = 0.9 * A;
            glowDot({ x: lx, y: ly }, 2, col, 8);
            ctx.globalAlpha = 1;
          }
        });
        ffnNodes.forEach((n) => {
          const act = n.l === 0 ? clamp01(S.fin * 1.35) : clamp01((dw - n.l + 0.3) / 0.3);
          const np = X({ x: n.x, y: n.y });
          const col = HEADS[Math.min(2, n.l)];
          ctx.globalAlpha = (0.14 + 0.86 * act * shimmer(n.ph)) * A;
          ctx.fillStyle = col;
          if (act > 0.35) {
            ctx.shadowColor = col;
            ctx.shadowBlur = (window.innerWidth <= 768 || ('ontouchstart' in window)) ? 0 : (5 * act);
          }
          ctx.beginPath(); ctx.arc(np.x, np.y, 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        });

        // Layer-Zähler
        const L = 1 + Math.round(S.lay * 11);
        if (L !== lastLayer) {
          lastLayer = L;
          layerchip.textContent = 'layer ' + String(L).padStart(2, '0') + '/12';
        }
      }

      /* Generierung: Puls FFN → Karte, dann autoregressiver Loop
         zurück ans Sequenz-Ende (der Kontext wächst um 1 Token) */
      if (S.gen > 0 && S.gen < cards.length) {
        const j = Math.floor(S.gen);
        const u = S.gen - j;
        const F = G.ffn;
        const from = { x: NO.x + F.x + F.w / 2, y: NO.y + F.y };
        const to = G.card[j] || { x: TW, y: TH / 2 };
        const c1 = { x: from.x + 46, y: from.y };
        const c2 = { x: to.x - 46, y: to.y };
        const pu = clamp01(u / 0.22);
        if (pu > 0 && pu < 1) {
          ctx.strokeStyle = HEADS[2];
          ctx.lineWidth = 1.3;
          ctx.globalAlpha = 0.35;
          strokeCurve((tt) => cBez(from, c1, c2, to, tt), Math.max(0, pu - 0.18), pu, 12);
          ctx.globalAlpha = 0.95;
          glowDot(cBez(from, c1, c2, to, pu), 2.6, HEADS[2]);
          ctx.globalAlpha = 1;
        }
        // Loop: Karte → Sequenz-Ende (gestrichelt, wie „zurückfüttern")
        const seqEnd = { x: vp[N - 1].x + (j + 1) * 13, y: vp[0].y };
        const lc = { x: (to.x + seqEnd.x) / 2, y: Math.max(to.y, seqEnd.y) + 56 };
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(37,99,235,.35)';
        ctx.lineWidth = 1;
        strokeCurve((tt) => qBez(to, lc, seqEnd, tt), 0, 1);
        ctx.setLineDash([]);
        const lu = clamp01((u - 0.55) / 0.4);
        if (lu > 0 && lu < 1) {
          glowDot(qBez(to, lc, seqEnd, lu), 2.6, HEADS[2]);
          if (lu > 0.9) {
            ctx.globalAlpha = ((lu - 0.9) / 0.1) * 0.6;
            ctx.strokeStyle = HEADS[2];
            ctx.beginPath(); ctx.arc(seqEnd.x, seqEnd.y, 12, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }
    }

    window.__tfRender = () => { measure(); render(performance.now()); }; // dev/testing hook
    window.__tfS = S; // dev/testing hook

    /* ================= Reduced Motion: das fertige Bild ================= */
    if (reduced) {
      typed.textContent = T1;
      ghost.textContent = T2;
      ghost.classList.add('accepted');
      if (caretAi) caretAi.style.display = 'none';
      if (hint) hint.style.display = 'none';
      ai.setAttribute('aria-hidden', 'false');
      Object.assign(S, { seq: 1, att: 1, attOut: 0, ffnA: 1, fin: 1, ffn: 1, lay: 1, gen: cards.length });
      gsap.set(cards, { opacity: 1 });
      gsap.set([tags.att, tags.ffn, tags.loop, layerchip], { opacity: 0.7 });
      const draw = () => {
        measure();
        vecs.forEach((v, i) => gsap.set(v, { x: G.vec[i].x, y: G.vec[i].y, opacity: 1 }));
        render(0);
      };
      requestAnimationFrame(draw);
      window.addEventListener('resize', draw);
      return;
    }

    /* ================= Vorbereitung + Mess-Hooks ================= */
    gsap.set(cards, { opacity: 0 });
    gsap.set(metas, { opacity: 0, y: 5 });
    fns.forEach((f) => { f.textContent = ''; });
    ScrollTrigger.addEventListener('refreshInit', measure);
    ScrollTrigger.addEventListener('refresh', measure);
    window.addEventListener('resize', measure, { passive: true });
    measure();

    /* rAF-Loop nur solange der Akt aktiv ist. Wichtig: NICHT über einen
       eigenen Trigger auf der Sektion gaten — dessen Range wird ohne den
       Pin-Spacer der Timeline berechnet (Ende bei „Sektionshöhe = 1
       Viewport"), die Schleife stirbt dann mitten im Akt und der Canvas
       friert leer ein. Stattdessen hängt der Loop am ScrollTrigger der
       Pin-Timeline selbst (onToggle unten in der Config).
       Ein Renderfehler darf die Kette nicht abreißen → try/catch. */
    let visible = false, raf = null;
    function frame(t) {
      try { render(t); } catch (e) {
        if (!window.__tfErr) { window.__tfErr = e; console.error('[P2C akt3 render]', e); }
      }
      raf = visible ? requestAnimationFrame(frame) : null;
    }

    /* ================= Timeline ================= */
    ai.setAttribute('aria-hidden', 'false');
    const st = { a: 0, b: 0 };
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: $('.akt3__pin', section), start: 'top top', end: () => END(8),
        pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true,
        onToggle: (self) => {
          visible = self.isActive;
          if (visible && !raf) raf = requestAnimationFrame(frame);
        },
      },
    });

    // Auftakt · das Stichwort eröffnet den Akt und macht Platz
    tl.fromTo(stich, { opacity: 0, y: 54, scale: 1.09 },
      { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' }, 0);
    tl.to(stich, { opacity: 0, y: -44, scale: 0.97, filter: 'blur(6px)', duration: 0.6, ease: 'power2.in' }, 1.5);

    // A · die Frage tippt sich, die Maschine vervollständigt (Ghost + Tab)
    const T0 = 2.1;
    tl.fromTo(editor, { opacity: 0, y: 40, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'power3.out' }, T0);
    tl.to(st, { a: T1.length, duration: 1.0, ease: 'none',
      onUpdate: () => { typed.textContent = T1.slice(0, Math.round(st.a)); } }, T0 + 0.25);
    tl.to(hint, { opacity: 1, duration: 0.25 }, T0 + 1.3);
    tl.to(st, { b: T2.length, duration: 1.1, ease: 'none',
      onUpdate: () => { ghost.textContent = T2.slice(0, Math.round(st.b)); } }, T0 + 1.35);
    tl.addLabel('accept', T0 + 2.65);
    tl.to(ghost, { color: '#2563eb', duration: 0.3 }, 'accept');
    tl.to(hint, { opacity: 0, duration: 0.3 }, 'accept');
    tl.set(caretAi, { display: 'none' }, 'accept+=0.15');
    tl.to(editor, { y: -8, scale: 0.985, duration: 0.4, ease: 'power2.inOut' }, 'accept+=0.25');

    // B · Tokenisierung: der Satz zerbricht in Chips (mit Token-IDs).
    // Jeder Chip startet an der Position SEINES Wortes in der getippten
    // Zeile (live per Range gemessen — beim Abflug ist der Satz komplett,
    // function-based fromTo wertet erst dann aus). Fallback: Editor-Kante.
    const FULL = T1 + T2;
    const tokRange = [];
    {
      let cur = 0;
      TOKENS.forEach((tok) => {
        const at = FULL.indexOf(tok.t, cur);
        tokRange.push(at < 0 || (at < T1.length && at + tok.t.length > T1.length) ? null : [at, at + tok.t.length]);
        if (at >= 0) cur = at + tok.t.length;
      });
    }
    function chipFrom(i) {
      const r = tokRange[i];
      if (!r) return G.tokStart;
      try {
        const inT1 = r[0] < T1.length;
        const span = inT1 ? typed : ghost;
        const off = inT1 ? r[0] : r[0] - T1.length;
        const node = span.firstChild;
        if (!node || node.length < off + (r[1] - r[0])) return G.tokStart;
        const range = document.createRange();
        range.setStart(node, off);
        range.setEnd(node, off + (r[1] - r[0]));
        const rc = range.getBoundingClientRect();
        if (!rc.width && !rc.height) return G.tokStart;
        const nr = net.getBoundingClientRect();
        return { x: rc.left + rc.width / 2 - nr.left, y: rc.top + rc.height / 2 - nr.top };
      } catch (_) { return G.tokStart; }
    }

    const TOK = T0 + 3.1;
    const TSTAG = 0.11; // pro Token: nacheinander lesbar abheben
    // Mobil bleibt die Blase für den WORTFLUG voll deckend sichtbar
    // (die Chips landen unter ihr — Overlay-CSS); jedes WORT der Zeile
    // verschwindet einzeln, wenn sein Chip abhebt (Twin aus Wort-Spans —
    // die getippte Zeile selbst besteht nur aus Textknoten). Danach
    // löst sich die Blase ganz auf und die Chips rücken an die
    // Netz-Oberkante (G.chipShift). Desktop: bewusst nur dimmen.
    const AI_COMPACT = window.matchMedia('(max-width: 720px)').matches;
    const markAi = $('.ai__mark', section);
    const aiLine = $('.ai__line', section);
    let twin = null; const twinTok = [];
    if (AI_COMPACT && aiLine) {
      twin = document.createElement('span');
      twin.className = 'ai__twin';
      const piece = (cls, text) => {
        const s = document.createElement('span');
        s.className = cls; s.textContent = text;
        twin.appendChild(s); return s;
      };
      piece('ai__mark', '›');
      const clsAt = (p) => (p < T1.length ? 'ai__typed' : 'ai__ghost accepted');
      const plain = (a, b) => {
        if (b <= a) return;
        const cut = Math.min(Math.max(a, T1.length), b);
        if (cut > a) piece(clsAt(a), FULL.slice(a, cut));
        if (b > cut) piece(clsAt(cut), FULL.slice(cut, b));
      };
      let cur = 0;
      TOKENS.forEach((tok, i) => {
        const r = tokRange[i];
        if (!r || r[0] < cur) return;
        plain(cur, r[0]);
        twinTok[i] = piece(clsAt(r[0]), FULL.slice(r[0], r[1]));
        cur = r[1];
      });
      plain(cur, FULL.length);
      aiLine.appendChild(twin);
    }
    if (!AI_COMPACT) {
      tl.to(promptEl, { opacity: 0.15, filter: 'blur(2px)', duration: 0.5 }, TOK + 0.15);
      tl.to(editor, { opacity: 0.45, duration: 0.5 }, TOK + 0.3);
    }
    if (twin) {
      // Zeile gegen den Wort-Span-Twin tauschen (unsichtbar, gleicher
      // Umbruch — Ranges der Originalzeile bleiben für chipFrom messbar)
      tl.set([markAi, promptEl], { autoAlpha: 0 }, TOK - 0.01);
      tl.set(twin, { autoAlpha: 1 }, TOK - 0.01);
    }
    chips.forEach((chip, i) => {
      tl.fromTo(chip,
        { x: () => chipFrom(i).x, y: () => chipFrom(i).y, opacity: 0, scale: 0.55 },
        { x: () => G.chip[i].x, y: () => G.chip[i].y, opacity: 1, scale: 1,
          duration: 0.55, ease: 'power2.inOut', immediateRender: false }, TOK + i * TSTAG);
      if (twin && twinTok[i]) {
        tl.to(twinTok[i], { opacity: 0, duration: 0.2 }, TOK + i * TSTAG + 0.1);
      }
    });
    tl.to(tags.tokens, { opacity: 0.8, duration: 0.3 }, TOK + 0.35);
    const FLY_END = TOK + N * TSTAG + 0.55;
    if (AI_COMPACT) {
      tl.to(editor, { autoAlpha: 0, y: -14, scale: 0.92, duration: 0.45 }, FLY_END);
      chips.forEach((chip, i) => {
        tl.to(chip, { y: () => G.chip[i].y - G.chipShift, duration: 0.45, ease: 'power2.inOut' },
          FLY_END + 0.15 + i * 0.02);
      });
    }

    // C · Embedding: jeder Chip schlägt seine Zeile in der Matrix nach
    //     und kommt als Zahlensäule (Vektor) unten wieder heraus
    const EMB = TOK + N * TSTAG + (AI_COMPACT ? 1.5 : 0.6);
    tl.fromTo(mat, { opacity: 0, scale: 0.85 },
      { opacity: 1, scale: 1, duration: 0.4, ease: 'power3.out', immediateRender: false }, EMB);
    tl.to(tags.embed, { opacity: 0.8, duration: 0.3 }, EMB + 0.1);
    const ES = 0.24;
    TOKENS.forEach((tok, i) => {
      const t0 = EMB + 0.35 + i * ES;
      tl.to(chips[i], { x: () => G.matIn.x, y: () => G.matIn.y, scale: 0.45, opacity: 0,
        duration: 0.3, ease: 'power1.in' }, t0);
      tl.fromTo(matRows[i], { backgroundColor: 'rgba(37,99,235,.2)' },
        { backgroundColor: 'rgba(37,99,235,0)', duration: 0.35, immediateRender: false }, t0 + 0.2);
      tl.fromTo(vecs[i],
        { x: () => G.matOut.x, y: () => G.matOut.y, opacity: 0, scale: 0.5 },
        { x: () => G.vec[i].x, y: () => G.vec[i].y, opacity: 1, scale: 1,
          duration: 0.35, ease: 'power1.inOut', immediateRender: false }, t0 + 0.28);
      tl.to(S, { seq: (i + 1) / N, duration: 0.2 }, t0 + 0.4);
    });

    // D · Self-Attention: Bögen zwischen den Vektoren (3 Heads)
    const ATT = EMB + 0.35 + N * ES + 0.5;
    tl.to(mat, { opacity: 0, scale: 0.9, duration: 0.35 }, ATT - 0.35);
    tl.to(tags.tokens, { opacity: 0, duration: 0.25 }, ATT - 0.35);
    tl.to(tags.embed, { opacity: 0, duration: 0.25 }, ATT - 0.3);
    tl.to(tags.att, { opacity: 0.8, duration: 0.3 }, ATT + 0.1);
    tl.fromTo(S, { att: 0 }, { att: 1, duration: 1.6, ease: 'none', immediateRender: false }, ATT);

    // E · Feed-Forward-Block: Einspeisung, Welle, Layer-Stapel ×12
    const FFN = ATT + 1.9;
    tl.fromTo(S, { attOut: 0 }, { attOut: 1, duration: 0.45, immediateRender: false }, FFN - 0.1);
    tl.to(tags.att, { opacity: 0, duration: 0.25 }, FFN - 0.1);
    tl.fromTo(S, { ffnA: 0 }, { ffnA: 1, duration: 0.4, immediateRender: false }, FFN);
    tl.to(tags.ffn, { opacity: 0.8, duration: 0.3 }, FFN + 0.15);
    tl.fromTo(S, { fin: 0 }, { fin: 1, duration: 0.6, ease: 'none', immediateRender: false }, FFN + 0.2);
    tl.fromTo(S, { ffn: 0 }, { ffn: 1, duration: 1.0, ease: 'none', immediateRender: false }, FFN + 0.7);
    tl.to(layerchip, { opacity: 1, duration: 0.25 }, FFN + 0.5);
    tl.fromTo(S, { lay: 0 }, { lay: 1, duration: 1.2, ease: 'none', immediateRender: false }, FFN + 0.6);

    // F · Generierung: Token-Puls → Karte, Kandidaten-Stapel entscheidet,
    //     der Titel tippt sich, die Karte verfestigt sich, Loop zurück
    const GEN = FFN + 2.1;
    const CARD_D = 0.9;
    tl.to(tags.loop, { opacity: 0.8, duration: 0.3 }, GEN + 0.4);
    tl.fromTo(S, { gen: 0 }, { gen: cards.length, duration: cards.length * CARD_D, ease: 'none', immediateRender: false }, GEN);
    cards.forEach((card, j) => {
      const g = GEN + j * CARD_D;
      tl.fromTo(card, { opacity: 0, x: 26 },
        { opacity: 0.45, x: 0, duration: 0.22, ease: 'power2.out', immediateRender: false }, g + 0.12);
      if (cands[j]) {
        tl.to(cands[j], { opacity: 1, duration: 0.12 }, g + 0.24);
        tl.fromTo($$('span', cands[j]), { opacity: 0, x: -6 },
          { opacity: 1, x: 0, duration: 0.15, stagger: 0.05, immediateRender: false }, g + 0.26);
        tl.to(cands[j], { opacity: 0, duration: 0.14 }, g + 0.64);
      }
      const cst = { n: 0 }, toks = CARD_TOKENS[j], fnEl = fns[j];
      tl.fromTo(cst, { n: 0 }, { n: toks.length, duration: 0.34, ease: 'none', immediateRender: false,
        onUpdate: () => { fnEl.textContent = toks.slice(0, Math.round(cst.n)).join(''); } }, g + 0.42);
      tl.to(card, { opacity: 1, duration: 0.15 }, g + 0.78);
      tl.fromTo(card, { borderColor: 'rgba(37,99,235,.6)' },
        { borderColor: 'rgba(22,21,19,.16)', duration: 0.3, immediateRender: false }, g + 0.78);
      tl.to(metas[j], { opacity: 1, y: 0, duration: 0.2 }, g + 0.8);
    });

    // Ende: der Akt bleibt auf dem fertigen Bild stehen (Karten + Modell)
    tl.to({}, { duration: 0.8 });

    window.__akt3TL = tl; // dev/testing hook
  });
})();
