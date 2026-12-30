/* =============================================================
   Plain2Code — „Die Übersetzungsmaschine"
   Choreography: Lenis smooth scroll + GSAP ScrollTrigger.
   Grammar of every act: Klartext → Buchstaben landen im Code →
   fertiges Ergebnis → Stichwort.
   ============================================================= */
(function () {
  'use strict';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document.documentElement;
  // Sprachfassung: / = de, /en/ = en — steuert alle JS-getippten Texte
  const LANG = doc.lang === 'en' ? 'en' : 'de';
  doc.classList.add('js');
  if (REDUCED) document.body.classList.add('reduced');

  // Reload startet oben: die Browser-Scroll-Wiederherstellung greift, bevor
  // die Pin-Abschnitte aufgebaut sind (Seite noch kurz) — man landet sonst
  // immer ganz unten.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* small helpers ------------------------------------------------ */
  const $  = (s, c = document) => {
    if (!s || typeof s !== 'string') return null;
    try {
      if (s.includes('#')) {
        const hash = s.slice(s.indexOf('#'));
        if (hash.length > 1) {
          const el = c.querySelector(hash);
          if (el) return el;
        }
      }
      return c.querySelector(s);
    } catch (_) {
      return null;
    }
  };
  const $$ = (s, c = document) => {
    try {
      return Array.from(c.querySelectorAll(s));
    } catch (_) {
      return [];
    }
  };

  // types text into an element character by character (returns a Promise)
  function typeInto(el, text, speed = 46) {
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        el.textContent = text.slice(0, i);
        if (i++ <= text.length) setTimeout(step, speed + Math.random() * 34);
        else resolve();
      };
      step();
    });
  }

  /* ============================================================
     1 · Smooth scrolling (Lenis) wired into GSAP's ticker
     ============================================================ */
  let lenis = null;
  if (!REDUCED && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, smoothTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    // Abwärts-Tempolimit: harte Wheel-Flicks lassen das Scroll-Ziel sonst
    // weit vorauseilen und ganze Akte rauschen durch. Gekappt wird nur der
    // VORSPRUNG nach unten (zurück nach oben bleibt frei); kleine Scrolls
    // spüren nichts. Touch scrollt nativ (smoothTouch aus) — dort greift
    // die System-Physik, nicht dieses Limit.
    gsap.ticker.add(() => {
      const cap = window.innerHeight * 0.55;
      if (lenis.targetScroll - lenis.animatedScroll > cap) {
        lenis.targetScroll = lenis.animatedScroll + cap;
      }
    });
    // Lenis misst die Seitenhöhe nur bei Init (html/body sind fix 100%
    // hoch, sein ResizeObserver feuert also nie nach) — die Pin-Spacer
    // aus ScrollTrigger.refresh() kämen sonst nie ins Limit und die
    // Seite klemmt am Ende des Vor-Boot-Layouts fest.
    ScrollTrigger.addEventListener('refresh', () => lenis.resize());
    window.__lenis = lenis; // dev/testing hook
  }

  function scrollTo(target) {
    if (lenis) lenis.scrollTo(target, { duration: 1.2 });
    else {
      const el = typeof target === 'string' ? $(target) : target;
      if (el) el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
    }
  }

  /* ============================================================
     2 · Boot after fonts are ready (SplitType needs final metrics)
     A registry lets the other act-files (acts.js, game.js) plug in.
     ============================================================ */
  const builders = [];
  const register = (fn) => builders.push(fn);

  // shared API for the additional scene files
  window.P2C = { reduced: REDUCED, lang: LANG, $, $$, typeInto, scrollTo, register };

  // core scenes (function declarations are hoisted)
  register(buildLangbar);
  register(buildNav);
  register(buildHero);
  register(buildAkt1);
  register(buildChrome);

  let booted = false;
  const boot = () => {
    if (booted) return;
    booted = true;
    builders.forEach((fn) => { try { fn(); } catch (e) { console.error('[P2C build]', e); } });
    // Die Szenen registrieren sich aus mehreren Dateien und damit nicht
    // zwingend in Dokument-Reihenfolge — ohne sort() berechnen sich die
    // Pin-Abstände falsch und Akte überlagern einander.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    // Die Builder haben ihre Startzustände synchron gesetzt (from-Tweens
    // rendern sofort) — erst jetzt darf die Seite sichtbar werden, sonst
    // blitzt der statische Zustand vor der Intro-Animation auf.
    doc.classList.remove('preboot');
  };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(boot);
    setTimeout(boot, 1500); // safety net if fonts hang
  } else {
    window.addEventListener('load', boot);
  }

  /* ============================================================
     2b · Sprachbanner — Erkennung ja, Umleitung nein (SEO-sauber):
     passt die Browsersprache nicht zur Seite und gibt es keine
     gemerkte Wahl, erscheint unten die dezente Wechsel-Pille.
     Klick auf „Wechseln" ODER „×" speichert die Wahl — danach
     übernehmen die Head-Scripts das automatische Weiterleiten.
     ============================================================ */
  function buildLangbar() {
    const bar = $('#langbar');
    if (!bar) return;
    const go = $('#langbarGo', bar);
    const close = $('#langbarClose', bar);
    let stored = null;
    try { stored = localStorage.getItem('portfolio-lang'); } catch (_) {}
    const browserDe = /^de/i.test(navigator.language || 'de');
    const wants = LANG === 'de' ? (!browserDe && !stored) : (browserDe && stored !== 'en');
    if (!wants) return;
    bar.hidden = false;
    // solange das Banner steht, weicht der Scrollcue (beide wohnen unten
    // mittig im Hero — Klasse steuert das CSS-seitig)
    document.body.classList.add('langbar-open');
    setTimeout(() => bar.classList.add('is-on'), 900);
    const dismiss = () => {
      bar.classList.remove('is-on');
      document.body.classList.remove('langbar-open');
      setTimeout(() => { bar.hidden = true; }, 500);
      if (lenis && lenis.off) lenis.off('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
    };
    const save = (v) => { try { localStorage.setItem('portfolio-lang', v); } catch (_) {} };
    if (go) go.addEventListener('click', () => save(LANG === 'de' ? 'en' : 'de'));
    if (close) close.addEventListener('click', () => {
      save(LANG); // „hier bleiben" ist auch eine Wahl — Banner nie wieder
      dismiss();
    });
    // Wegscrollen = fürs Erste entschieden: Banner gleitet weg, OHNE zu
    // speichern — beim nächsten Besuch fragt es erneut
    const onScroll = () => { if (Math.abs(window.scrollY) > 80) dismiss(); };
    if (lenis) lenis.on('scroll', onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ============================================================
     3 · STARTSEITE / HERO
     ============================================================ */
  function buildHero() {
    if (doc.dataset.heroBooted) return;
    doc.dataset.heroBooted = '1';

    const hero = $('#hero');
    const plain = $('.hero__plain');
    const code = $('.hero__code');
    const typed = $('.hero__typed');
    const sub = $('.hero__sub');
    const cue = $('.scrollcue');
    const caret = code ? code.querySelector('.caret') : null;
    const CODE_TXT = ' I put it into code.';

    // scroll cue → jump to Akt 1 (always available)
    cue.addEventListener('click', () => scrollTo('#akt4')); // erster Akt: Software

    // ---- Maskottchen-Intro: nur beim ersten, ungescrollten Laden (mit Motion).
    // Zeile 1 erscheint sofort; das Männchen läuft auf Höhe der //-Zeile und
    // „schreibt" nur diese Buchstabe für Buchstabe in seiner Spur. Der orange
    // Cursor blinkt von Anfang an. Danach Unterzeile + Scroll-Hinweis.
    const useMascot = window.MascotIntro && !REDUCED && (window.scrollY || 0) < 40 && hero;
    if (useMascot) {
      typed.textContent = CODE_TXT;
      const splitT = new SplitType(typed, { types: 'words, chars', tagName: 'span' });
      // "//" und Text werden beide erst enthüllt, wenn das Männchen vorbeiläuft
      const revealChars = [];
      if (tok) revealChars.push(tok);
      Array.prototype.push.apply(revealChars, splitT.chars || []);
      gsap.set(code, { opacity: 1 });
      gsap.set(plain, { opacity: 0 });           // Zeile 1 gleich sanft einblenden
      gsap.set(revealChars, { opacity: 0 });     // // + Antwort zunächst unsichtbar
      gsap.set([sub, cue], { opacity: 0 });
      // caret wird zur mitlaufenden Schreibmarke: absolut positioniert, blinkt
      if (caret) { caret.style.position = 'absolute'; caret.style.transform = 'translateY(-50%)'; }
      gsap.from('.mainnav', { y: -16, opacity: 0, duration: 0.9, ease: 'power3.out', delay: 0.1 });

      // Lauf erst starten, wenn die Schrift steht (sonst verrutschen die
      // gemessenen Buchstaben-Positionen beim Font-Swap)
      const startIntro = () => {
        gsap.to(plain, { opacity: 1, duration: 0.6, ease: 'power2.out' }); // Zeile 1 direkt da
        const hr = hero.getBoundingClientRect();
        const charX = revealChars.map((s) => { const r = s.getBoundingClientRect(); return r.left - hr.left + r.width / 2; });
        const charRight = revealChars.map((s) => { const r = s.getBoundingClientRect(); return r.right - hr.left; });
        const cr = code.getBoundingClientRect();
        const centerY = cr.top - hr.top + cr.height / 2;   // Laufhöhe = //-Zeile
        const textStart = revealChars.length ? (revealChars[0].getBoundingClientRect().left - hr.left) : 0;
        if (caret) { caret.style.top = centerY + 'px'; caret.style.left = textStart + 'px'; }
        let lastK = -1;
        const reveal = (mcx) => {
          for (let i = 0; i < revealChars.length; i++) {
            if (charX[i] <= mcx && revealChars[i].style.opacity !== '1') {
              revealChars[i].style.opacity = '1';
              revealChars[i].style.transition = 'opacity .18s ease';
              if (i > lastK) lastK = i;
            }
          }
          // Schreibmarke hinter das zuletzt enthüllte Zeichen
          if (caret) caret.style.left = (lastK >= 0 ? charRight[lastK] : textStart) + 'px';
        };
        window.MascotIntro({ hero, centerY, onFrame: reveal }).then(() => {
          revealChars.forEach((s) => { s.style.opacity = '1'; });
          // caret zurück in den Textfluss (sitzt am Zeilenende, reflowt bei Resize)
          if (caret) { caret.style.position = ''; caret.style.left = ''; caret.style.top = ''; caret.style.transform = ''; }
          gsap.to(sub, { opacity: 1, duration: 0.9, ease: 'power2.out' });
          gsap.to(cue, { opacity: 1, duration: 0.8, ease: 'power2.out' });
        });
      };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(startIntro);
      else startIntro();
      return;
    }

    // ---- Fallback: bisheriges Intro (Reduced-Motion oder Maskottchen nicht verfügbar)
    const split = new SplitType(plain, { types: 'words, chars', tagName: 'span' });

    if (REDUCED) {
      gsap.set(split.chars, { opacity: 1, y: 0 });
      gsap.set(code, { opacity: 1 });
      typed.textContent = CODE_TXT;
      gsap.set(cue, { opacity: 0.8 });
      return;
    }

    gsap.set(code, { opacity: 0 });
    gsap.set(cue, { opacity: 0 });

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.mainnav', { y: -16, opacity: 0, duration: 0.9 }, 0.15)
      .from(split.chars, {
        yPercent: 120,
        opacity: 0,
        rotateX: -85,
        transformOrigin: '50% 100% -12px',
        duration: 0.95,
        stagger: 0.02,
      }, 0.25)
      .to(code, { opacity: 1, duration: 0.5 }, '-=0.25')
      .add(() => {
        // machine answers
        typeInto(typed, CODE_TXT, 55).then(() => {
          if (sub) gsap.to(sub, { opacity: 1, duration: 0.9, ease: 'power2.out' });
          gsap.to(cue, { opacity: 1, duration: 0.8, ease: 'power2.out' });
        });
      }, '-=0.1');
  }

  /* ============================================================
     4 · AKT 1 — Website
     Kundennachricht → Buchstaben fliegen in den Editor und
     manifestieren sich im Code → Browser mit Video-Banner
     (Scroll scrubbt den Sonnenaufgang; die innere Website hellt
     stufenlos von Nacht auf Morgen auf) → innere Seite scrollt
     ============================================================ */
  function buildAkt1() {
    const akt1 = $('#akt1');
    if (!akt1) return;

    const chat = $('.chatmsg', akt1);
    const head = $('.chatmsg__head', akt1);
    const bubbleBg = $('.chatmsg__bubblebg', akt1);
    const bubble = $('.chatmsg__bubble', akt1);
    const state = $('.chatmsg__state', akt1);
    const reqText = $('.request__text', akt1);
    const caret = $('.request__caret', akt1);
    const editor = $('.editor', akt1);
    const codeEl = $('.code', editor);
    const stA = $('.st-a', editor);
    const stB = $('.st-b', editor);
    const browser = $('.browser', akt1);
    const site = $('.site', akt1);
    const siteBody = $('.site__body', akt1);
    const scroller = $('.site__scroll', akt1);
    const gallery = $('.site__gallery', akt1);
    const track = $('.hscroll__track', akt1);
    const hscroll = $('.hscroll', akt1);
    const cards = $$('.scard', akt1);                             // Projektkarten (3D-Cover-Flow)
    const pillLinks = $$('.site__pill .site__links span', akt1); // [Start, Projekte, Büro]
    const secBuero = $('.site__section', akt1);
    let video = $('.site__video', akt1); // let: wird bei Tab-Rückkehr neu erzeugt
    if (!reqText || !editor || !browser) return;

    const VIDEO_DUR = 10;   // Fallback, bis die Metadaten geladen sind
    // Sonnenaufgang: zwischen diesen Video-Sekunden hellt die innere
    // Website stufenlos von Nacht- auf Morgen-Theme auf
    const DAWN_FROM = 1.5, DAWN_TO = 7.5;
    // Dunkel→Hell-Paletten (müssen zu .site / .site--light in style.css passen)
    const THEME = {
      '--s-bg':       ['#20262c', '#f1ece3'],
      '--s-fg':       ['#eae6de', '#2c2721'],
      '--s-muted':    ['#98a0a8', '#8e8578'],
      '--s-line':     ['rgba(255,255,255,.11)', 'rgba(44,39,33,.14)'],
      '--s-card':     ['#272e35', '#faf6ee'],
      '--s-accent':   ['#e2a94e', '#b07a1c'],
      '--s-hero-fg':  ['#f1ede4', '#332b1f'],
      '--s-lamp':     ['#4a5057', '#f0b429'],
      '--s-lampglow': ['rgba(240,180,41,0)', 'rgba(240,180,41,.8)'],
      // Schatten wandern mit der Sonne: nachts weich/ambient, am Morgen
      // lang, warm und seitlich (tiefe Sonne). Formate müssen 1:1 zu den
      // Werten in .site / .site--light (style.css) passen.
      '--s-card-shadow':  ['0px 18px 44px -26px rgba(8,10,14,.62)', '-26px 34px 44px -26px rgba(122,92,40,.38)'],
      '--s-title-shadow': ['0px 0px 0px rgba(122,92,40,0)', '-12px 16px 22px rgba(122,92,40,.3)'],
    };
    const themeLerp = {};
    for (const k in THEME) themeLerp[k] = gsap.utils.interpolate(THEME[k][0], THEME[k][1]);

    video.muted = true;

    // split the customer's message into characters (they will fly later)
    const split = new SplitType(reqText, { types: 'words, chars', tagName: 'span' });
    const chars = split.chars;
    const words = $$('.word', reqText);

    if (REDUCED) {
      // static, legible version — the story without the motion (CSS reveals it)
      gsap.set(chars, { opacity: 1 });
      caret.classList.add('is-hidden');
      state.classList.add('is-on');
      gsap.set(chat, { opacity: 1 });
      ['.editor', '.browser'].forEach((s) => {
        const e = akt1.querySelector(s); if (e) e.setAttribute('aria-hidden', 'false');
      });
      site.classList.add('site--light'); // Endzustand: heller Morgen
      // Quelle sofort setzen (lazy lohnt hier nicht — es gibt keinen Scrub,
      // nur das stehende Endbild) und aufs Metadata-Seek warten
      const s0 = video.querySelector('source');
      if (s0 && !s0.getAttribute('src') && s0.dataset.src) {
        s0.src = s0.dataset.src;
        try { video.load(); } catch (_) {}
      }
      video.addEventListener('loadedmetadata', () => {
        try { video.currentTime = (video.duration || VIDEO_DUR) - 0.2; } catch (_) {}
      }, { once: true });
      return;
    }

    // aktuelle Scrub-Zeit des Videos — der Scroll steuert sie (Phase E).
    // site--scrub: JS treibt die Theme-Variablen, CSS-Transitions aus.
    const vSt = { t: 0 };
    site.classList.add('site--scrub');

    // applyVideo (Scrub + Theme) wird erst in Phase E gesetzt — Platzhalter,
    // damit die loadedmetadata-Kette schon vollständig steht.
    let applyVideo = () => {};

    // Nach loadedmetadata: kurz stumm anspielen/pausieren (erst dann rendert
    // Safari programmatische Seeks) und auf die aktuelle Scrub-Zeit zurück.
    const prime = () => {
      const rewind = () => {
        try { video.pause(); } catch (_) {}
        const dur = video.duration || VIDEO_DUR;
        try { video.currentTime = Math.min(Math.max(vSt.t, 0.001), dur - 0.05); } catch (_) {}
      };
      let pr;
      try { pr = video.play(); } catch (_) {}
      if (pr && pr.then) pr.then(rewind).catch(rewind); else rewind(); // rewind auch bei abgelehntem play()
    };
    // Selbstheilung bei Decode-Fehlern mitten im Scrollen (nicht Tab-Wechsel)
    let lastRevive = 0;
    const revive = () => {
      if (!videoWanted) return; // ohne Quelle gibt es nichts zu heilen
      const now = Date.now();
      if (now - lastRevive < 3000) return;
      lastRevive = now;
      try { video.load(); } catch (_) {}
    };
    // Verzögertes Laden: das <source> trägt nur data-src — ganz ohne src
    // lädt KEIN Browser (Safari zieht sonst trotz preload="metadata" die
    // vollen 2,5 MB beim Seitenstart). Erst wantVideo() setzt die Quelle,
    // wenn der Akt in Scroll-Nähe kommt (IO unten) oder die Scrub-Phase
    // das Video tatsächlich braucht (applyVideo).
    let videoWanted = false;
    const wantVideo = () => {
      if (videoWanted) return;
      videoWanted = true;
      const s = video.querySelector('source');
      if (s && !s.getAttribute('src') && s.dataset.src) s.src = s.dataset.src;
      if (video.readyState >= 1) { prime(); applyVideo(); }
      else { try { video.load(); } catch (_) {} } // onMeta übernimmt dann
    };
    const onMeta = () => { if (!videoWanted) return; prime(); applyVideo(); };
    // Handler an das AKTUELLE Element hängen — auch nach dem Neuaufbau
    function armVideo() {
      video.muted = true;
      video.addEventListener('loadedmetadata', onMeta);
      video.addEventListener('error', revive);
    }
    armVideo();
    const armVideoIO = () => {
      if (!('IntersectionObserver' in window)) { wantVideo(); return; }
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); wantVideo(); }
      }, { rootMargin: '300% 0px 300% 0px' }); // ~3 Viewports Vorlauf
      io.observe(akt1);
    };
    // Erst NACH dem ersten ScrollTrigger.refresh beobachten: vorher fehlen
    // die Pin-Spacer, der Akt liegt scheinbar in Startnähe und der Observer
    // würde sofort feuern (Video lüde doch wieder beim Seitenstart).
    if (window.ScrollTrigger) {
      const onceRefreshed = () => { ScrollTrigger.removeEventListener('refresh', onceRefreshed); armVideoIO(); };
      ScrollTrigger.addEventListener('refresh', onceRefreshed);
    } else {
      armVideoIO();
    }

    // Tab-/App-Wechsel (z. B. zu VSCode und zurück): Safari suspendiert das
    // Video-Element und lässt es eingefroren stehen. Selbst video.load() auf
    // DEMSELBEN Element holt die Compositing-Schicht nicht zurück — nur ein
    // frisches Element hilft (genau das tut ein Seiten-Reload). rebuild()
    // klont das Element, ersetzt es im DOM und primed neu. slept sorgt dafür,
    // dass nur nach echtem Verlassen neu gebaut wird (nicht bei jedem Klick),
    // rebuilding verhindert Doppelaufbau, wenn mehrere Events zugleich feuern.
    let slept = false, rebuilding = false;
    const rebuild = () => {
      if (document.hidden || !slept || rebuilding) return;
      slept = false; rebuilding = true;
      const fresh = video.cloneNode(true); // kopiert das <source>
      video.replaceWith(fresh);
      video = fresh;
      video.addEventListener('loadedmetadata', () => { rebuilding = false; }, { once: true });
      armVideo();
      if (videoWanted) {
        try { video.load(); } catch (_) { rebuilding = false; }
      } else {
        rebuilding = false; // noch keine Quelle — lädt erst mit wantVideo()
      }
    };
    document.addEventListener('visibilitychange', () => { document.hidden ? (slept = true) : rebuild(); });
    window.addEventListener('blur', () => { slept = true; });
    window.addEventListener('focus', rebuild);     // Fenster-/App-Wechsel
    window.addEventListener('pageshow', rebuild);  // Zurück aus dem bfcache

    /* ---- Landeziele: wo im Code manifestiert sich welcher Buchstabe? ----
       „Dax" und „Platform" landen 1:1 in `dax.build` / `const platform`
       (im HTML als .land-word markiert); die übrigen Buchstaben suchen
       sich zufällig ein gleiches Zeichen irgendwo im Code. */
    const targetOf = new Map(); // Quell-Char-Element → Ziel-Span im Code
    const daxChars = [], platformChars = [];

    const landWordSpans = {};
    $$('.land-word', codeEl).forEach((w) => {
      const letters = w.textContent.split('');
      w.textContent = '';
      landWordSpans[w.dataset.word] = letters.map((c) => {
        const s = document.createElement('span');
        s.className = 'landc'; s.textContent = c; s.style.opacity = '0';
        w.appendChild(s);
        return s;
      });
    });
    const isLetter = (c) => /[a-zäöüß]/i.test(c);
    const assignWord = (label, bucket) => {
      const w = words.find((x) => x.textContent.replace(/[^a-zäöüß]/gi, '').toLowerCase() === label);
      const spans = landWordSpans[label];
      if (!w || !spans) return;
      const wchars = $$('.char', w).filter((c) => isLetter(c.textContent));
      spans.forEach((s, i) => {
        if (wchars[i]) { targetOf.set(wchars[i], s); bucket.push(wchars[i]); }
      });
    };
    assignWord('dax', daxChars);
    assignWord('jusi', daxChars);
    assignWord('platform', platformChars);
    assignWord('website', platformChars);

    // Kandidaten: jedes Buchstaben-Zeichen im Code (außer Kommentaren
    // und den bereits vergebenen .land-word-Zielen)
    const candidates = [];
    (function walk(n) {
      for (const child of Array.from(n.childNodes)) {
        if (child.nodeType === 3) {
          const t = child.nodeValue;
          for (let i = 0; i < t.length; i++) {
            if (isLetter(t[i])) candidates.push({ node: child, idx: i, ch: t[i].toLowerCase() });
          }
        } else if (child.nodeType === 1 &&
                   !child.classList.contains('tok-comment') &&
                   !child.classList.contains('land-word')) {
          walk(child);
        }
      }
    })(codeEl);

    const used = new Set();
    const picked = [];
    chars.filter((c) => !targetOf.has(c) && isLetter(c.textContent)).forEach((c) => {
      const pool = candidates.filter((k) => k.ch === c.textContent.toLowerCase() && !used.has(k));
      if (!pool.length) return;
      const k = pool[(Math.random() * pool.length) | 0];
      used.add(k);
      picked.push({ char: c, cand: k });
    });
    // Ziel-Zeichen in Spans einwickeln — pro Textknoten von hinten nach
    // vorn, damit die gemerkten Indizes gültig bleiben
    const byNode = new Map();
    picked.forEach((p) => {
      const a = byNode.get(p.cand.node) || [];
      a.push(p); byNode.set(p.cand.node, a);
    });
    byNode.forEach((arr) => {
      arr.sort((a, b) => b.cand.idx - a.cand.idx);
      arr.forEach((p) => {
        const r = document.createRange();
        r.setStart(p.cand.node, p.cand.idx);
        r.setEnd(p.cand.node, p.cand.idx + 1);
        const s = document.createElement('span');
        s.className = 'landc'; s.style.opacity = '0';
        try { r.surroundContents(s); targetOf.set(p.char, s); } catch (_) {}
      });
    });

    /* ---- Messen: Flugvektor pro Buchstabe (Quelle → Ziel im Code) ---- */
    const flyMap = new Map();
    function measure() {
      targetOf.forEach((span, char) => {
        const cr = char.getBoundingClientRect();
        const tr = span.getBoundingClientRect();
        // aktuelle Transforms der Quelle herausrechnen (Refresh mitten im Pin)
        const tx = parseFloat(gsap.getProperty(char, 'x')) || 0;
        const ty = parseFloat(gsap.getProperty(char, 'y')) || 0;
        const sx = parseFloat(gsap.getProperty(char, 'scaleX')) || 1;
        const rot = parseFloat(gsap.getProperty(char, 'rotation')) || 0;
        const cx = cr.left + cr.width / 2 - tx;
        const cy = cr.top + cr.height / 2 - ty;
        const prev = flyMap.get(char);
        const scale = (rot === 0)
          ? (tr.height / Math.max(1, cr.height / sx))
          : (prev ? prev.scale : 0.3);
        flyMap.set(char, {
          dx: tr.left + tr.width / 2 - cx,
          dy: tr.top + tr.height / 2 - cy,
          scale,
          color: prev ? prev.color : getComputedStyle(span).color,
        });
      });
    }
    ScrollTrigger.addEventListener('refreshInit', measure);

    /* ---- typewriter: die Nachricht tippt sich beim Reinscrollen ---- */
    let killType = false;
    gsap.set(chars, { opacity: 0 });
    gsap.set(chat, { opacity: 0 });
    caret.classList.add('is-hidden');

    function placeCaret(ch) {
      const br = bubble.getBoundingClientRect();
      const r = ch.getBoundingClientRect();
      gsap.set(caret, { x: r.right - br.left, y: r.top - br.top, height: r.height });
    }
    function revealAll() {
      killType = true;
      state.style.transition = 'none';
      gsap.set(chat, { opacity: 1, y: 0, scale: 1, overwrite: true });
      gsap.set(chars, { opacity: 1 });
      caret.classList.add('is-hidden');
      state.classList.add('is-on');
    }
    function typeRequest() {
      caret.classList.remove('is-hidden');
      if (chars[0]) placeCaret(chars[0]);
      let i = 0;
      const step = () => {
        if (killType) return;
        const ch = chars[i];
        if (!ch) {
          caret.classList.add('is-hidden');
          state.classList.add('is-on'); // ✓✓ gelesen
          return;
        }
        ch.style.opacity = '1';
        placeCaret(ch);
        i++;
        setTimeout(step, 34 + Math.random() * 30);
      };
      step();
    }

    const stich1 = $('.stichwort--akt1', akt1);

    // Nachricht ploppt auf und tippt sich, sobald der Akt in Sicht kommt.
    // Das Auftakt-Stichwort läuft davor in der Pin-Timeline (S0-Versatz) — die
    // Nachricht erscheint erst, wenn das Stichwort ausgeblendet ist.
    const CHAT_AT = 68; // % — greift nur, wenn kein Stichwort davor läuft
    let chatShown = false;
    const showChat = () => {
      if (chatShown || killType) return;
      chatShown = true;
      gsap.fromTo(chat, { opacity: 0, y: 26, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'power3.out' });
      typeRequest();
    };
    if (!stich1) {
      ScrollTrigger.create({ trigger: '#akt1', start: 'top ' + CHAT_AT + '%', once: true, onEnter: showChat });
    }

    /* ---- master timeline: pinned, scrubbed ---- */
    [editor, browser].forEach((el) => el.setAttribute('aria-hidden', 'false'));

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: '.akt1__pin',
        start: 'top top',
        end: () => '+=' + Math.round(window.innerHeight * 10),
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: () => { updateActiveLink(); updateCards3D(); updateGalleryTL(); }, // Pill-Link + 3D-Galerie + Zeitstrahl folgen dem Scroll
        // kein onEnter-revealAll mehr: der Chat wird jetzt in der Timeline
        // (nach dem Stichwort) eingeblendet, sonst würde er das Stichwort
        // bei Progress 0 sofort überschreiben.
      },
    });

    // Der aktive Menüpunkt der inneren Website folgt der Scrollposition:
    // Start (Hero) → Projekte (Galerie) → Büro. Ohne das bliebe „Start"
    // dauerhaft markiert, obwohl man längst weitergescrollt ist.
    function updateActiveLink() {
      if (!pillLinks || !pillLinks.length || !scroller || !siteBody) return;
      const y = parseFloat(gsap.getProperty(scroller, 'y')) || 0;
      const line = -y + siteBody.clientHeight * 0.5; // Bezug: Mitte des Innenfensters
      const marks = [0];                              // Start (Hero)
      if (gallery) marks.push(gallery.offsetTop);     // Projekte
      if (secBuero) marks.push(secBuero.offsetTop);   // Büro
      let idx = 0;
      for (let i = 0; i < marks.length; i++) if (marks[i] <= line) idx = i;
      pillLinks.forEach((s, i) => s.classList.toggle('on', i === idx));
    }

    // 3D-Cover-Flow der Projektkarten: je weiter eine Karte vom Zentrum der
    // Galerie entfernt ist, desto stärker kippt sie weg und wird kleiner; das
    // Bild parallaxt leicht im Rahmen. Läuft live über onUpdate der Timeline.
    function updateCards3D() {
      if (!cards || !cards.length || !hscroll) return;
      const vr = hscroll.getBoundingClientRect();
      if (!vr.width) return;
      // Guard über clientWidth (Layout-px): mobil ist der Browser per zoom
      // verkleinert — die Rect-Breite wäre klein, obwohl das Layout die
      // volle Desktop-Breite hat und der Cover-Flow gewollt ist.
      if (hscroll.clientWidth < 560) {   // Cover-Flow braucht Breite: auf schmalen Screens flach lassen
        for (const card of cards) {
          if (!card.style.transform) continue;
          card.style.transform = ''; card.style.zIndex = '';
          const im = card.querySelector('.scard__img'); if (im) im.style.backgroundPositionX = '';
        }
        return;
      }
      const vc = vr.left + vr.width / 2;
      for (const card of cards) {
        const cr = card.getBoundingClientRect();
        let d = (cr.left + cr.width / 2 - vc) / vr.width;   // Abstand vom Zentrum (~ -1 … 1)
        if (d < -1.6) d = -1.6; else if (d > 1.6) d = 1.6;
        const ry = -d * 52;                                 // Drehung um die Y-Achse
        const sc = 1 - Math.min(Math.abs(d) * 0.32, 0.5);   // Randkarten deutlich kleiner
        const tz = -Math.abs(d) * 210;                      // und weiter nach hinten
        card.style.transform = 'translateZ(' + tz.toFixed(1) + 'px) rotateY(' + ry.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
        card.style.zIndex = String(100 - Math.round(Math.abs(d) * 50));
        const img = card.querySelector('.scard__img');
        if (img) img.style.backgroundPositionX = (50 + d * 22).toFixed(1) + '%';
      }
    }

    // Zeitstrahl-Lineal unter der Galerie: Füllstand, Index („02 / 05")
    // und aktive Jahresmarke folgen dem horizontalen Track-Scroll.
    const gtlIdx = $('.gtl__idx', akt1);
    const gtlFill = $('.gtl__fill', akt1);
    const gtlTicks = $$('.gtl__tick', akt1);
    function updateGalleryTL() {
      if (!gtlFill || !track || !hscroll) return;
      const over = Math.max(0, track.scrollWidth - hscroll.clientWidth);
      const x = -(parseFloat(gsap.getProperty(track, 'x')) || 0);
      const p = over ? Math.min(1, Math.max(0, x / over)) : 0;
      gtlFill.style.width = (p * 100).toFixed(2) + '%';
      const n = gtlTicks.length;
      if (!n) return;
      const idx = Math.min(n - 1, Math.round(p * (n - 1)));
      if (gtlIdx) gtlIdx.textContent = String(idx + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
      gtlTicks.forEach((t, i) => t.classList.toggle('on', i === idx));
    }

    // AUFTAKT · das Stichwort „Dein Auftritt im Netz." eröffnet den Akt und
    // blendet in die Kundennachricht über. S0 = Versatz, um den alles
    // Folgende nach hinten rückt.
    const S0 = 2.35;
    if (stich1) {
      tl.fromTo(stich1, { opacity: 0, y: 44, scale: 1.09 },
        { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'power3.out' }, 0);
      tl.to(stich1, { opacity: 0, y: -40, scale: 0.97, filter: 'blur(6px)', duration: 0.55, ease: 'power2.in' }, 1.1);
      // Chat blendet NUR per Opacity ein (keine y/scale-Transform): sonst
      // stünde er beim Messen (Refresh @ Progress 0) verschoben da und die
      // Buchstaben flögen aus falschen Positionen. Reversibel beim Zurück.
      tl.fromTo(chat, { opacity: 0 }, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 1.5);
      caret.classList.add('is-hidden');
      tl.add(() => state.classList.add('is-on'), 2.1);
    }

    // Baseline: die Nachricht ist komplett sichtbar (Buchstaben stehen bereit
    // zum Abflug). Reversibel — beim Zurückscrollen verschwinden sie wieder.
    tl.set(chars, { opacity: 1 }, 1.7);

    // PHASE A · zuerst zerfällt die Nachricht: die Hülle löst sich auf,
    // die Buchstaben heben ab und taumeln durch die Luft …
    tl.to([head, bubbleBg, state], {
      opacity: 0, y: -18, filter: 'blur(7px)', duration: 0.45, ease: 'power2.in',
    }, S0 + 0.05);

    // Reihenfolge der Landungen: „Füller" zuerst (nach Code-Zeile sortiert,
    // damit keine Zeile getroffen wird, die noch nicht sichtbar ist),
    // dann jusi, zuletzt website.
    const FLY = S0 + 0.3;
    const lnOf = (c) => {
      const ln = targetOf.get(c).closest('.ln');
      return ln ? parseInt(ln.dataset.ln, 10) : 99;
    };
    const genericOrder = picked.map((p) => p.char)
      .sort(() => Math.random() - 0.5)
      .sort((a, b) => lnOf(a) - lnOf(b)); // stabil: zeilenweise, innen zufällig
    const flyOrder = [...genericOrder, ...daxChars, ...platformChars];
    const f = (c) => flyMap.get(c) || { dx: 0, dy: 0, scale: 0.3, color: '' };

    flyOrder.forEach((c, i) => {
      const t0 = FLY + i * 0.045;
      const j = {
        mx: gsap.utils.random(0.3, 0.6),
        my: gsap.utils.random(0.35, 0.6),
        lift: gsap.utils.random(50, 130),
        rot: gsap.utils.random(-190, 190),
        rot2: gsap.utils.random(-16, 16),
      };
      // Abheben & Taumeln …
      tl.to(c, {
        x: () => f(c).dx * j.mx,
        y: () => f(c).dy * j.my - j.lift,
        rotation: j.rot,
        scale: () => 1 - (1 - f(c).scale) * 0.55,
        color: '#2563eb',
        duration: 0.85, ease: 'power1.in',
      }, t0);
      // … Sturzflug exakt auf die Zielposition …
      tl.to(c, {
        x: () => f(c).dx,
        y: () => f(c).dy,
        rotation: j.rot2,
        scale: () => f(c).scale,
        duration: 0.5, ease: 'power2.in',
      }, t0 + 0.85);
      // … Aufprall: der fliegende Buchstabe wird zum Code-Zeichen (Blitz)
      const span = targetOf.get(c);
      tl.set(c, { autoAlpha: 0 }, t0 + 1.35);
      tl.set(span, { opacity: 1, color: '#2563eb', textShadow: '0 0 12px rgba(37,99,235,.5)' }, t0 + 1.35);
      tl.to(span, {
        color: () => f(c).color,
        textShadow: '0 0 0 rgba(37,99,235,0)',
        duration: 0.5, ease: 'power2.out',
      }, t0 + 1.38);
    });

    // Buchstaben ohne Ziel (Satzzeichen, ö, …) fallen und verglühen
    chars.filter((c) => !targetOf.has(c)).forEach((c) => {
      tl.to(c, {
        y: () => window.innerHeight * 0.85,
        x: gsap.utils.random(-170, 170),
        rotationZ: gsap.utils.random(-260, 260),
        rotationX: gsap.utils.random(-320, 320),
        rotationY: gsap.utils.random(-200, 200),
        opacity: 0,
        duration: 1.1, ease: 'power1.in',
      }, FLY + Math.random() * 0.5);
    });

    // PHASE B · … erst jetzt fährt der Editor unter den fliegenden
    // Buchstaben ein, die Zeilen tippen sich, die Buchstaben landen
    tl.fromTo(editor,
      { opacity: 0, y: 70, scale: 0.94, filter: 'blur(9px)' },
      { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.75, ease: 'power3.out' }, S0 + 0.85);
    tl.fromTo($$('.ln', editor),
      { opacity: 0, xPercent: -3, filter: 'blur(4px)' },
      { opacity: 1, xPercent: 0, filter: 'blur(0px)', duration: 0.4, stagger: 0.07, ease: 'power2.out' }, S0 + 1.0);

    // PHASE C · kompiliert: Status springt auf „live", der Editor glüht kurz
    tl.addLabel('compile', S0 + 3.3);
    tl.to(stA, { opacity: 0, duration: 0.25 }, 'compile');
    tl.to(stB, { opacity: 1, duration: 0.25 }, 'compile+=0.05');
    // Basis-Schatten passend zur Breite: mobil ist der Editor-Wurf per CSS
    // kurz — ein hartkodierter Desktop-Wert bliebe nach dem Puls dauerhaft
    // inline stehen und würde an der Pin-Kante gekappt (Schattenrand).
    // Funktionswerte: GSAP wertet sie erst beim ersten Rendern aus.
    const edCompact = () => window.matchMedia('(max-width: 720px)').matches;
    const edBase = () => (edCompact()
      ? '0 10px 26px -18px rgba(22,21,19,.26)'
      : '0 30px 80px -36px rgba(22,21,19,.28)');
    tl.fromTo(editor,
      { boxShadow: () => edBase() + ', 0 0 0 0 rgba(37,99,235,0)' },
      { boxShadow: () => edBase() + (edCompact()
          ? ', 0 0 22px -6px rgba(37,99,235,.45)'
          : ', 0 0 44px -8px rgba(37,99,235,.45)'),
        duration: 0.25, yoyo: true, repeat: 1 }, 'compile');

    // PHASE D · der Code wird zur Website: Browser mit Menüleiste + Video
    tl.to(editor, { opacity: 0, y: -46, scale: 0.98, filter: 'blur(12px)', duration: 0.55, ease: 'power2.in' }, 'compile+=0.35');
    tl.fromTo(browser,
      { opacity: 0, y: 90, scale: 0.95, filter: 'blur(9px)' },
      { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.8, ease: 'power3.out' }, 'compile+=0.55');

    // PHASE D.2 · Montage bei Nacht: der Browser öffnet auf dem Bauplan
    // (Blueprint-Raster + gestrichelte Umrisse), die URL tippt sich, dann
    // fliegen die Bauteile an ihre Plätze — Fassaden-Platte, Hero-Text,
    // Pill als Dach, Galerie-Kopf, zuletzt werden die Projektbilder in
    // ihre Rahmen gehängt. Maß-Tags haken die Teile ab; wenn alles sitzt,
    // verschwindet der Bauplan und die fertige Nacht-Seite wartet auf die
    // Sonne (Phase E).
    const urlEl = $('.browser__urltext', akt1);
    const xgrid = $('.site__xgrid', akt1);
    const xtitle = $('.site__xtitle', akt1);
    const slab = $('.site__heroslab', akt1);
    const heroCopy = $('.site__hero-copy', akt1);
    const sitePill = $('.site__pill', akt1);
    const gHead = $('.site__gallery-head', akt1);
    const tag01 = $('.site__hero .site__xtag', akt1);
    const tag02 = $('.site__gallery .site__xtag', akt1);
    const imgs = cards.map((c) => c.querySelector('.scard__img')).filter(Boolean);

    if (urlEl) {
      const urlFull = urlEl.textContent;
      const urlSt = { n: 0 };
      tl.fromTo(urlSt, { n: 0 }, {
        n: urlFull.length, duration: 0.45, ease: 'none', immediateRender: false,
        onUpdate: () => { urlEl.textContent = urlFull.slice(0, Math.round(urlSt.n)); },
      }, 'compile+=0.6');
    }

    if (slab && xgrid) {
      // --mt treibt die Bauplan-Umrisse (CSS), dadurch voll reversierbar
      const mtSt = { v: 0 };
      const applyMT = () => site.style.setProperty('--mt', mtSt.v.toFixed(3));

      // Startzustände kurz bevor der Browser sichtbar wird (sets sind
      // reversibel — beim Zurückscrubben steht wieder alles an Ort)
      tl.set(slab, { opacity: 0, y: -34, scale: 1.05 }, 'compile+=0.5');
      tl.set(heroCopy, { opacity: 0, y: 16 }, 'compile+=0.5');
      tl.set(sitePill, { opacity: 0, y: -46 }, 'compile+=0.5');
      tl.set(gHead, { opacity: 0, x: -14 }, 'compile+=0.5');
      tl.set(cards, { opacity: 0 }, 'compile+=0.5');
      tl.set(imgs, { opacity: 0, yPercent: -34, scale: 1.06 }, 'compile+=0.5');
      tl.set([tag01, tag02], { scale: 0.7, y: 6 }, 'compile+=0.5');

      // Bauplan an
      tl.to(xgrid, { opacity: 0.85, duration: 0.3 }, 'compile+=0.6');
      tl.to(mtSt, { v: 1, duration: 0.3, onUpdate: applyMT }, 'compile+=0.6');
      tl.fromTo(xtitle, { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.35, immediateRender: false }, 'compile+=0.65');

      // Bauteile einfliegen: Fassade → Texte → Dach (Pill) → Galerie
      tl.to(slab, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.3)' }, 'compile+=0.95');
      tl.to(heroCopy, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 'compile+=1.25');
      tl.to(tag01, { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: 'back.out(2)' }, 'compile+=1.42');
      tl.to(sitePill, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.4)' }, 'compile+=1.4');
      tl.to(gHead, { opacity: 1, x: 0, duration: 0.4, ease: 'power2.out' }, 'compile+=1.55');
      tl.to(tag02, { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: 'back.out(2)' }, 'compile+=1.62');
      // Projektbilder werden nacheinander in ihre Rahmen gehängt — die
      // Rahmen (Karten) faden nur, deren transform gehört dem Cover-Flow
      cards.forEach((c, i) => {
        tl.to(c, { opacity: 1, duration: 0.3 }, 'compile+=' + (1.6 + i * 0.12));
      });
      imgs.forEach((im, i) => {
        tl.to(im, { opacity: 1, yPercent: 0, scale: 1, duration: 0.5, ease: 'back.out(1.2)' }, 'compile+=' + (1.68 + i * 0.12));
      });

      // Bauplan aus: Tags, Umrisse, Raster, Chip
      tl.to([tag01, tag02], { opacity: 0, duration: 0.3 }, 'compile+=2.5');
      tl.to(mtSt, { v: 0, duration: 0.35, onUpdate: applyMT }, 'compile+=2.55');
      tl.to(xgrid, { opacity: 0, duration: 0.35 }, 'compile+=2.6');
      tl.to(xtitle, { opacity: 0, y: -6, duration: 0.3 }, 'compile+=2.6');
    }

    // PHASE E · Scroll scrubbt das Video; mit dem Sonnenaufgang hellt
    // die innere Website stufenlos auf (Theme-Variablen interpoliert)
    tl.addLabel('scrub', S0 + 6.45);
    // Zuweisung an den in der Video-Sektion deklarierten Platzhalter (onMeta
    // ruft applyVideo bei jedem loadedmetadata mit auf — kein eigener Listener)
    applyVideo = () => {
      // Sicherheitsnetz: wer WIRKLICH scrubbt (t>0), braucht die Daten jetzt.
      // Nicht bedingungslos: beim Timeline-Aufbau im Boot rendert GSAP diese
      // Tween einmal mit t=0 — das darf das Laden nicht auslösen.
      if (vSt.t > 0.001) wantVideo();
      if (video.readyState === 0) revive(); // Element wurde entladen
      const dur = video.duration || VIDEO_DUR;
      const t = Math.max(0, Math.min(vSt.t, dur - 0.05));
      if (video.readyState >= 1 && Math.abs(video.currentTime - t) > 0.02) {
        try { video.currentTime = t; } catch (_) {}
      }
      const day = Math.max(0, Math.min(1, (vSt.t - DAWN_FROM) / (DAWN_TO - DAWN_FROM)));
      for (const k in themeLerp) site.style.setProperty(k, themeLerp[k](day));
    };
    // fromTo statt to: bei invalidateOnRefresh würde ein Refresh mitten im
    // Pin sonst den Startwert vom aktuellen Stand neu aufzeichnen (Start =
    // Ende → Video steht für immer still)
    tl.fromTo(vSt, { t: 0 },
      { t: VIDEO_DUR, duration: 2.8, ease: 'none', onUpdate: applyVideo, immediateRender: false }, 'scrub');

    // PHASE F · die innere Website scrollt (Pill bleibt schweben). Die
    // Galerie dockt oben an (F1), scrollt die Karten dann horizontal
    // durch (F2, „sticky"-Gefühl: vertikal hält, horizontal läuft) und
    // gibt danach den Footer frei (F3).
    // Galerie füllt beim Andocken einen Viewport → Höhe = Body-Höhe.
    function sizeSite() { if (gallery && siteBody) gallery.style.minHeight = siteBody.clientHeight + 'px'; }
    ScrollTrigger.addEventListener('refreshInit', sizeSite);
    sizeSite();

    // Produkt-Shot auf ALLEN Breiten: der Browser rendert fest im
    // 1020×660-Desktop-Layout, der WRAPPER skaliert ihn per transform.
    // Mobil füllt er 94vw, am Desktop bleibt er ein kompaktes Objekt
    // (Kappe .84), flache Fenster begrenzt die Höhen-Schranke.
    const browserWrap = browser && browser.closest('.browser-wrap');
    function sizeBrowserScale() {
      if (!browserWrap) return;
      const bs = Math.min(0.94 * window.innerWidth / 1020, 0.8 * window.innerHeight / 660, 0.84);
      browserWrap.style.setProperty('--bs', bs.toFixed(4));
    }
    ScrollTrigger.addEventListener('refreshInit', sizeBrowserScale);
    sizeBrowserScale();

    const galleryY = () => -(gallery ? gallery.offsetTop : 0);
    const trackOver = () => (track && hscroll ? Math.max(0, track.scrollWidth - hscroll.clientWidth) : 0);
    const maxScroll = () => -Math.max(0, scroller.scrollHeight - siteBody.clientHeight);
    const markScrolled = () => site.classList.toggle('is-scrolled', (parseFloat(gsap.getProperty(scroller, 'y')) || 0) < -8);

    tl.addLabel('inner', 'scrub+=2.6');
    // F1 · bis die Galerie oben andockt
    tl.fromTo(scroller, { y: 0 },
      { y: galleryY, duration: 0.9, ease: 'power1.inOut', immediateRender: false, onUpdate: markScrolled }, 'inner');
    // F2 · Karten horizontal (vertikal hält)
    tl.fromTo(track, { x: 0 },
      { x: () => -trackOver(), duration: 1.3, ease: 'none', immediateRender: false }, 'inner+=1.0');
    // F3 · weiter bis zum Footer
    tl.to(scroller, { y: maxScroll, duration: 0.8, ease: 'power1.inOut' }, 'inner+=2.5');

    // F3b · die Kennzahlen im Büro-Abschnitt zählen sich hoch, während er
    // ins Bild scrollt (HTML enthält die Endwerte — Fallback ohne Motion)
    $$('.stat__n', akt1).forEach((el) => {
      const target = parseFloat(el.dataset.n);
      if (!Number.isFinite(target)) return;
      const suffix = el.dataset.suffix || '';
      const st = { v: 0 };
      tl.to(st, {
        v: target, duration: 0.85, ease: 'power1.out', immediateRender: false,
        onUpdate: () => { el.textContent = Math.round(st.v).toLocaleString(LANG === 'en' ? 'en-US' : 'de-DE') + suffix; },
      }, 'inner+=2.55');
    });
    tl.to({}, { duration: 0.35 });

    window.__akt1ST = tl.scrollTrigger; // dev/testing hook
  }

  /* ============================================================
     6 · Chrome — scroll progress bar
     ============================================================ */
  function buildChrome() {
    const bar = $('.scroll-progress span');
    if (!bar) return;
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => { bar.style.width = (self.progress * 100).toFixed(2) + '%'; },
    });
  }

  /* ============================================================
     7 · Navigation — frei schwebende Zeile + Vollbild-Menü
     [menü] öffnet den Dateibaum; ein Scroll-Spy schreibt den
     aktuellen Abschnitt als Kommentar in die Mitte der Zeile
     („// ki-lösungen") und markiert den Eintrag im Menü.
     ============================================================ */
  function buildNav() {
    const mainnav = $('#mainnav');
    if (!mainnav) return;

    // DE/EN-Umschalter: merkt die Wahl (schlägt die Sprachautomatik im
    // Head) und ist nur ganz oben sichtbar — beim Scrollen übernimmt der
    // Sektions-Breadcrumb die Mitte.
    const langEl = $('#navLang');
    if (langEl) {
      $$('a[data-lang]', langEl).forEach((a) => {
        a.addEventListener('click', () => {
          try { localStorage.setItem('portfolio-lang', a.dataset.lang); } catch (_) {}
        });
      });
      const langVis = () => langEl.classList.toggle('is-hidden', window.scrollY > 40);
      if (lenis) lenis.on('scroll', langVis);
      window.addEventListener('scroll', langVis, { passive: true });
      langVis();
    }

    const navVar = (name, fallback) => {
      const v = parseInt(getComputedStyle(doc).getPropertyValue(name), 10);
      return Number.isFinite(v) ? v : fallback;
    };
    let threshold = navVar('--nav-top', 14) + navVar('--nav-h', 58);

    /* ---- Vollbild-Menü ---- */
    const toggle = $('#navToggle');
    const menu = $('#navMenu');
    const setMenu = (open) => {
      menu.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? (LANG === 'en' ? 'Close' : 'Schließen') : (LANG === 'en' ? 'Menu' : 'Menü');
      document.body.classList.toggle('menu-open', open);
      if (lenis) open ? lenis.stop() : lenis.start();
    };
    toggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setMenu(false);
    });

    /* ---- „Weiterscrollen"-Hinweis: leuchtet NUR nach einem Menü-Sprung auf
       eine Leistung (gepinnter Akt) kurz auf, verschwindet beim ersten
       Scrollen oder nach ein paar Sekunden. Beim normalen Scrollen nie. ---- */
    const scrollhint = $('#scrollhint');
    let hintTimer = 0;
    function showScrollHint() {
      if (!scrollhint) return;
      scrollhint.classList.add('is-shown');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => scrollhint.classList.remove('is-shown'), 3000);
    }
    function hideScrollHint() {
      if (!scrollhint) return;
      scrollhint.classList.remove('is-shown');
      clearTimeout(hintTimer);
    }
    // beim ersten echten Scroll-Input ausblenden (nicht beim Sprung selbst)
    ['wheel', 'touchmove'].forEach((ev) => window.addEventListener(ev, hideScrollHint, { passive: true }));

    /* ---- direkte Anker-Sprünge (Menü springt sofort hin, kein Scrollen) ---- */
    const getTargetEl = (a) => {
      if (!a) return null;
      const href = (a.getAttribute('href') || '').trim();
      const hashIndex = href.indexOf('#');
      if (hashIndex === -1) return null;
      const selector = href.slice(hashIndex);
      try {
        return selector.length > 1 ? $(selector) : null;
      } catch (_) {
        return null;
      }
    };

    function linkTo(el) {
      // Gepinnte Akte: auf den großen Stichwort-Satz zielen statt auf den
      // leeren Pin-Anfang. Timeline-Position ~0.9 = Stichwort voll sichtbar;
      // in Scroll-Position umgerechnet (Pin läuft per scrub linear ab).
      const pinST = ScrollTrigger.getAll().find((st) => st.pin && st.animation && el.contains(st.trigger));
      if (pinST) {
        const D = pinST.animation.duration() || 1;
        const target = pinST.start + (Math.min(0.9, D) / D) * (pinST.end - pinST.start);
        if (lenis) lenis.scrollTo(target, { immediate: true });
        else window.scrollTo({ top: target, behavior: 'auto' });
        showScrollHint(); // Landung beim Titel -> kurz „Weiterscrollen" zeigen
        return;
      }
      // übrige Abschnitte (Spiel, Kontakt): unter die Nav-Zeile setzen
      const offset = -(threshold + 18);
      if (lenis) lenis.scrollTo(el, { offset, immediate: true });
      else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: 'auto' });
      if (el.id === 'ablauf') showScrollHint(); // „So läuft's": Panels stapeln erst beim Scrollen
    }
    $$('#mainnav a, #navMenu a').forEach((a) => {
      const el = getTargetEl(a);
      if (!el) return;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        setMenu(false);
        linkTo(el);
      });
    });

    /* ---- Scroll-Spy: Kommentar-Breadcrumb + aktiver Menüeintrag ----
       Ziele und Namen kommen direkt aus den Menüeinträgen; aktiv ist
       der letzte Abschnitt, dessen Oberkante die 40%-Linie passiert hat. */
    const crumb = $('#navcrumb');
    const spots = [];
    $$('.navmenu__child, .navmenu__item', menu).forEach((a) => {
      const el = getTargetEl(a);
      if (!el) return;
      // Leistungen tragen ihre Menü-Nummer in den Breadcrumb („01 · Software-Lösungen")
      const ln = $('.navmenu__ln', a);
      const name = (ln ? ln.textContent.trim() + ' · ' : '') + (a.lastChild.textContent || '').trim();
      spots.push({ el, link: a, name });
    });
    const kontakt = $('#kontakt');
    if (kontakt) spots.push({ el: kontakt, link: $('.navmenu__cta', menu), name: LANG === 'en' ? 'Contact' : 'Kontakt' });

    function update() {
      const line = window.innerHeight * 0.4;
      let idx = -1;
      spots.forEach((s, i) => { if (s.el.getBoundingClientRect().top <= line) idx = i; });
      crumb.textContent = idx >= 0 ? spots[idx].name : '';
      crumb.classList.toggle('has', idx >= 0);
      spots.forEach((s, i) => { if (s.link) s.link.classList.toggle('is-active', i === idx); });
    }

    update();
    if (lenis) lenis.on('scroll', update);
    else window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', () => {
      threshold = navVar('--nav-top', 14) + navVar('--nav-h', 58);
      update();
    });
    ScrollTrigger.addEventListener('refresh', update);
  }
})();
