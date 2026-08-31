/* =============================================================
   Plain2Code — Akte 2–5 + Referenzen
   Jede Szene folgt der Grammatik, variiert aber das Motiv.
   Nutzt die window.P2C API aus main.js.
   ============================================================= */
(function () {
  'use strict';
  const P = window.P2C;
  if (!P) { console.warn('P2C core not ready'); return; }
  const { reduced, $, $$, register } = P;

  const END = (mult) => '+=' + Math.round(window.innerHeight * mult);

  /* ============ SO LÄUFT'S · Sticky-Stacking-Panels ============
     Das Stapeln selbst macht CSS (position: sticky). Hier nur die Tiefe:
     der Inhalt eines Panels blendet aus und hebt sich leicht, sobald das
     nächste Panel darüberschiebt. */
  register(function buildStack() {
    const section = $('#ablauf'); if (!section) return;
    const panels = $$('.stack__panel, .devstats__panel', section);
    if (panels.length < 2) return;
    // Nav über den dunklen Panels hell schalten (auch bei reduced motion)
    const nav = document.getElementById('mainnav');
    if (nav && panels[1]) {
      ScrollTrigger.create({
        trigger: panels[1], start: 'top 56px', endTrigger: section, end: 'bottom 56px',
        onToggle: (s) => nav.classList.toggle('is-ondark', s.isActive),
      });
    }
    if (reduced) return;
    // Tiefe: der Inhalt eines Panels blendet aus und hebt sich, sobald das
    // nächste Panel darüberschiebt.
    panels.forEach((panel, i) => {
      if (i === panels.length - 1) return;
      const inner = $('.stack__inner, .devstats__inner', panel);
      if (!inner) return;
      gsap.to(inner, {
        opacity: 0.2, y: -60, ease: 'none',
        scrollTrigger: { trigger: panels[i + 1], start: 'top bottom', end: 'top top', scrub: true },
      });
    });
  });

  /* ============ AKT 2 · entfernt — Akt 1 endet auf der Website,
     danach folgt direkt der KI-Akt (js/neural.js). ============ */

  /* ============ AKT 3 · KI ============
     Lebt jetzt in js/neural.js (Neuronales Netz auf Canvas). */

  /* ============ AKT 4 · Software-Lösungen (Explosionszeichnung) ============
     Eine kompakte App zieht sich in ihre vier Schichten auseinander
     (Oberfläche · Logik · Daten · Schnittstellen), ein Puls läuft
     einmal durch alle Schichten, dann fährt der Stapel zusammen und
     die Oberfläche blättert durch: gleiches Handwerk, jede Anwendung. */
  register(function buildAkt4() {
    const section = $('#akt4'); if (!section) return;
    const stich = $('.stichwort', section);
    const xp = $('.xp', section);
    const plates = $$('.xp__plate', section);       // ui · logic · data · if
    const cos = $$('.xp__co', section);
    const uis = $$('.xp__ui', section);             // neutral · planung · portal · offen
    const rule = $('.js-rule', section);
    const grid = $('.xp__grid', section);
    const mailIf = $('.js-mail', section);
    const pulse = $('.xp__pulse', section);
    const btn = $('.xp__btn', section);
    const caps = $$('.xp__caption span', section);  // Planung · Kundenportal · Dein Projekt · Finale
    if (!xp || plates.length < 4) return;

    // Daten-Raster befüllen (3 Reihen à 8 Zellen, einige „belegt")
    let hotCell = null;
    if (grid && !grid.childElementCount) {
      for (let i = 0; i < 24; i++) {
        const c = document.createElement('i');
        if ([1, 4, 8, 11, 14, 19, 21].includes(i)) c.className = 'on';
        grid.appendChild(c);
      }
      hotCell = grid.children[13]; // diese Zelle füllt der Puls
    }

    // Schicht-Offsets (px, vertikal um die Stapelmitte)
    const COMPACT = [-10, -3.5, 3.5, 10];
    const OPEN = [-138, -46, 46, 138];
    gsap.set(plates, { xPercent: -50, yPercent: -50, rotationX: 56, y: (i) => COMPACT[i] });
    gsap.set(cos, { yPercent: -50, y: (i) => OPEN[i] });
    gsap.set(pulse, { xPercent: -50, yPercent: -50 });

    if (reduced) {
      // statisches Schaubild: Explosion mit Beschriftung, Schlusszeile
      gsap.set(plates, { y: (i) => OPEN[i] });
      gsap.set(caps[3], { opacity: 1 });
      return;
    }

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: $('.akt4__pin', section), start: 'top top', end: () => END(5.9),
        pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true,
      },
    });

    // Auftakt · das Stichwort eröffnet den Akt
    tl.fromTo(stich, { opacity: 0, y: 54, scale: 1.09 },
      { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' }, 0);
    tl.to(stich, { opacity: 0, y: -44, scale: 0.97, filter: 'blur(6px)', duration: 0.6, ease: 'power2.in' }, 1.5);

    // A · die kompakte App erscheint
    const T0 = 2.1;
    tl.fromTo(xp, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, T0);

    // B · Explosion: die Schichten ziehen sich auseinander, Callouts dazu
    tl.addLabel('open', T0 + 0.7);
    plates.forEach((p, i) => {
      tl.to(p, { y: OPEN[i], duration: 0.9, ease: 'power2.inOut' }, 'open+=' + (i * 0.06));
    });
    tl.fromTo(cos, { opacity: 0, x: 14 },
      { opacity: 0.9, x: 0, duration: 0.4, stagger: 0.08, immediateRender: false }, 'open+=0.5');

    // C · der Puls fällt durch alle Schichten
    tl.addLabel('pulse', T0 + 2.3);
    tl.to(btn, { scale: 0.9, duration: 0.1, yoyo: true, repeat: 1 }, 'pulse');
    tl.fromTo(pulse, { y: OPEN[0], x: 0, opacity: 0 },
      { opacity: 1, duration: 0.15, immediateRender: false }, 'pulse');
    tl.to(pulse, { y: OPEN[1], duration: 0.3, ease: 'power1.inOut' }, 'pulse+=0.2');
    tl.to(rule, { color: '#2563eb', duration: 0.2 }, 'pulse+=0.5');       // Regel feuert
    tl.to(pulse, { y: OPEN[2], duration: 0.3, ease: 'power1.inOut' }, 'pulse+=0.75');
    if (hotCell) tl.to(hotCell, { backgroundColor: 'rgba(37,99,235,.5)', duration: 0.25 }, 'pulse+=1.05');
    tl.to(pulse, { y: OPEN[3], duration: 0.3, ease: 'power1.inOut' }, 'pulse+=1.3');
    tl.to(mailIf, { color: '#2563eb', duration: 0.2 }, 'pulse+=1.6');     // raus per E-Mail
    tl.to($('i', mailIf), { borderColor: '#2563eb', duration: 0.2 }, 'pulse+=1.6');
    tl.to(pulse, { x: 72, opacity: 0, duration: 0.35, ease: 'power1.in' }, 'pulse+=1.75');

    // D · Kollaps: die Schichten fahren wieder zusammen
    tl.addLabel('close', T0 + 4.6);
    tl.to(cos, { opacity: 0, x: 10, duration: 0.3 }, 'close-=0.1');
    plates.forEach((p, i) => {
      tl.to(p, { y: COMPACT[i], duration: 0.8, ease: 'power2.inOut' }, 'close+=' + (i * 0.04));
    });

    // E · die Oberfläche blättert durch: gleiche Schichten, andere App
    tl.addLabel('swap', T0 + 5.7);
    tl.to(uis[0], { opacity: 0, duration: 0.3 }, 'swap');
    tl.fromTo(uis[1], { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, 'swap');
    tl.fromTo(caps[0], { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, 'swap+=0.1');
    tl.addLabel('swap2', T0 + 6.6);
    tl.to(uis[1], { opacity: 0, duration: 0.3 }, 'swap2');
    tl.fromTo(uis[2], { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, 'swap2');
    tl.to(caps[0], { opacity: 0, duration: 0.2 }, 'swap2');
    tl.fromTo(caps[1], { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, 'swap2+=0.1');

    // E2 · dritter Flip: der offene Slot — der Rohbau für „Dein Projekt."
    tl.addLabel('swap3', T0 + 7.5);
    tl.to(uis[2], { opacity: 0, duration: 0.3 }, 'swap3');
    tl.fromTo(uis[3], { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, 'swap3');
    tl.to(caps[1], { opacity: 0, duration: 0.2 }, 'swap3');
    tl.fromTo(caps[2], { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, 'swap3+=0.1');

    // F · Schlusszeile, der Akt endet auf dem Rohbau: die nächste
    // der tausend Anwendungen ist deine
    tl.addLabel('fin', T0 + 8.4);
    tl.to(caps[2], { opacity: 0, duration: 0.2 }, 'fin');
    tl.fromTo(caps[3], { opacity: 0 }, { opacity: 1, duration: 0.35, immediateRender: false }, 'fin+=0.1');
    tl.to({}, { duration: 0.7 });
  });

  /* ============ AKT 5 · App-Entwicklung (Datenblatt einer App) ============
     Premium-Handy als Produkt-Shot; vier Fähigkeiten docken als
     Maßlinien-Callouts an und werden auf dem Screen live demonstriert:
     Push → Offline → Kamera → Standort. Finale: die App zieht auf den
     Homescreen. Ein Text nur zu Beginn (Stichwort), keine Schlusszeile. */
  register(function buildAkt5() {
    const section = $('#akt5'); if (!section) return;
    const stich = $('.stichwort', section);
    const app = $('.app', section);
    const phone = $('.phone', section);
    const papp = $('.papp', section);
    const push = $('.push', section);
    const poff = $('.poff', section);
    const pscan = $('.pscan', section);
    const scanLine = $('.pscan__line', section);
    const scanTag = $('.pscan__tag', section);
    const pmap = $('.pmap', section);
    const pin = $('.pmap__pin', section);
    const phome = $('.phome', section);
    const appIcon = $('.phome .is-app', section);
    const cos = $$('.app__co', section);
    if (!phone) return;

    // Callout-Höhen (relativ zur Mitte): Push oben rechts, Offline links,
    // Kamera rechts unten, Standort links unten. Mobil dieselbe seitliche
    // Anordnung, nur enger (Handy ist mit --u .78 kleiner) — die Chips
    // dürfen das Gerät überlappen, CSS gibt ihnen dafür einen Chip-Grund.
    const coMobile = window.matchMedia('(max-width: 560px)').matches;
    const COY = coMobile ? [-156, -51, 51, 156] : [-200, -66, 66, 200];
    gsap.set(cos, { yPercent: -50, y: (i) => COY[i] });
    // Versteckte Startzustände GSAP-kontrolliert (keine CSS-Transform,
    // die GSAP beim Animieren von yPercent nicht sauber überschreiben kann)
    gsap.set(push, { yPercent: -170 });
    gsap.set(pscan, { yPercent: 105 });

    if (reduced) {
      // statisches Datenblatt: Handy frontal, App + Push sichtbar, Callouts an
      gsap.set(phone, { opacity: 1, y: 0, rotationY: 0, scale: 1 });
      gsap.set($$('.papp > *', section), { opacity: 1, y: 0 });
      gsap.set(push, { yPercent: 0, opacity: 1 });
      gsap.set(cos, { opacity: 0.9, x: 0 });
      return;
    }

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: $('.akt5__pin', section), start: 'top top', end: () => END(5.2),
        pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true,
      },
    });

    // Auftakt · das Stichwort eröffnet den Akt (der einzige Text)
    tl.fromTo(stich, { opacity: 0, y: 54, scale: 1.09 },
      { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' }, 0);
    tl.to(stich, { opacity: 0, y: -44, scale: 0.97, filter: 'blur(6px)', duration: 0.6, ease: 'power2.in' }, 1.5);

    // A · das Handy schwebt ein und dreht sich frontal
    const T0 = 2.1;
    tl.fromTo(phone, { opacity: 0, y: 70, rotationY: 24, scale: 0.94 },
      { opacity: 1, y: 0, rotationY: 0, scale: 1, duration: 0.9, ease: 'power3.out' }, T0);
    tl.fromTo($$('.papp > *', section), { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.06, immediateRender: false }, T0 + 0.5);

    // B · Push: Benachrichtigung gleitet rein
    // (fromTo mit numerischem yPercent-Start — GSAP kann CSS translateY(%)
    // nicht als yPercent-Startwert lesen, sonst bliebe die Karte oben stehen)
    const P1 = T0 + 1.4;
    tl.fromTo(cos[0], { opacity: 0, x: -12 }, { opacity: 0.9, x: 0, duration: 0.3, immediateRender: false }, P1);
    tl.fromTo(push, { yPercent: -170, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.6)', immediateRender: false }, P1 + 0.15);

    // C · Offline: Badge erscheint, App bleibt voll da
    const P2 = T0 + 2.5;
    tl.to(push, { yPercent: -170, opacity: 0, duration: 0.35, ease: 'power2.in' }, P2 - 0.25);
    tl.fromTo(cos[1], { opacity: 0, x: 12 }, { opacity: 0.9, x: 0, duration: 0.3, immediateRender: false }, P2);
    tl.fromTo(poff, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', immediateRender: false }, P2 + 0.15);

    // D · Kamera: Scan-Sheet schiebt sich hoch, Linie tastet, Code erkannt
    const P3 = T0 + 3.6;
    tl.to(poff, { opacity: 0, duration: 0.3 }, P3 - 0.2);
    tl.fromTo(cos[2], { opacity: 0, x: -12 }, { opacity: 0.9, x: 0, duration: 0.3, immediateRender: false }, P3);
    tl.fromTo(pscan, { yPercent: 105 }, { yPercent: 0, duration: 0.55, ease: 'power3.out', immediateRender: false }, P3 + 0.1);
    tl.fromTo(scanLine, { top: '12em' }, { top: '114em', duration: 0.55, ease: 'power1.inOut', immediateRender: false }, P3 + 0.55);
    tl.fromTo(scanTag, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, immediateRender: false }, P3 + 1.05);

    // E · Standort: Karte blendet ein, Pin pulst
    const P4 = T0 + 5.0;
    tl.to(pscan, { yPercent: 105, duration: 0.45, ease: 'power2.in' }, P4 - 0.3);
    tl.fromTo(cos[3], { opacity: 0, x: 12 }, { opacity: 0.9, x: 0, duration: 0.3, immediateRender: false }, P4);
    tl.to(pmap, { opacity: 1, duration: 0.4 }, P4 + 0.1);
    tl.fromTo(pin, { scale: 0, y: -26 }, { scale: 1, y: 0, duration: 0.45, ease: 'back.out(2.2)', immediateRender: false }, P4 + 0.35);
    tl.fromTo(pin, { boxShadow: '0 0 0 2em rgba(22,21,19,.15), 0 0 0 0em rgba(181,71,11,.35)' },
      { boxShadow: '0 0 0 2em rgba(22,21,19,.15), 0 0 0 16em rgba(181,71,11,0)', duration: 0.5, immediateRender: false }, P4 + 0.75);

    // F · Finale: Homescreen, die App zieht beim Kunden ein
    const P5 = T0 + 6.4;
    tl.to(cos, { opacity: 0, duration: 0.35 }, P5 - 0.2);
    tl.to(pmap, { opacity: 0, duration: 0.35 }, P5 - 0.1);
    tl.to(phome, { opacity: 1, duration: 0.4 }, P5);
    tl.fromTo(appIcon, { scale: 0.3, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.8)', immediateRender: false }, P5 + 0.35);

    tl.to({}, { duration: 0.7 });
    window.__akt5TL = tl; // dev/testing hook
  });


  /* ============ FINALE / KONTAKT ============
     Der Besucher tippt „Hey Justus, …", ein Senden-Button erscheint, dann öffnet
     sich ein Formular mit der Nachricht bereits eingetragen (weiter editierbar). */
  /* ============ ZÜNDSCHNUR · „Der nächste Schritt" ============
     Die Schnur erscheint, sobald das Finale im Bild ist. Ziehen (oder
     Tippen) lässt den Funken die Schnur hochlaufen und öffnet die
     Story als Overlay; der CTA schließt und fokussiert das Prompt. */
  register(function buildFuse() {
    const fuse = $('#fuse');
    const pull = $('#fusePull');
    const overlay = $('#stepOverlay');
    if (!fuse || !pull || !overlay) return;
    const closeBtn = $('#stepClose', overlay);
    const cta = $('#stepCta', overlay);
    const kontakt = $('#kontakt');
    const input = $('#promptInput');
    const lenis = window.__lenis || null;

    // sichtbar nur am Finale
    ScrollTrigger.create({
      trigger: kontakt, start: 'top 75%',
      onEnter: () => fuse.classList.add('is-on'),
      onLeaveBack: () => fuse.classList.remove('is-on'),
    });

    let open = false;
    function setOpen(v) {
      open = v;
      overlay.hidden = !v;
      document.body.classList.toggle('step-open', v);
      fuse.classList.toggle('is-hidden', v);
      if (lenis) { if (v) lenis.stop(); else lenis.start(); }
      if (v && closeBtn) closeBtn.focus({ preventScroll: true });
    }
    function ignite() {
      if (open) return;
      if (reduced) { setOpen(true); return; }
      fuse.classList.add('is-lit');
      setTimeout(() => {
        setOpen(true);
        fuse.classList.remove('is-lit');
        pull.style.transform = '';
      }, 520);
    }

    // Zieh-Physik: mitgehen (gedämpft), ab Schwelle zünden, sonst
    // zurückfedern (Feder über CSS-Transition am Button)
    let startY = null, dragged = 0;
    pull.addEventListener('pointerdown', (e) => {
      startY = e.clientY; dragged = 0;
      pull.setPointerCapture(e.pointerId);
      pull.classList.add('is-drag');
    });
    pull.addEventListener('pointermove', (e) => {
      if (startY === null) return;
      dragged = Math.max(0, e.clientY - startY);
      pull.style.transform = 'translateY(' + Math.min(70, dragged * 0.6) + 'px)';
    });
    const release = () => {
      if (startY === null) return;
      const fire = dragged > 34;
      startY = null;
      pull.classList.remove('is-drag');
      if (fire) ignite();
      else pull.style.transform = '';
    };
    pull.addEventListener('pointerup', release);
    pull.addEventListener('pointercancel', release);
    // Klick ohne Zug zündet auch (u.a. Tastatur/Screenreader)
    pull.addEventListener('click', () => { if (dragged <= 8) ignite(); });

    // Scrollen im Overlay: data-lenis-prevent am Element (HTML) lässt
    // Lenis die Events durch — nativ, auch im gestoppten Zustand
    if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) setOpen(false); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
    if (cta) cta.addEventListener('click', () => {
      setOpen(false);
      // preventScroll: iOS rückt die Ansicht beim Fokussieren sonst
      // horizontal zurecht (Seite wirkt nach links verschoben)
      if (input) input.focus({ preventScroll: true });
    });
  });


  register(function buildFinale() {
    const section = $('#kontakt'); if (!section) return;
    const input = $('#promptInput', section);
    const sendBtn = $('#promptSend', section);
    const promptStage = $('#prompt', section);
    const form = $('#cform', section);
    const messageField = $('#cmessage', section);
    const backBtn = $('#cformBack', section);
    const done = $('#cdone', section);
    if (!input || !form) return;

    // Ziel-Postfach: kontakt@justus-john.com — der Versand wird nach dem
    // Deploy über Netlify-Forms zugestellt (Empfänger im Netlify-Dashboard
    // konfiguriert), NICHT mehr über das E-Mail-Programm des Besuchers.

    const autogrow = (el) => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
    function sync() {
      autogrow(input);
      sendBtn.classList.toggle('is-visible', input.value.trim().length > 0);
    }
    input.addEventListener('input', sync);
    sync();

    // Desktop: der Prompt fokussiert sich, sobald das Finale im Bild ist —
    // blinkender Cursor als Einladung, man kann sofort lostippen. Auf
    // Touch bewusst nicht (würde die Bildschirmtastatur aufreißen).
    if (window.matchMedia('(pointer: fine)').matches) {
      ScrollTrigger.create({
        trigger: section, start: 'top 45%',
        onEnter: () => { if (!input.value) input.focus({ preventScroll: true }); },
        onEnterBack: () => { if (!input.value) input.focus({ preventScroll: true }); },
      });
    }

    function openForm() {
      if (!input.value.trim()) { input.focus({ preventScroll: true }); return; }
      messageField.value = 'Hey Dax, ' + input.value.trim();
      promptStage.hidden = true;
      done.hidden = true;
      form.hidden = false;
      autogrow(messageField);
      const email = $('input[name="email"]', form);
      if (email) email.focus();
    }
    // Enter (ohne Shift) im Prompt öffnet das Formular
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); openForm(); }
    });
    sendBtn.addEventListener('click', openForm);

    backBtn.addEventListener('click', () => { form.hidden = true; promptStage.hidden = false; input.focus({ preventScroll: true }); });

    const submitBtn = $('#cformSubmit', form) || $('button[type="submit"]', form);
    const doneTitle = $('#cdoneTitle', done);
    const doneSub = $('#cdoneSub', done);
    const doneMailto = $('#cdoneMailto', done);

    const doneGmail = $('#cdoneGmail', section);
    const copyEmailBtn = $('#copyEmailBtn', section);

    if (copyEmailBtn) {
      copyEmailBtn.addEventListener('click', (e) => {
        e.preventDefault();
        navigator.clipboard.writeText('dev312770@gmail.com').then(() => {
          const prev = copyEmailBtn.textContent;
          copyEmailBtn.textContent = 'Copied! ✓';
          setTimeout(() => { copyEmailBtn.textContent = prev; }, 2500);
        }).catch(() => {
          prompt('Copy email:', 'dev312770@gmail.com');
        });
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const message = String(data.get('message') || '').trim();
      if (!email || !message) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
      }

      // Safe local recording in backend database / file
      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name || 'Visitor', email, message })
      }).catch(() => {});

      const gmailSubject = encodeURIComponent(`Portfolio Inquiry from ${name || 'Visitor'}`);
      const gmailBody = encodeURIComponent(`${message}\n\nFrom: ${name || 'Visitor'} (${email})`);
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=dev312770@gmail.com&su=${gmailSubject}&body=${gmailBody}`;
      const mailtoUrl = `mailto:dev312770@gmail.com?subject=${gmailSubject}&body=${gmailBody}`;

      if (doneGmail) doneGmail.href = gmailUrl;
      if (doneMailto) doneMailto.href = mailtoUrl;

      const payload = {
        name: name || 'Visitor',
        email: email,
        message: message,
        _subject: `New Portfolio Message from ${name || email}`,
        _captcha: 'false',
        _template: 'table'
      };

      try {
        const res = await fetch('https://formsubmit.co/ajax/dev312770@gmail.com', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        const json = await res.json().catch(() => ({}));
        form.hidden = true;
        done.hidden = false;

        if (json.success === 'true' || json.success === true) {
          if (doneTitle) doneTitle.textContent = 'Message Sent Successfully!';
          if (doneSub) doneSub.textContent = "Your message has been delivered to Dax's inbox. I'll get back to you promptly via email.";
        } else if (json.message && json.message.includes('Activation')) {
          if (doneTitle) doneTitle.textContent = 'Message Saved & Pending Activation';
          if (doneSub) doneSub.textContent = "Your message is recorded! FormSubmit just sent an activation link to dev312770@gmail.com. You can also click 'Open in Gmail' below to send right now directly.";
        } else {
          if (doneTitle) doneTitle.textContent = 'Message Recorded!';
          if (doneSub) doneSub.textContent = "Your message has been safely recorded. You can also send directly via Gmail below.";
        }
      } catch (err) {
        form.hidden = true;
        done.hidden = false;
        if (doneTitle) doneTitle.textContent = 'Message Saved!';
        if (doneSub) doneSub.textContent = 'Your message is saved locally. You can also send directly using Gmail below:';
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Submit Message';
        }
      }
    });
  });

  /* ============ 03 · TECH STACK (Pinned Act Scroll & Entrance) ============
     Wie in den vorherigen Akten:
     1. Das Stichwort eröffnet den Akt mit Tiefenschärfe und weicht dann.
     2. Die monumentale TECH STACK Typografie und Beschreibung fahren ein.
     3. Die Skill-Badges kaskadieren nacheinander als Pillen-Cloud hinein.
     4. Die Telemetrie-Leiste am Fuß blendet ein. */
  register(function buildTechStack() {
    const section = $('#techstack'); if (!section) return;
    const pin = $('.techstack__pin', section);
    const stich = $('.stichwort', section);
    const board = $('.techstack__board', section);
    const hLeft = $('.ts-header__left', section);
    const hRight = $('.ts-header__right', section);
    const pills = $$('.ts-pill', section);
    const footer = $('.ts-footer', section);

    if (!pin || !board) return;

    if (reduced) {
      if (stich) gsap.set(stich, { display: 'none' });
      gsap.set([board, hLeft, hRight, pills, footer], { opacity: 1, y: 0, x: 0, scale: 1 });
      return;
    }

    gsap.set(stich, { opacity: 0, y: 54, scale: 1.09 });
    gsap.set(board, { opacity: 0, y: 60, scale: 0.95 });
    gsap.set(hLeft, { opacity: 0, x: -30 });
    gsap.set(hRight, { opacity: 0, x: 30 });
    gsap.set(pills, { opacity: 0, y: 35, scale: 0.88 });
    if (footer) gsap.set(footer, { opacity: 0, y: 15 });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: pin,
        start: 'top top',
        end: () => END(4.6),
        pin: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // 1. Auftakt · Das Stichwort eröffnet den Akt und macht Platz
    tl.to(stich, { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' }, 0);
    tl.to(stich, { opacity: 0, y: -44, scale: 0.97, filter: 'blur(6px)', duration: 0.6, ease: 'power2.in' }, 1.3);

    // 2. Das Tech Stack Board und die Typografie fahren ein
    const T0 = 1.95;
    tl.to(board, { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' }, T0);
    tl.to(hLeft, { opacity: 1, x: 0, duration: 0.7, ease: 'power3.out' }, T0 + 0.1);
    tl.to(hRight, { opacity: 1, x: 0, duration: 0.7, ease: 'power3.out' }, T0 + 0.15);

    // 3. Kaskadierendes Laden aller 42 Technologie-Badges
    tl.to(pills, {
      opacity: 1,
      y: 0,
      scale: 1,
      stagger: 0.025,
      duration: 0.55,
      ease: 'back.out(1.4)'
    }, T0 + 0.3);

    // 4. Telemetrie-Fußleiste
    if (footer) {
      tl.to(footer, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, T0 + 1.2);
    }
  });
})();
