// Gedeelde stukjes voor elk scherm: een melding als de verbinding wegvalt, en eigen vensters in ridderstijl
// in plaats van de grijze browservensters. Wordt meteen na socket.io.js geladen, vóór de andere scripts.
(() => {
  // ---------- Thema ----------
  // De leerkracht kiest bij Instellingen > Uiterlijk een thema voor alle schermen. Het staat in de server
  // en elk scherm onthoudt het ook zelf, zodat het bij het laden meteen in de juiste kleuren verschijnt.
  const THEMAS = [
    { id: 'nachtburcht', naam: 'Nachtburcht', uitleg: 'Donker met blauw neon', kleuren: ['#060a13', '#101c32', '#4cc9ff', '#ffc94a'] },
    { id: 'daglicht', naam: 'Daglicht', uitleg: 'Licht perkament, voor een zonnige klas', kleuren: ['#ece6d6', '#fdfaf2', '#1666a0', '#a87006'] },
    { id: 'ijspaleis', naam: 'IJspaleis', uitleg: 'Licht en koel blauw', kleuren: ['#e4eef8', '#fafdff', '#0074ba', '#a66e00'] },
    { id: 'rozenkasteel', naam: 'Rozenkasteel', uitleg: 'Donkerpaars met roze en goud', kleuren: ['#16081e', '#321242', '#ff70c8', '#ffc94a'] },
    { id: 'smaragdwoud', naam: 'Smaragdwoud', uitleg: 'Diepgroen met goud', kleuren: ['#04100a', '#0e281c', '#46e292', '#ffc94a'] },
    { id: 'drakenvuur', naam: 'Drakenvuur', uitleg: 'Zwart met vuurrode gloed', kleuren: ['#100604', '#2c100a', '#ff742c', '#ffc94a'] },
    { id: 'contrast', naam: 'Hoog contrast', uitleg: 'Zwart en fel geel, het best leesbaar', kleuren: ['#000000', '#0a0a0a', '#ffe600', '#ffffff'] },
  ];
  let thema = 'nachtburcht';
  function zetThema(id) {
    if (!THEMAS.some(t => t.id === id)) id = 'nachtburcht';
    thema = id;
    if (id === 'nachtburcht') delete document.documentElement.dataset.thema;
    else document.documentElement.dataset.thema = id;
    try { localStorage.setItem('lancelot-thema', id); } catch { /* geen opslag */ }
    for (const b of document.querySelectorAll('.thema-keuze')) b.setAttribute('aria-pressed', String(b.dataset.thema === id));
  }
  try { zetThema(localStorage.getItem('lancelot-thema')); } catch { /* geen opslag */ }
  // Bij een licht thema: zodra er een speelveld open staat (bord of leerling), terug naar donker.
  const SPELVELD = 'section#play:not(.hidden), [id$="-game"]:not(.hidden), .ak-game:not(.hidden), #vr-meeting:not(.hidden), #bb-dragon:not(.hidden), #du-wait:not(.hidden)';
  setInterval(() => {
    const html = document.documentElement;
    const spel = /^(daglicht|ijspaleis)$/.test(thema) && !!document.querySelector(SPELVELD);
    if (spel !== html.hasAttribute('data-spel')) html.toggleAttribute('data-spel', spel);
  }, 400);

  // Vult een leeg <div id="thema-kiezer"> met de keuzes (alleen op het leerkrachtenscherm).
  function themaKiezer() {
    const vak = document.getElementById('thema-kiezer');
    if (!vak || vak.dataset.klaar) return;
    vak.dataset.klaar = '1';
    vak.classList.add('panel', 'form');
    vak.innerHTML = '<h3>Thema</h3><p class="muted small">Kies de kleuren van LANcelot. Het thema geldt voor het bord en voor de schermen van de leerlingen. Is het bord moeilijk leesbaar in een lichte klas, kies dan Daglicht, IJspaleis of Hoog contrast. De games zelf houden hun eigen kleuren.</p><div class="thema-raster"></div>';
    const raster = vak.querySelector('.thema-raster');
    for (const t of THEMAS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary thema-keuze';
      b.dataset.thema = t.id;
      b.setAttribute('aria-pressed', String(t.id === thema));
      b.innerHTML = `<span class="thema-staal">${t.kleuren.map(k => `<i style="background:${k}"></i>`).join('')}</span><strong>${t.naam}</strong><small>${t.uitleg}</small>`;
      b.addEventListener('click', () => {
        zetThema(t.id);
        if (window.Ui.hostSocket) window.Ui.hostSocket.emit('thema-zet', t.id);
      });
      raster.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', themaKiezer);
  else themaKiezer();

  // ---------- Skin ----------
  // Een skin geeft héél LANcelot een ander uiterlijk: alle beelden, achtergronden en kaders (src/skin.js).
  // Klassiek blijft altijd. De server zet html[data-skin] al in de pagina, zodat er niets verspringt.
  const SKINS = [
    { id: 'klassiek', naam: 'Klassiek', uitleg: 'LANcelot zoals je hem kent' },
    { id: 'neonburcht', naam: 'Neonburcht', uitleg: 'Glanzende 3D-ridders en zwevende burchten' },
    { id: 'aluminium', naam: 'Aluminium', uitleg: 'Licht en strak, zilver met blauw' },
    { id: 'zonnig', naam: 'Zonnig', uitleg: 'Vrolijk getekend, geel met inktlijnen' },
    { id: 'glas', naam: 'Glas', uitleg: 'Donker glas met gekleurde lichtbollen' },
    { id: 'vanilla', naam: 'Vanilla', uitleg: 'Rustig, met kinderlijke pentekeningen' },
  ];
  const skinNu = () => document.documentElement.dataset.skin || 'klassiek';
  function skinKiezer() {
    const vak = document.getElementById('thema-kiezer');
    if (!vak || vak.querySelector('.skin-raster')) return;
    const kop = document.createElement('div');
    kop.innerHTML = '<h3>Skin</h3><p class="muted small">Kies het uiterlijk van LANcelot: alle beelden, achtergronden en kaders. Geldt voor het bord en de schermen van de leerlingen.</p><div class="thema-raster skin-raster"></div>';
    vak.prepend(...kop.childNodes);
    const raster = vak.querySelector('.skin-raster');
    for (const k of SKINS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary thema-keuze skin-keuze';
      b.dataset.skin = k.id;
      b.setAttribute('aria-pressed', String(k.id === skinNu()));
      b.innerHTML = `<img src="/img/skins/${k.id}.webp" alt=""><strong>${k.naam}</strong><small>${k.uitleg}</small>`;
      b.addEventListener('click', () => { if (window.Ui.hostSocket && k.id !== skinNu()) window.Ui.hostSocket.emit('skin-zet', k.id); });
      raster.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', skinKiezer);
  else skinKiezer();

  // ---------- Indeling ----------
  // Nieuw: vier deuren in de volgorde van je dag (Voorbereiden, Les, Opvolgen, Klas) en zoeken in de kopbalk.
  // Zoals vroeger: de vijf rijken. Niets aan je lessen, toetsen of taken verandert: alleen de weg ernaartoe.
  function indelingKiezer() {
    const vak = document.getElementById('thema-kiezer');
    if (!vak || vak.querySelector('.indeling-raster')) return;
    const nu = document.documentElement.dataset.indeling === 'oud' ? 'oud' : 'nieuw';
    const kop = document.createElement('div');
    kop.innerHTML = '<h3>Indeling</h3><p class="muted small">Hoe het startscherm en de kopbalk geordend zijn. Je lessen, toetsen en taken blijven altijd hetzelfde.</p><div class="thema-raster indeling-raster"></div>';
    vak.prepend(...kop.childNodes);
    const raster = vak.querySelector('.indeling-raster');
    for (const k of [{ id: 'nieuw', naam: 'Nieuw', uitleg: 'Voorbereiden, Les, Opvolgen en Klas' }, { id: 'oud', naam: 'Zoals vroeger', uitleg: 'Spelen, Peilen, Maken, Klastools en Lesgeven' }]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary thema-keuze indeling-keuze';
      b.setAttribute('aria-pressed', String(k.id === nu));
      b.innerHTML = `<strong>${k.naam}</strong><small>${k.uitleg}</small>`;
      b.addEventListener('click', () => { if (window.Ui.hostSocket && k.id !== nu) window.Ui.hostSocket.emit('indeling-zet', k.id); });
      raster.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', indelingKiezer);
  else indelingKiezer();

  // ---------- Taal ----------
  // Vult een leeg <div id="taal-kiezer"> met de talen (alleen op het leerkrachtenscherm). De taal geldt voor alle schermen.
  const TALEN = [{ id: 'nl', naam: 'Nederlands', vlag: '<svg viewBox="0 0 3 2"><path fill="#000" d="M0 0h1v2H0z"/><path fill="#fdda24" d="M1 0h1v2H1z"/><path fill="#ef3340" d="M2 0h1v2H2z"/></svg>' }, { id: 'en', naam: 'English', vlag: '<svg viewBox="0 0 60 30"><clipPath id="vlag-uk"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0L60,30M60,0L0,30" clip-path="url(#vlag-uk)" stroke="#c8102e" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#c8102e" stroke-width="6"/></svg>' }, { id: 'fr', naam: 'Français', vlag: '<svg viewBox="0 0 3 2"><path fill="#002654" d="M0 0h1v2H0z"/><path fill="#fff" d="M1 0h1v2H1z"/><path fill="#ce1126" d="M2 0h1v2H2z"/></svg>' }, { id: 'es', naam: 'Español', vlag: '<svg viewBox="0 0 3 2"><path fill="#aa151b" d="M0 0h3v2H0z"/><path fill="#f1bf00" d="M0 .5h3v1H0z"/></svg>' }, { id: 'de', naam: 'Deutsch', vlag: '<svg viewBox="0 0 5 3"><path fill="#000" d="M0 0h5v1H0z"/><path fill="#d00" d="M0 1h5v1H0z"/><path fill="#ffce00" d="M0 2h5v1H0z"/></svg>' }];
  const taalNu = window.LANCELOT_TAAL || 'nl';
  function taalKiezer() {
    const vak = document.getElementById('taal-kiezer');
    if (!vak || vak.dataset.klaar) return;
    vak.dataset.klaar = '1';
    vak.classList.add('panel', 'form');
    vak.innerHTML = '<h3>Taal · Language</h3><p class="muted small">De taal van LANcelot, voor het bord en voor de schermen van de leerlingen. · The language of LANcelot, for the board and for the students\' screens.</p><div class="taal-raster" data-geen-vertaling></div>';
    const raster = vak.querySelector('.taal-raster');
    for (const t of TALEN) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary taal-keuze';
      b.setAttribute('aria-pressed', String(t.id === taalNu));
      b.innerHTML = `<span class="taal-vlag" aria-hidden="true">${t.vlag}</span><strong>${t.naam}</strong>`;
      b.addEventListener('click', () => {
        if (t.id === taalNu || !window.Ui.hostSocket) return;
        window.Ui.hostSocket.emit('taal-zet', t.id);
      });
      raster.appendChild(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', taalKiezer);
  else taalKiezer();

  // ---------- Pauzeknop ----------
  // De leerkracht zet de klas stil. Dan staat op dit scherm de klok stil: Date.now, performance.now,
  // requestAnimationFrame en de timers wachten tot de pauze voorbij is. Zo bevriest elk spel vanzelf,
  // en loopt het daarna verder zonder sprong. Leerlingen zien een slot, het bord krijgt de knop "Verder".
  const echt = {
    now: Date.now.bind(Date), perf: performance.now.bind(performance),
    raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window),
    st: window.setTimeout.bind(window), ct: window.clearTimeout.bind(window),
    si: window.setInterval.bind(window), ci: window.clearInterval.bind(window),
  };
  const Pauze = (() => {
    let sinds = 0;   // performance-tijd waarop de pauze hier begon, 0 = geen pauze
    let stil = 0;    // hoe lang alle pauzes samen duurden
    let host = false;
    let hostSocket = null;
    let scherm = null;
    let tekstVeld = null;
    const timers = new Map();
    const wacht = new Set();
    const frames = new Map();
    const geluid = [];
    let volgnr = 0;

    // De klokdatum (Date.now) volgt de server. Bij de pauzeknop staat ook de server stil; bij de Vragenstorm
    // niet: dan loopt de datum gewoon door (datumMee) en staan alleen beelden, timers en spelklok hier stil.
    let stilDatum = 0;
    let datumMee = false;
    Date.now = () => echt.now() - stilDatum - (sinds && !datumMee ? echt.perf() - sinds : 0);
    performance.now = () => (sinds || echt.perf()) - stil;

    // Beelden: een frame dat tijdens de pauze valt, wacht tot erna.
    function beeld(id) {
      const f = frames.get(id);
      f.echt = echt.raf(t => {
        if (sinds) { f.echt = 0; return; }
        frames.delete(id);
        f.cb(t - stil);
      });
    }
    window.requestAnimationFrame = cb => { const id = ++volgnr; frames.set(id, { cb }); beeld(id); return id; };
    window.cancelAnimationFrame = id => { const f = frames.get(id); if (f) { if (f.echt) echt.caf(f.echt); frames.delete(id); } };

    // Timers: aflopen op de stilstaande klok.
    function plan(id) {
      const t = timers.get(id);
      t.echt = echt.st(() => af(id), Math.max(0, t.op - Date.now()));
    }
    function af(id) {
      const t = timers.get(id);
      if (!t) return;
      t.echt = 0;
      if (sinds) return wacht.add(id);
      if (Date.now() < t.op) return plan(id);
      timers.delete(id);
      t.fn(...t.args);
    }
    window.setTimeout = (fn, ms, ...args) => {
      if (typeof fn !== 'function') return 0;
      const id = ++volgnr;
      timers.set(id, { fn, args, op: Date.now() + Math.max(0, Number(ms) || 0) });
      plan(id);
      return id;
    };
    window.setInterval = (fn, ms, ...args) => {
      if (typeof fn !== 'function') return 0;
      const id = ++volgnr;
      timers.set(id, { iv: echt.si(() => { if (!sinds) fn(...args); }, ms) });
      return id;
    };
    window.clearTimeout = window.clearInterval = id => {
      const t = timers.get(id);
      if (!t) return;
      timers.delete(id);
      wacht.delete(id);
      if (t.iv) echt.ci(t.iv);
      if (t.echt) echt.ct(t.echt);
    };

    // Geluid van de spellen (motor, muziek) zwijgt tijdens de pauze.
    for (const naam of ['AudioContext', 'webkitAudioContext']) {
      const AC = window[naam];
      if (typeof AC !== 'function') continue;
      window[naam] = class extends AC {
        constructor(...a) { super(...a); geluid.push(this); }
        resume() { return sinds ? Promise.resolve() : super.resume(); }
      };
    }

    // Toetsen gaan niet naar het spel; loslaten wel, zodat er geen toets blijft "hangen".
    // Elke knop met data-pauze zet de klas op pauze (startscherm, Klaseiland).
    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest('[data-pauze]')) stuur(true, '');
    });

    window.addEventListener('keydown', e => {
      if (sinds && !(binnen && binnen.contains(e.target))) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);

    function bouw() {
      scherm = document.createElement('div');
      scherm.className = 'pauze-scherm' + (host ? ' pauze-bord' : '');
      scherm.setAttribute('role', 'alertdialog');
      scherm.innerHTML = '<div class="pauze-inhoud"><img class="pauze-slot" src="/img/icons/pauze.webp" alt="">'
        + '<h2>Even pauze</h2><p class="pauze-tekst"></p></div>';
      if (host) {
        const extra = document.createElement('div');
        extra.className = 'pauze-host';
        extra.innerHTML = '<p class="muted">Alle schermen staan stil. Een bericht voor de leerlingen (mag leeg):</p>'
          + '<div class="pauze-snel"></div><form class="pauze-form"><input maxlength="120" placeholder="Eigen bericht…"><button class="secondary">Toon</button></form>'
          + '<button class="pauze-verder">Verder spelen</button>';
        for (const t of ['Kijk naar het bord', 'Luister even', 'Handen omhoog', 'Ruim op']) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'secondary';
          b.textContent = t;
          b.addEventListener('click', () => stuur(true, t));
          extra.querySelector('.pauze-snel').appendChild(b);
        }
        tekstVeld = extra.querySelector('input');
        extra.querySelector('form').addEventListener('submit', e => { e.preventDefault(); stuur(true, tekstVeld.value); });
        extra.querySelector('.pauze-verder').addEventListener('click', () => stuur(false));
        scherm.querySelector('.pauze-inhoud').appendChild(extra);
      }
      document.body.appendChild(scherm);
    }

    // De klok op dit scherm stilzetten of weer laten lopen. binnen: het venster dat toetsen wel mag krijgen.
    let binnen = null;
    let storm = false; // de Vragenstorm zet alleen dit scherm stil, de pauzeknop de hele klas
    // Een stuk stilstand afsluiten en meteen een nieuw beginnen (de pauzeknop tijdens een Vragenstorm of omgekeerd).
    function wissel(mee) {
      if (!sinds || datumMee === mee) return;
      const d = echt.perf() - sinds;
      stil += d;
      if (!datumMee) stilDatum += d;
      sinds = echt.perf();
      datumMee = mee;
    }
    function vries(aan, venster, mee = false) {
      if (aan) {
        binnen = venster;
        if (sinds) return wissel(mee);
        datumMee = mee;
        sinds = echt.perf();
        for (const a of geluid) if (a.state === 'running') a.suspend();
        if (document.activeElement && !(venster && venster.contains(document.activeElement))) document.activeElement.blur();
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      } else if (sinds) {
        const d = echt.perf() - sinds;
        stil += d;
        if (!datumMee) stilDatum += d;
        sinds = 0;
        datumMee = false;
        for (const a of geluid) if (a.state === 'suspended') a.resume();
        for (const id of [...frames.keys()]) if (!frames.get(id).echt) beeld(id);
        const lijst = [...wacht];
        wacht.clear();
        for (const id of lijst) if (timers.has(id)) plan(id);
      }
    }

    function zet(st) {
      const aan = !!(st && st.aan);
      const tekst = (st && st.tekst) || '';
      if (aan) {
        if (!scherm) bouw();
        scherm.querySelector('.pauze-tekst').textContent = tekst || (host ? '' : 'Kijk naar de leerkracht.');
        scherm.classList.add('aan');
        vries(true, scherm);
      } else if (scherm && scherm.classList.contains('aan')) {
        scherm.classList.remove('aan');
        if (tekstVeld) tekstVeld.value = '';
        if (storm) { binnen = storm; wissel(true); }
        else vries(false);
      }
    }

    function stuur(aan, tekst) {
      if (hostSocket) hostSocket.emit('pauze-zet', { aan, tekst });
    }

    return {
      volg(socket, isHost) {
        if (isHost) { host = true; hostSocket = hostSocket || socket; }
        socket.on('pauze', zet);
      },
      // Voor de knop op het bord.
      start: () => stuur(true, ''),
      // Vragenstorm: alleen dit scherm stil, met het vragenvenster erboven (de pauzeknop gaat voor).
      storm(aan, venster) {
        storm = aan ? venster : false;
        const pauzeAan = scherm && scherm.classList.contains('aan');
        if (aan) vries(true, pauzeAan ? scherm : venster, !pauzeAan);
        else if (!(scherm && scherm.classList.contains('aan'))) vries(false);
      },
      get aan() { return !!sinds; },
    };
  })();

  // ---------- Verbinding kwijt ----------
  const balk = document.createElement('div');
  balk.className = 'ui-verbinding hidden';
  balk.setAttribute('role', 'status');
  let toon = null;
  let weg = null;
  let kwijt = false;

  function zet(tekst, ok) {
    balk.textContent = tekst;
    balk.classList.toggle('ok', !!ok);
    balk.classList.remove('hidden');
    if (!balk.isConnected) document.body.appendChild(balk);
  }

  let extern = false;
  // Een gekoppelde bureau-pc: een klein merkje, en na ontkoppelen terug naar de koppelpagina.
  function schermInfo(socket) {
    socket.on('scherm-info', info => {
      extern = !!(info && info.extern);
      if (!extern || document.querySelector('.scherm-merk') || /print|fiche/.test(location.pathname)) return;
      const merk = document.createElement('div');
      merk.className = 'scherm-merk';
      merk.textContent = `🖥️ ${info.naam || 'Bureau-pc'} · gekoppeld met het digibord`;
      document.body.appendChild(merk);
      // Even tonen, dan weg: het mag niets van een spel of lijst verbergen.
      echt.st(() => merk.remove(), 8000);
    });
    socket.on('scherm-ontkoppeld', () => { location.href = '/koppel'; });
  }

  function volg(socket, opts) {
    const host = !!(opts && opts.query && opts.query.role === 'host');
    socket.on('disconnect', reden => {
      // Zelf afgesloten (pagina verlaten): geen melding.
      if (reden === 'io client disconnect') return;
      echt.ct(weg);
      echt.ct(toon);
      // Even wachten: een korte hapering hoeft niemand te zien.
      toon = echt.st(() => {
        kwijt = true;
        zet(host
          ? `Verbinding met LANcelot kwijt. Draait LANcelot nog op ${extern ? 'het digibord' : 'deze pc'}? We proberen het opnieuw…`
          : 'Verbinding kwijt. Blijf even wachten, we proberen het opnieuw…');
      }, 1500);
    });
    socket.on('connect', () => {
      echt.ct(toon);
      if (!kwijt) return;
      kwijt = false;
      zet('Weer verbonden!', true);
      weg = echt.st(() => balk.classList.add('hidden'), 2000);
    });
  }

  function vragenstorm(socket, st) {
    window.Ui.stormSocket = socket;
    if (window.Vragenstorm) return window.Vragenstorm(st);
    window.Ui.stormStart = st;
    if (document.querySelector('script[src^="/js/vragenstorm.js"]')) return;
    const s = document.createElement('script');
    s.src = '/js/vragenstorm.js';
    document.body.appendChild(s);
  }

  // Vanzelf bijwerken gebeurt alleen als er niemand met LANcelot bezig is: elk leerkrachtenscherm meldt of het in beeld
  // staat en, hooguit om de halve minuut, dat er iemand klikte, tikte of typte. Meer niet.
  function meldGebruik(socket) {
    let laatst = 0;
    const zichtbaar = () => document.visibilityState !== 'hidden';
    const meld = invoer => socket.emit('in-gebruik', { zichtbaar: zichtbaar(), invoer });
    const invoer = () => {
      const nu = Date.now();
      if (nu - laatst < 30000) return;
      laatst = nu;
      meld(true);
    };
    for (const e of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(e, invoer, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => meld(zichtbaar()));
    socket.on('connect', () => meld(false));
  }

  // De knop "Namen" op elk leerkrachtenscherm (niet op de afdrukbladen en niet bij Proberen als leerling).
  function namenKnop(socket) {
    if (window.Ui.hostSocket || /print|fiche|proberen|weekrapport|bingel/.test(location.pathname)) return;
    window.Ui.hostSocket = socket;
    const laad = () => {
      const s = document.createElement('script');
      s.src = '/js/namen-host.js';
      document.body.appendChild(s);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', laad);
    else laad();
  }

  // ---------- Bord en bureau-pc gelijk ----------
  // Is er een bureau-pc gekoppeld, dan tonen beide leerkrachtenschermen hetzelfde: open je een pagina, klik je een knop,
  // kies je iets in een lijst of typ je in een veld, dan doet het andere scherm meteen mee (in beide richtingen).
  // Het andere scherm speelt alleen na wat je zag: wat het daarbij naar LANcelot zou sturen (een spel starten, iets bewaren,
  // de AI vragen...) gaat niet nog eens, dat deed het eerste scherm al. Opvragen (lijsten, details) mag wel.
  // Privé blijft privé: zorg, klaslijst, opvolgen, rapport, brieven en surfgeschiedenis komen nooit vanzelf op het bord.
  // Aan of uit in Instellingen › Bureau-pc.
  const SP_PRIVE = /^\/(zorg|zorg-fiche|opvolgen|klas|lezen|zegelrol|postduif|chromebooks|licentie|welkom|koppel)\/?$|print|proberen|weekrapport|bingel/;
  const SP_LEES = /(-get|-view|-detail|-lijst|-inhoud|-voorbeeld|-bronnen|-laad|-lees|-overzicht|-status|-standen|-afnames|-boeken|-suggest)$|^(vandaag|addresses|adressen|klas-namen|klas-bezet|klassen-get|sessie-get|sessies-get|namen-lijst|hulp-lijst|rk-list|rk-peek|kr-lijst|zw-dagen|zw-roosters|zw-doelen|uitleg-spellen|in-gebruik|hier|toestel-stand|tk-live|sp-[a-z]+)$/;
  const sp = { socket: null, aan: true, bezig: false, tot: 0, weg: false };
  const spHoofd = () => window.top === window && !window.opener;
  const spPad = () => location.pathname + location.search;
  const spPrive = () => SP_PRIVE.test(location.pathname);
  // Een link naar een privé pagina (bv. 🌐 Chromebooks in Namen) loopt niet mee als klik: die pagina blijft op dit scherm.
  const spPriveLink = el => {
    const a = el && el.closest && el.closest('a[href]');
    if (!a) return false;
    try { return SP_PRIVE.test(new URL(a.getAttribute('href'), location.href).pathname); } catch { return false; }
  };
  // Wat het andere scherm naspeelt, stuurt het niet opnieuw naar LANcelot (behalve opvragen).
  const spNaspel = () => Date.now() < sp.tot;
  function spEmit(socket) {
    const emit = socket.emit;
    socket.emit = function (naam, ...rest) {
      if (spNaspel() && !SP_LEES.test(String(naam))) return socket;
      return emit.call(this, naam, ...rest);
    };
  }
  if (typeof window.fetch === 'function') {
    const f = window.fetch;
    window.fetch = function (bron, opt) {
      const m = String((opt && opt.method) || (bron && bron.method) || 'GET').toUpperCase();
      if (spNaspel() && m !== 'GET' && m !== 'HEAD') return new Promise(() => {});
      return f.apply(this, arguments);
    };
  }
  // Een element terugvinden op het andere scherm: vanaf het dichtste id, dan per stap het hoeveelste kind met dezelfde tag en klassen.
  function spSoort(el) { return el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).sort().join('.') : ''); }
  function spWeg(el) {
    const stap = [];
    while (el && el !== document.body) {
      if (el.id && document.querySelectorAll(`[id="${CSS.escape(el.id)}"]`).length === 1) return ['#' + el.id, ...stap];
      const p = el.parentElement;
      if (!p) return null;
      const soort = spSoort(el);
      stap.unshift([soort, [...p.children].filter(c => spSoort(c) === soort).indexOf(el)]);
      el = p;
    }
    return el ? ['body', ...stap] : null;
  }
  function spVind(weg) {
    if (!Array.isArray(weg) || !weg.length) return null;
    let el = weg[0] === 'body' ? document.body : document.getElementById(String(weg[0]).slice(1));
    for (const s of weg.slice(1)) {
      if (!el || !Array.isArray(s)) return null;
      el = [...el.children].filter(c => spSoort(c) === s[0])[s[1]];
    }
    return el || null;
  }
  const spTekst = el => ((el.closest && el.closest('button, a, [role=button], summary, .tile, .realm')) || el).textContent.replace(/\s+/g, ' ').trim().slice(0, 60);
  const spVeld = el => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  const spMarkeer = () => { try { sessionStorage.setItem('lancelot-gevolgd', String(Date.now())); } catch { /* geen opslag */ } };
  function spDoe(d) {
    if (!sp.aan || !spHoofd() || sp.weg || !d || d.pad !== spPad()) return;
    const el = d.weg && d.weg[0] === 'venster' ? document.body : spVind(d.weg);
    if (!el || !el.isConnected) return;
    if (d.soort === 'scroll') {
      // Scrollen: naar dezelfde plek in verhouding (de schermen zijn niet even groot). Daarvoor hoeft niets stil te liggen.
      const doel = d.weg[0] === 'venster' ? document.scrollingElement || document.documentElement : el;
      sp.scrollTot = Date.now() + 500;
      doel.scrollTop = Math.round(Math.max(0, Math.min(1, +d.waarde || 0)) * (doel.scrollHeight - doel.clientHeight));
      return;
    }
    sp.bezig = true;
    sp.tot = Date.now() + 1500;
    spMarkeer();
    try {
      if (d.soort === 'klik') {
        if (spTekst(el) !== d.tekst || spPriveLink(el)) return;
        el.click();
      } else if (spVeld(el)) {
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!d.aan;
        else el.value = String(d.waarde == null ? '' : d.waarde);
        el.dispatchEvent(new Event(d.soort === 'input' ? 'input' : 'change', { bubbles: true }));
      }
    } finally {
      sp.bezig = false;
    }
  }
  function spStuur(d) {
    if (!sp.socket || !sp.aan || sp.bezig || !spHoofd() || spPrive()) return;
    sp.socket.emit('sp-doe', { pad: spPad(), ...d });
  }
  function gelijkLopen(socket) {
    if (sp.socket || !spHoofd()) return;
    sp.socket = socket;
    let gemeld = false;
    // Weg van deze pagina: onthouden, zodat de volgende pagina weet dat ze binnen LANcelot geopend werd (ook met Terug).
    addEventListener('beforeunload', () => {
      sp.weg = true;
      try { sessionStorage.setItem('lancelot-van', String(Date.now())); } catch { /* geen opslag */ }
    });
    // Terug of Vooruit in de browser (of het pijltje terug): de pagina komt vaak uit het geheugen van de browser, zonder
    // opnieuw te laden. Ook dan melden waar je nu bent, zodat het andere scherm mee teruggaat.
    const meldHier = hash => { if (sp.aan && !spPrive()) socket.emit('sp-pagina', { pad: spPad() + location.hash, hash }); };
    addEventListener('pageshow', e => {
      if (!e.persisted) return;
      sp.weg = false;
      let gevolgd = 0;
      try { gevolgd = +sessionStorage.getItem('lancelot-gevolgd') || 0; sessionStorage.removeItem('lancelot-gevolgd'); } catch { /* geen opslag */ }
      if (Date.now() - gevolgd < 8000) return void socket.emit('sp-waar');
      if (socket.connected) meldHier(false);
      else socket.once('connect', () => meldHier(false));
    });
    // Terug binnen dezelfde pagina (bv. van een rijk naar Start): het adres verandert alleen achter het #.
    addEventListener('popstate', () => meldHier(true));
    // Een echte klik of toets op dit scherm: dan is het niet meer aan het naspelen.
    // Scrollen loopt mee, maar alleen als hier iemand scrolde (wiel, vinger, toetsen, schuifbalk), niet als dit scherm zelf meeschoof.
    let echtScrol = 0;
    for (const e of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(e, ev => { if (ev.isTrusted) echtScrol = Date.now(); }, { capture: true, passive: true });
    const scrolWacht = new Map();
    document.addEventListener('scroll', e => {
      if (Date.now() - echtScrol > 1500 || Date.now() < (sp.scrollTot || 0)) return;
      const t = e.target;
      const venster = t === document || t === document.documentElement || t === document.body || t === document.scrollingElement;
      const doel = venster ? (document.scrollingElement || document.documentElement) : t;
      if (!doel || doel.nodeType !== 1 || (!venster && doel.closest('[data-niet-gelijk]'))) return;
      const sleutel = venster ? 'venster' : doel;
      if (scrolWacht.has(sleutel)) return;
      // Hooguit vijf keer per seconde: licht voor het netwerk, en toch vlot genoeg om mee te lezen.
      scrolWacht.set(sleutel, echt.st(() => {
        scrolWacht.delete(sleutel);
        const ruimte = doel.scrollHeight - doel.clientHeight;
        if (ruimte <= 0) return;
        const weg = venster ? ['venster'] : spWeg(doel);
        if (weg) spStuur({ soort: 'scroll', weg, waarde: String(doel.scrollTop / ruimte) });
      }, 200));
    }, { capture: true, passive: true });
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, ev => {
      if (!ev.isTrusted) return;
      sp.tot = 0;
      try { sessionStorage.removeItem('lancelot-gevolgd'); } catch { /* geen opslag */ }
    }, true);
    socket.on('sp-aan', aan => { sp.aan = aan !== false; });
    socket.on('connect', () => {
      socket.emit('sp-mee');
      if (gemeld) return;
      gemeld = true;
      // Deze pagina melden, tenzij ze opnieuw geladen werd, zelf meeliep, of zonder klik binnen LANcelot geopend werd.
      let gevolgd = 0;
      let van = 0;
      try {
        gevolgd = +sessionStorage.getItem('lancelot-gevolgd') || 0;
        van = +sessionStorage.getItem('lancelot-van') || 0;
        sessionStorage.removeItem('lancelot-gevolgd');
        sessionStorage.removeItem('lancelot-van');
      } catch { /* geen opslag */ }
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      const binnen = Date.now() - van < 15000 || (document.referrer && document.referrer.startsWith(location.origin));
      // Liep dit scherm mee: kijken of het andere scherm intussen nog verder ging (bv. Terug naar een andere pagina).
      if (Date.now() - gevolgd < 8000) return void socket.emit('sp-waar');
      if ((nav && nav.type === 'reload') || !binnen || spPrive()) return;
      if (sp.aan) socket.emit('sp-pagina', { pad: spPad() + location.hash });
    });
    socket.on('sp-pagina', d => {
      const pad = d && String(d.pad || '');
      if (!sp.aan || sp.weg || !/^\/(?!\/)/.test(pad)) return;
      const zonderHash = pad.replace(/#.*$/, '');
      if (zonderHash === spPad()) {
        // Zelfde pagina, ander deel (Terug binnen de pagina): alleen het # aanpassen, de pagina luistert daarnaar.
        const hash = pad.slice(zonderHash.length);
        if (d.hash && hash !== location.hash) {
          history.pushState(null, '', pad);
          dispatchEvent(new HashChangeEvent('hashchange'));
        }
        return;
      }
      spMarkeer();
      sp.weg = true;
      location.href = pad;
    });
    socket.on('sp-doe', spDoe);
    document.addEventListener('click', e => {
      const t = e.target;
      // Terug (#to-home) loopt mee als pagina, niet als klik: elk scherm heeft zijn eigen vorige pagina.
      if (!t || !t.closest || (!e.isTrusted && spNaspel()) || t.tagName === 'CANVAS' || spVeld(t) || t.closest('label, .scherm-merk, #to-home, [data-niet-gelijk]')) return;
      const a = t.closest('a[href]');
      if (a && (a.hasAttribute('download') || a.target === '_blank' || spPriveLink(a))) return;
      const weg = spWeg(t);
      if (weg) spStuur({ soort: 'klik', weg, tekst: spTekst(t) });
    }, true);
    for (const soort of ['input', 'change']) document.addEventListener(soort, e => {
      const t = e.target;
      if (!spVeld(t) || !e.isTrusted || t.type === 'password' || t.type === 'file' || t.closest('[data-niet-gelijk]')) return;
      if (soort === 'input' && (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT')) return;
      const weg = spWeg(t);
      if (weg) spStuur({ soort, weg, waarde: t.value, aan: t.checked });
    }, true);
  }

  if (typeof window.io === 'function') {
    const io = window.io;
    window.io = Object.assign(function (...args) {
      // De verbinding zelf gebruikt de echte timers: die mag niet stilvallen tijdens een pauze.
      const i = args.findIndex(a => a && typeof a === 'object');
      if (i >= 0) args[i] = { ...args[i], useNativeTimers: true };
      else args.push({ useNativeTimers: true });
      const opts = args.find(a => a && typeof a === 'object');
      const socket = io(...args);
      volg(socket, opts);
      const isHost = !!(opts.query && opts.query.role === 'host');
      Pauze.volg(socket, isHost);
      socket.on('uitleg', u => u && toonUitleg(u));
      socket.on('thema', zetThema);
      // Een andere skin gekozen: andere beelden, dus dit scherm opnieuw laden.
      // Een leerling met een eigen thema heeft geen data-skin: dan telt de skin van het bord (data-bordskin, leerling-thema.js).
      const bordSkin = () => document.documentElement.dataset.skin || document.documentElement.dataset.bordskin || 'klassiek';
      socket.on('skin', id => { if (id && id !== bordSkin()) location.reload(); });
      // Een andere indeling gekozen (nieuw of zoals vroeger): dit scherm opnieuw laden.
      socket.on('indeling', id => { if (id && id !== document.documentElement.dataset.indeling) location.reload(); });
      // De eerste Chromebook met de extensie is verbonden: de Chromebook-knoppen verschijnen (html[data-cb]).
      socket.on('cb-verbonden', () => { document.documentElement.dataset.cb = 'ja'; });
      // Een andere taal gekozen: dit scherm opnieuw laden, dan komt het woordenboek mee.
      socket.on('taal', id => { if (id && id !== taalNu) location.reload(); });
      // Na een update (de server startte opnieuw): dit scherm laadt zichzelf opnieuw met de nieuwe versie.
      // Niet midden in het typen van een antwoord: dan wachten tot het veld de focus verliest.
      socket.on('server-start', id => {
        if (!id) return;
        if (!window.__lancelotStart) { window.__lancelotStart = id; return; }
        if (id === window.__lancelotStart) return;
        const herlaad = () => location.reload();
        const veld = document.activeElement;
        if (veld && /^(INPUT|TEXTAREA)$/.test(veld.tagName) && veld.value) veld.addEventListener('blur', herlaad, { once: true });
        else herlaad();
      });
      if (isHost) { spEmit(socket); namenKnop(socket); schermInfo(socket); meldGebruik(socket); gelijkLopen(socket); }
      // Vragenstorm: de leerkracht drukt op het bord, en elke leerling in het spel krijgt meteen een paar vragen.
      else {
        socket.on('storm', st => vragenstorm(socket, st));
        // De leerkracht klikte deze naam weg (buiten een spel): opnieuw kiezen wie je bent.
        socket.on('naam-weg', () => {
          try { localStorage.removeItem('lancelot-name'); } catch { /* geen opslag */ }
          location.reload();
        });
      }
      return socket;
    }, io);
  }

  // ---------- Uitleg na een fout antwoord ----------
  // De server stuurt { tekst, juist } in elk spel. Tik erop om hem weg te doen.
  const uitleg = document.createElement('div');
  uitleg.className = 'ui-uitleg hidden';
  uitleg.setAttribute('role', 'status');
  let uitlegWeg = null;
  uitleg.addEventListener('click', () => uitleg.classList.add('hidden'));

  function toonUitleg({ tekst, juist }) {
    if (!tekst) return;
    uitleg.innerHTML = '<b>Waarom?</b><span></span><small></small>';
    uitleg.children[1].textContent = tekst;
    uitleg.children[2].textContent = juist ? `Juist antwoord: ${juist}` : '';
    if (!uitleg.isConnected) document.body.appendChild(uitleg);
    uitleg.style.top = onderHud() + 'px';
    uitleg.classList.remove('hidden');
    // Opnieuw laten inschuiven, ook als er al een uitleg stond.
    uitleg.style.animation = 'none';
    void uitleg.offsetWidth;
    uitleg.style.animation = '';
    clearTimeout(uitlegWeg);
    uitlegWeg = setTimeout(() => uitleg.classList.add('hidden'), Math.min(11000, 4500 + 55 * tekst.length));
  }

  // In een spel staat bovenaan de balk met score, klok of harten: de uitleg komt daar net onder, niet erover.
  function onderHud() {
    let top = 12;
    for (const h of document.querySelectorAll('.ls-hud, .ak-hud, .sj-top, .du-versus, [class$="-hud"]')) {
      if (!h.getClientRects().length) continue;
      const r = h.getBoundingClientRect();
      if (r.height && r.top < 140 && r.bottom < innerHeight / 3) top = Math.max(top, Math.round(r.bottom) + 8);
    }
    return top;
  }

  // ---------- Getal typen ----------
  // Bij een getalvraag (res.typ === 'getal') vervangt een invulveld de antwoordknoppen in box.
  // kies(tekst) krijgt wat de leerling typte. Geeft het invulveld terug.
  function getal(box, kies) {
    box.innerHTML = `<form class="ui-getal"><input type="text" inputmode="decimal" autocomplete="off" maxlength="20" placeholder="Typ je antwoord" aria-label="Typ je antwoord"><button type="submit" class="gold">OK</button></form>`;
    const form = box.firstChild;
    const veld = form.querySelector('input');
    // Cijfers zijn hier om te typen, niet om een antwoord 1 tot 4 te kiezen of je ridder te sturen.
    for (const soort of ['keydown', 'keyup']) veld.addEventListener(soort, e => e.stopPropagation());
    form.addEventListener('submit', e => {
      e.preventDefault();
      const tekst = veld.value.trim();
      if (!tekst || veld.disabled) return;
      veld.disabled = true;
      form.querySelector('button').disabled = true;
      kies(tekst);
    });
    setTimeout(() => veld.focus({ preventScroll: true }), 50);
    return veld;
  }

  // Na het antwoord: groen of rood, met het juiste getal erbij als het fout was.
  function getalKlaar(veld, goed, juist) {
    const form = veld && veld.closest('form');
    if (!form) return;
    form.classList.add(goed ? 'goed' : 'fout');
    if (!goed && juist) {
      const p = document.createElement('p');
      p.className = 'ui-getal-juist';
      p.textContent = `Juist: ${juist}`;
      form.appendChild(p);
    }
  }

  // ---------- Vensters ----------
  // Ui.vraag(tekst, { ja, nee }) geeft een Promise met true/false. Ui.melding(tekst) toont enkel een tekst met OK.
  let open = Promise.resolve();

  function venster(tekst, knoppen) {
    const dlg = document.createElement('dialog');
    dlg.className = 'ui-venster';
    const p = document.createElement('p');
    p.textContent = tekst;
    const rij = document.createElement('div');
    rij.className = 'actions';
    dlg.append(p, rij);
    return new Promise(klaar => {
      let antwoord = false;
      for (const k of knoppen) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = k.tekst;
        if (k.klas) b.className = k.klas;
        b.addEventListener('click', () => { antwoord = k.waarde; dlg.close(); });
        rij.appendChild(b);
      }
      dlg.addEventListener('close', () => { dlg.remove(); klaar(antwoord); });
      document.body.appendChild(dlg);
      dlg.showModal();
      rij.lastChild.focus();
    });
  }

  // Eén venster tegelijk: een tweede wacht tot het eerste dicht is.
  function wachtrij(tekst, knoppen) {
    const beurt = open.then(() => venster(tekst, knoppen));
    open = beurt.catch(() => {});
    return beurt;
  }

  // Hulpbolletjes (?): er staat er maar één open, een klik ernaast sluit hem, en hij blijft binnen zijn paneel.
  document.addEventListener('click', e => {
    for (const d of document.querySelectorAll('details.hulp[open]')) if (!d.contains(e.target)) d.open = false;
  });
  document.addEventListener('toggle', e => {
    const d = e.target;
    if (!d.matches || !d.matches('details.hulp') || !d.open) return;
    const p = d.querySelector('p');
    p.style.left = '';
    const doos = (d.closest('.panel') || document.body).getBoundingClientRect();
    const r = p.getBoundingClientRect();
    const over = Math.min(r.right - doos.right + 8, r.left - Math.max(doos.left, 0) - 8);
    if (over > 0) p.style.left = `${-10 - over}px`;
  }, true);

  // Tabbladen: knoppen met data-tab in een .tabbalk tonen de elementen met dezelfde data-tab eronder.
  // Het laatst gekozen tabblad wordt onthouden (onder de naam `bewaar`).
  function tabs(balk, bewaar, bijWissel) {
    const knoppen = [...balk.querySelectorAll('[data-tab]')];
    const scope = balk.parentElement;
    const kies = naam => {
      if (!knoppen.some(k => k.dataset.tab === naam)) naam = knoppen[0].dataset.tab;
      for (const k of knoppen) {
        k.classList.toggle('on', k.dataset.tab === naam);
        if (k.dataset.tab === naam) k.setAttribute('aria-current', 'page');
        else k.removeAttribute('aria-current');
      }
      for (const el of scope.querySelectorAll('[data-tab]')) if (!balk.contains(el)) el.classList.toggle('tab-uit', el.dataset.tab !== naam);
      try { if (bewaar) localStorage.setItem(bewaar, naam); } catch {}
      if (bijWissel) bijWissel(naam);
    };
    for (const k of knoppen) k.addEventListener('click', () => kies(k.dataset.tab));
    let start = '';
    try { start = bewaar ? localStorage.getItem(bewaar) || '' : ''; } catch {}
    kies(start);
    return kies;
  }

  // ---------- Caps Lock = cijfers ----------
  // Op een azerty-toetsenbord (Chromebook, Belgisch Windows) geeft de bovenste rij zonder Shift &é"'(§è!çà.
  // Leerlingen zetten Caps Lock aan om vlot cijfers te typen: in elk tekstvak geeft die rij dan de cijfers.
  // e.code zegt welke toets het is, los van de indeling; op qwerty verandert er dus niets.
  function typVak(t) {
    if (!t || t.readOnly || t.disabled) return false;
    if (t.isContentEditable) return true;
    if (t.tagName === 'TEXTAREA') return true;
    return t.tagName === 'INPUT' && /^(text|search|number|tel|url|email|)$/.test(t.type || '');
  }
  function capsCijfer(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return '';
    const m = /^Digit(\d)$/.exec(e.code || '');
    if (!m || e.key === m[1] || e.key.length !== 1) return '';
    if (!e.getModifierState || !e.getModifierState('CapsLock')) return '';
    return m[1];
  }
  document.addEventListener('keydown', e => {
    const cijfer = capsCijfer(e);
    if (!cijfer || !typVak(e.target)) return;
    e.preventDefault();
    const t = e.target;
    // insertText houdt Ongedaan maken en het gewone input-event; lukt het niet, dan zelf invoegen.
    if (document.execCommand && document.execCommand('insertText', false, cijfer)) return;
    if (t.isContentEditable || typeof t.setRangeText !== 'function') return;
    try {
      const max = t.maxLength > 0 ? t.maxLength : Infinity;
      if (t.value.length - (t.selectionEnd - t.selectionStart) >= max) return;
      t.setRangeText(cijfer, t.selectionStart, t.selectionEnd, 'end');
    } catch { t.value += cijfer; }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);

  // ---------- Spatiebalk ----------
  // Op het bord drukt de spatiebalk de knop die nu de volgende stap zet (starten, antwoord tonen,
  // volgende ronde). Zo'n knop krijgt data-spatie; is er geen zichtbaar, dan doet de spatie gewoon niets bijzonders.
  function zichtbaar(el) { return !el.disabled && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; }
  document.addEventListener('keydown', e => {
    if (e.key !== ' ' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open], .pauze-scherm.aan')) return;
    const knop = [...document.querySelectorAll('[data-spatie]')].find(zichtbaar);
    if (!knop) return;
    e.preventDefault();
    knop.click();
  });
  document.addEventListener('DOMContentLoaded', () => {
    for (const k of document.querySelectorAll('[data-spatie]')) if (!k.title) k.title = 'Of druk op de spatiebalk';
  });

  // ---------- Snel naar ----------
  // Op elk leerkrachtenscherm naast het logo: de vijf rijken (het logo zelf is Start) en ⚙️ Instellingen. Zo ben je als leerkracht met één klik overal.
  // Het rijk waar je nu bent, licht op. Loopt er een spel, dan eerst even vragen (het spel loopt gewoon door).
  // In de Store-versie heet het vijfde rijk "Mijn klas" (zonder De Kronieken).
  // Gewone woorden: wat je er doet, niet hoe het rijk heet.
  // Nieuwe indeling (Jorn 4 dec, html[data-indeling=nieuw]): vier deuren in de volgorde van je dag, en zoeken.
  const NIEUW = document.documentElement.dataset.indeling === 'nieuw';
  const DEUREN = [['voorbereiden', 'Voorbereiden'], ['les', 'Les'], ['opvolgen', 'Opvolgen'], ['klas', 'Klas']];
  const DEUR_IC = { voorbereiden: 'maken', les: 'les', opvolgen: 'resultaten', klas: 'huis' };
  const DEUR_PAD = {
    voorbereiden: ['oefenblad', 'proef', 'reeks', 'taken'],
    les: ['rondetafel', 'kringgesprek', 'wapenkamer', 'zonnewijzer', 'kronieken', 'chromebooks', 'live', 'runenraadsel', 'ontdek-beheer'],
    opvolgen: ['opvolgen', 'zorg', 'lezen', 'zegelrol', 'postduif'],
    klas: ['klas'],
    geen: ['host', 'netwerk', 'welkom', 'privacy', 'koppel'],
  };
  const DEUR_VAN_RIJK = { arena: 'les', tafel: 'les', wapenkamer: 'les', smidse: 'voorbereiden', kronieken: 'opvolgen' };
  const RIJKEN = [['arena', 'Spelen', 'arena'], ['tafel', 'Peilen', 'ronde-tafel'], ['smidse', 'Maken', 'smidse'], ['wapenkamer', 'Klastools', 'wapenkamer'],
    window.LANCELOT_STORE ? ['kronieken', 'Mijn klas', 'burcht'] : ['kronieken', 'Lesgeven', 'kronieken']];
  const PAD_RIJK = {
    tafel: ['rondetafel', 'kringgesprek', 'ontdek-beheer', 'runenraadsel'],
    smidse: ['oefenblad', 'proef', 'reeks'],
    wapenkamer: ['wapenkamer', 'chromebooks'],
    kronieken: ['kronieken', 'zonnewijzer', 'inbeeld', 'zegelrol', 'postduif', ...(window.LANCELOT_STORE ? ['klas', 'zorg', 'taken', 'opvolgen', 'lezen'] : [])],
    geen: ['host', 'netwerk', 'welkom', 'privacy', 'koppel', ...(window.LANCELOT_STORE ? [] : ['klas', 'zorg', 'taken', 'opvolgen', 'lezen'])],
  };
  function rijkHier() {
    const pad = location.pathname.replace(/^\/+/, '') || 'host';
    if (NIEUW) {
      if (pad === 'host') { const h = location.hash.slice(1); return DEUR_VAN_RIJK[h] || h; }
      if (pad === 'klas' && /^#(doelen|logboek)/.test(location.hash)) return 'opvolgen'; // Doelen en Logboek horen bij Opvolgen
      if (pad === 'chromebooks' && !location.search.includes('schermen')) return ''; // Chromebook-instellingen: via Instellingen
      for (const [r, paden] of Object.entries(DEUR_PAD)) if (paden.includes(pad)) return r === 'geen' ? '' : r;
      return 'les'; // de spellen
    }
    if (pad === 'host') return location.hash.slice(1);
    for (const [r, paden] of Object.entries(PAD_RIJK)) if (paden.includes(pad)) return r === 'geen' ? '' : r;
    return 'arena'; // alle andere leerkrachtenschermen met een topbalk zijn spellen
  }
  // Simpele lijn-iconen in de kopbalk (de geschilderde beelden staan op de grote tegels).
  const KOP_IC = { arena: 'spelen', tafel: 'peilen', smidse: 'maken', wapenkamer: 'klastools', kronieken: window.LANCELOT_STORE ? 'namen' : 'lesgeven' };
  // Zoeken in de kopbalk: typ een naam, een toets, een quiz, een oefenblad of een plek (Timer, Rapporten...).
  // Je zoekt op wie of wat, nooit op waar. De lijsten komen één keer van de server zodra je begint te typen.
  const PLEKKEN = [['Quizzen', '/host?bibliotheek'], ['Oefenbladen', '/oefenblad'], ['Toetsen', '/proef'], ['Reeks per les', '/reeks'],
    ['Taak geven', '/taken'], ['Gegeven taken', '/taken'], ['Planning', '/zonnewijzer', 1], ['Dagplanning', '/zonnewijzer', 1], ['Mijn methodes', '/kronieken', 1], ['Bordboeken', '/kronieken', 1],
    ['Peilingen', '/rondetafel'], ['Kringgesprek', '/kringgesprek'], ['Spelen', '/host#arena'], ['Klastools', '/host#wapenkamer'],
    ['Leerling kiezen', '/wapenkamer#lot'], ['Groepjes', '/wapenkamer#banieren'], ['Timer', '/wapenkamer#zandloper'], ['Klastaken', '/wapenkamer#wachtlijst'],
    ['Geluidsmeter', '/wapenkamer#stilte'], ['Stoplicht', '/wapenkamer#werklicht'], ['Dobbelstenen', '/wapenkamer#runensteen'], ['Opdracht', '/wapenkamer#heraut'],
    ['Klasindeling', '/wapenkamer#indeling'], ['Live', '/live'], ['Hulp', '/live'], ...(document.documentElement.dataset.cb === 'nee' ? [] : [['Schermen', '/chromebooks?schermen'], ['Chromebooks', '/chromebooks']]), ['Chromebooks verbinden', '/host?instellingen=chromebooks'], ['Opvolgen', '/opvolgen'],
    ['Toetsen verbeteren', '/proef#resultaten'], ['Zorg', '/zorg'], ['Doelen', '/klas#doelen'], ['Logboek', '/klas#logboek'], ['Lezen', '/lezen'],
    ['Rapporten', '/zegelrol', 1], ['Brief voor thuis', '/postduif', 1], ['Mijn klas', '/klas'], ['Toetsen mailen', '/klas#mail'], ['Het Klaseiland', '/klaseiland'],
    ['Het rijk van Lancelot', '/ontdek-beheer'], ['Het Runenraadsel', '/runenraadsel'], ['Instellingen', '/host?instellingen'], ['Netwerk werkt niet?', '/netwerk']];
  const plat = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function zoekBouw(groep) {
    const t = x => (window.I18n ? I18n.t(x) : x);
    const vak = document.createElement('div');
    vak.className = 'kop-zoek';
    vak.setAttribute('data-niet-gelijk', '');
    vak.innerHTML = '<input type="search" autocomplete="off" spellcheck="false"><ul class="kop-zoek-lijst hidden" role="listbox"></ul>';
    const inp = vak.querySelector('input');
    const lijst = vak.querySelector('ul');
    inp.placeholder = t('Zoek een naam of toets…');
    inp.setAttribute('aria-label', t('Zoeken'));
    groep.before(vak);
    let bron = null, vraagt = false, treffers = [], keuze = 0;
    const laad = () => {
      if (bron || vraagt || !window.Ui.hostSocket) return;
      vraagt = true;
      window.Ui.hostSocket.emit('zoek-bronnen', null, res => { vraagt = false; if (res && !res.error) { bron = res; teken(); } });
    };
    const SOORT = { leerling: ['👤', 'Leerling'], plek: ['➜', 'Ga naar'], toets: ['📝', 'Toets'], quiz: ['❓', 'Quiz'], blad: ['📄', 'Oefenblad'] };
    function teken() {
      const q = plat(inp.value.trim());
      treffers = [];
      if (q) {
        const past = x => plat(x).includes(q);
        if (bron) for (const n of bron.klas || []) if (past(n)) treffers.push({ soort: 'leerling', naam: n, url: `/live?naam=${encodeURIComponent(n)}` });
        for (const [naam, url, kron] of PLEKKEN) if (!(kron && window.LANCELOT_STORE) && (past(naam) || past(t(naam)))) treffers.push({ soort: 'plek', naam: t(naam), url });
        if (bron) {
          for (const x of bron.toetsen || []) if (past(x.t)) treffers.push({ soort: 'toets', naam: x.t, extra: x.m, url: `/proef?bewerk=${encodeURIComponent(x.f)}` });
          for (const x of bron.quizzen || []) if (past(x.t)) treffers.push({ soort: 'quiz', naam: x.t, extra: x.m, url: `/host?bewerk=${encodeURIComponent(x.f)}` });
          for (const x of bron.bladen || []) if (past(x.t)) treffers.push({ soort: 'blad', naam: x.t, extra: x.m, url: `/oefenblad?bewerk=${encodeURIComponent(x.f)}` });
        }
        treffers = treffers.slice(0, 14);
      }
      keuze = 0;
      lijst.replaceChildren(...treffers.map((r, i) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.className = i === keuze ? 'on' : '';
        const [ic, wat] = SOORT[r.soort];
        const b = document.createElement('span');
        b.textContent = r.naam;
        const k = document.createElement('small');
        k.textContent = `${t(wat)}${r.extra ? ` · ${r.extra}` : ''}`;
        li.append(`${ic} `, b, k);
        li.addEventListener('mousedown', e => { e.preventDefault(); ga(r); });
        return li;
      }));
      if (q && !treffers.length) {
        const li = document.createElement('li');
        li.className = 'leeg';
        li.textContent = bron ? t('Niets gevonden') : t('Even zoeken…');
        lijst.append(li);
      }
      lijst.classList.toggle('hidden', !q);
    }
    function ga(r) {
      inp.value = '';
      lijst.classList.add('hidden');
      inp.blur();
      if (location.pathname === '/host' && window.snelNaar && /^\/host#/.test(r.url)) return window.snelNaar(r.url.split('#')[1]);
      location.href = r.url;
    }
    inp.addEventListener('focus', laad);
    inp.addEventListener('input', () => { laad(); teken(); });
    inp.addEventListener('blur', () => setTimeout(() => lijst.classList.add('hidden'), 150));
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') { inp.value = ''; teken(); inp.blur(); }
      else if (e.key === 'Enter' && treffers[keuze]) { e.preventDefault(); ga(treffers[keuze]); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && treffers.length) {
        e.preventDefault();
        keuze = (keuze + (e.key === 'ArrowDown' ? 1 : treffers.length - 1)) % treffers.length;
        [...lijst.children].forEach((li, i) => li.classList.toggle('on', i === keuze));
      }
    });
  }
  let snelMarkeer = () => {};
  function snelmenu() {
    const brand = document.querySelector('.topbar > .brand');
    if (!brand || document.body.classList.contains('player') || /^\/koppel/.test(location.pathname)) return;
    const nav = document.createElement('nav');
    nav.className = 'snelmenu';
    nav.setAttribute('aria-label', 'Snel naar');
    nav.innerHTML = NIEUW ? `${DEUREN.map(([id, naam]) => `<a href="${id === 'klas' ? '/klas' : `/host#${id}`}" data-rijk="${id}" title="${naam}"><i class="ic ic-${DEUR_IC[id]}" aria-hidden="true"></i><span>${naam}</span></a>`).join('')}<a href="/host?instellingen" class="snel-inst" data-inst="1" title="Instellingen" aria-label="Instellingen"><i class="ic ic-instellingen" aria-hidden="true"></i><span>Instellingen</span></a>` : `${
      RIJKEN.map(([id, naam]) => `<a href="/host#${id}" data-rijk="${id}" title="${id === 'kronieken' && window.LANCELOT_STORE ? naam : `Naar De ${naam}`}"><i class="ic ic-${KOP_IC[id]}" aria-hidden="true"></i><span>${naam}</span></a>`).join('')}<a href="/taken" class="snel-taken" data-taken="1" title="Taken geven en zien wie bezig of klaar is"><i class="ic ic-taak" aria-hidden="true"></i><span>Taken</span></a><a href="/host?instellingen" class="snel-inst" data-inst="1" title="Instellingen" aria-label="Instellingen"><i class="ic ic-instellingen" aria-hidden="true"></i><span>Instellingen</span></a>`;
    brand.after(nav);
    // Meteen ook de vaste knoppen ernaast (Pauze · Namen · QR-code · Geluid), zodat de kopbalk vanaf de eerste
    // tekening klaar staat. namen-host.js maakt Namen en QR-code daarna werkend zodra de verbinding er is.
    const groep = document.createElement('div');
    groep.className = 'kop-vast-rij';
    let pauze = document.querySelector('.topbar [data-pauze]');
    if (!pauze) {
      pauze = document.createElement('button');
      pauze.className = 'secondary pauze-knop';
      pauze.setAttribute('data-pauze', '');
      pauze.title = 'Alle leerlingschermen op slot om de aandacht te vragen';
    }
    pauze.innerHTML = '<i class="ic ic-pauze" aria-hidden="true"></i> <span class="kop-tekst">Pauze</span>';
    const namen = document.createElement('button');
    namen.className = 'secondary namen-knop';
    namen.title = 'Wie is er binnen? Een verkeerde naam wegklikken';
    namen.innerHTML = '<i class="ic ic-namen" aria-hidden="true"></i> <span class="kop-tekst">Namen</span>';
    let qr = document.getElementById('qr-open');
    if (!qr) {
      qr = document.createElement('button');
      qr.className = 'secondary qr-kop';
      qr.title = 'De QR-code waarmee leerlingen verbinden, groot op het bord';
      qr.innerHTML = '<i class="ic ic-qr" aria-hidden="true"></i> <span class="kop-tekst">QR-code</span>';
    }
    for (const b of [pauze, namen, qr]) b.classList.add('kop-vast');
    groep.append(pauze, namen, qr);
    const mute = document.querySelector('.topbar > .actions #mute');
    if (mute) {
      groep.append(mute);
      // De spellen zetten bij aan/uit alleen het icoon terug: het woordje Geluid er telkens weer onder zetten.
      const woord = () => { if (!mute.querySelector('.kop-tekst')) mute.insertAdjacentHTML('beforeend', ' <span class="kop-tekst">Geluid</span>'); };
      woord();
      new MutationObserver(woord).observe(mute, { childList: true });
    }
    nav.after(groep);
    if (NIEUW) zoekBouw(groep);
    snelMarkeer = () => {
      const r = rijkHier();
      for (const a of nav.querySelectorAll('[data-rijk]')) a.classList.toggle('on', a.dataset.rijk === r);
      nav.querySelector('[data-inst]').classList.toggle('on', !!document.querySelector('#settings:not(.hidden)'));
      // Taken: één klik vanaf elk scherm (sneller bereikbaar, 26 nov).
      const tk = nav.querySelector('[data-taken]');
      if (tk) tk.classList.toggle('on', location.pathname === '/taken');
    };
    snelMarkeer();
    addEventListener('hashchange', () => snelMarkeer());
    // Het logo brengt je naar het startscherm (daarom geen aparte Start-knop). Op /host regelt host.js dat zelf.
    if (location.pathname !== '/host') {
      brand.style.cursor = 'pointer';
      brand.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); ga('/host'); }, true);
    }
    nav.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      e.preventDefault();
      // Instellingen: vanaf elke pagina meteen open, en Terug brengt je weer naar deze pagina.
      if (a.dataset.inst) {
        const knop = location.pathname === '/host' && document.getElementById('open-settings');
        if (knop) return knop.click();
        return ga(`/host?instellingen&terug=${encodeURIComponent(location.pathname + location.search + location.hash)}`);
      }
      ga(a.getAttribute('href'));
    });
    async function ga(doel) {
      // Op het startscherm zelf: geen nieuwe pagina, gewoon het rijk openen (host.js).
      if (location.pathname === '/host' && window.snelNaar && doel.startsWith('/host')) return window.snelNaar(doel.split('#')[1] || '');
      const stop = document.getElementById('stop');
      const spel = stop && !stop.classList.contains('hidden') && stop.getClientRects().length;
      if (spel && !await window.Ui.vraag('Er loopt nog een spel. Het blijft gewoon lopen en je vindt het terug in De Arena. Toch weggaan?')) return;
      location.href = doel;
    }
  }
  // ui.js staat onderaan de pagina: de kopbalk bestaat dan al, dus meteen bouwen (geen flits van een halve balk).
  if (document.readyState !== 'loading' || document.querySelector('.topbar > .brand')) snelmenu();
  else document.addEventListener('DOMContentLoaded', snelmenu);

  // ---------- Terug altijd linksboven ----------
  // Op elk leerkrachtenscherm staat Terug op dezelfde plek: links, vóór de titel. Knoppen die in de pagina
  // rechts in de knoppenrij of rechtsboven in de kopbalk staan, verhuizen hier naar links en krijgen het pijltje.
  function terugLinks() {
    if (!document.querySelector('.topbar > .brand') || document.body.classList.contains('player')) return;
    let rij = null;
    for (const k of document.querySelectorAll('.bar [data-back], .bar #to-home, .topbar .actions #to-home, .topbar .actions #ke-terug')) {
      k.classList.add('terug-links');
      if (!k.querySelector('.ic')) k.insertAdjacentHTML('afterbegin', '<i class="ic ic-terug" aria-hidden="true"></i> ');
      const bar = k.closest('.bar');
      if (bar) { bar.prepend(k); continue; }
      if (!rij) {
        rij = document.createElement('div');
        rij.className = 'terug-rij';
        document.querySelector('.topbar').after(rij);
      }
      rij.append(k);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', terugLinks);
  else terugLinks();

  // ---------- Terug = de vorige pagina ----------
  // Terug brengt je naar de pagina waar je vandaan kwam (bv. van een spel terug naar Spelen). Naar het startscherm
  // ga je met het logo. Kwam je niet van een andere LANcelot-pagina (rechtstreeks geopend), dan doet Terug wat hij
  // altijd deed. Op In Beeld sluit Terug eerst wat er op het bord staat (inbeeld.js regelt dat zelf).
  const GEEN_VORIGE = /^\/(kies|welkom|licentie|koppel)\b/;
  function vorigePagina() {
    if (history.length < 2 || !document.referrer) return false;
    let v;
    try { v = new URL(document.referrer); } catch { return false; }
    if (v.origin !== location.origin || GEEN_VORIGE.test(v.pathname)) return false;
    if (v.pathname === location.pathname && v.search === location.search) return false;
    return true;
  }
  document.addEventListener('click', e => {
    const k = e.target.closest && e.target.closest('#to-home');
    if (!k || document.body.classList.contains('player') || /^\/inbeeld/.test(location.pathname) || !vorigePagina()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    history.back();
  }, true);

  // ---------- Rustig bord tijdens een spel ----------
  // Zolang er een spel loopt (de Stop-knop staat er), klapt het snelmenu dicht tot één knop Menu en verdwijnen
  // Junior, netwerk en instellingen uit de kopbalk. Zo leidt niets af en klikt niemand per ongeluk weg.
  function rustigBord() {
    const stop = document.getElementById('stop');
    const nav = document.querySelector('.snelmenu');
    if (!stop || !nav) return;
    const knop = document.createElement('button');
    knop.type = 'button';
    knop.className = 'secondary snel-toggle';
    knop.textContent = 'Menu';
    knop.title = 'Naar een ander rijk. Het spel blijft lopen.';
    knop.addEventListener('click', () => nav.classList.toggle('open'));
    nav.before(knop);
    const zet = () => {
      const loopt = !stop.classList.contains('hidden') && stop.getClientRects().length > 0;
      if (document.body.classList.contains('spel-loopt') === loopt) return;
      document.body.classList.toggle('spel-loopt', loopt);
      nav.classList.remove('open');
    };
    new MutationObserver(zet).observe(stop, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    setInterval(zet, 1000);
    zet();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rustigBord);
  else rustigBord();

  // ---------- Korte uitleg ----------
  // Boven elk spel staat één alinea: wat het is. De rest (regels, besturing) zit achter "Meer uitleg".
  function korteUitleg() {
    for (const vak of document.querySelectorAll('.tw-intro > div')) {
      const ps = [...vak.children].filter(e => e.tagName === 'P');
      if (ps.length < 2 || vak.querySelector('.meer-uitleg')) continue;
      const meer = document.createElement('details');
      meer.className = 'meer-uitleg';
      const kop = document.createElement('summary');
      kop.textContent = 'Meer uitleg';
      ps[1].before(meer);
      meer.append(kop, ...ps.slice(1));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', korteUitleg);
  else korteUitleg();

  // ---------- Geschilderd decor ----------
  // Elk rijk heeft zijn eigen geschilderde zaal achter de schermen (style.css, html[data-achter]).
  // Spelpagina's hebben hun eigen decor, dus daar niets. Leerlingenschermen krijgen de sterrenpoort.
  function zetAchter() {
    const pad = location.pathname.replace(/^\/+/, '');
    const b = document.body;
    let a = '';
    if (b && (b.classList.contains('player') || b.classList.contains('pf-leerling'))) a = 'leerling';
    else if (pad === 'host') a = location.hash.slice(1) || 'start';
    else for (const [r, paden] of Object.entries(PAD_RIJK)) if (paden.includes(pad)) a = r === 'geen' ? 'start' : r;
    if (a) document.documentElement.dataset.achter = a;
    else delete document.documentElement.dataset.achter;
    // Welke pagina: een skin kan zo elke pagina een eigen achtergrond geven (Neonburcht, style.css).
    const p = pad === 'host' ? '' : pad.replace(/\.html$/, '').replace(/[^a-z0-9-]/g, '');
    if (p) document.documentElement.dataset.pagina = p;
    else delete document.documentElement.dataset.pagina;
    // Spelpagina: het eigen spelicoon, groot en wazig, wordt de sfeer achter de lobby (skin Neonburcht).
    const gl = document.querySelector('#setup .game-logo');
    if (gl) document.documentElement.style.setProperty('--spel-beeld', `url('${gl.getAttribute('src')}')`);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', zetAchter);
  else zetAchter();
  addEventListener('hashchange', zetAchter);

  // Tekst naar het klembord, meteen bij de klik (vóór een window.open: daarna heeft de pagina de focus niet meer).
  // Werkt ook op gewone http via het schoolnetwerk, waar navigator.clipboard vaak ontbreekt.
  // Het kader van elke AI-opdracht: waar de leerkracht lesgeeft, in welke taal de AI schrijft en welke context ze gebruikt.
  // De taal van het scherm bepaalt de taal van de inhoud; de gekozen leerplandoelen (Mijn klas > Doelen) het land, als ze bij die taal passen.
  // In het Nederlands met Vlaamse of geen doelen blijft alles zoals altijd: Vlaanderen, Belgisch onderwijs.
  // De taalopdracht bovenaan ("Write everything in English") zet I18n.aiPrompt (i18n.js) of taal.aiPrompt (server) erbij.
  const AI_LAND = {
    be: ['Vlaanderen', 'Belgisch onderwijs', 'het Nederlands zoals in Vlaanderen', 'Gebruik de Belgische schrijfwijze en context: komma als decimaalteken, euro, Belgische namen en plaatsen, Vlaamse woorden.', n => `${n}e leerjaar`],
    nl: ['Nederland', 'Nederlands basisonderwijs', 'het Nederlands zoals in Nederland', 'Gebruik de Nederlandse schrijfwijze en context: komma als decimaalteken, euro, Nederlandse namen en plaatsen.', n => `groep ${n + 2}`],
    en: ['Engeland', 'Engels primair onderwijs', 'Brits Engels', 'Gebruik Britse spelling en context: punt als decimaalteken, pond, Britse namen en plaatsen.', n => `Year ${n + 1}`],
    us: ['de Verenigde Staten', 'Amerikaans basisonderwijs', 'Amerikaans Engels', 'Gebruik Amerikaanse spelling en context: punt als decimaalteken, dollar, Amerikaanse namen en plaatsen.', n => `Grade ${n}`],
    fr: ['Frankrijk', 'Frans basisonderwijs', 'het Frans', 'Gebruik de Franse schrijfwijze en context: komma als decimaalteken, euro, Franse namen en plaatsen.', n => ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e'][n - 1]],
    de: ['Duitsland', 'Duitse Grundschule', 'het Duits', 'Gebruik de Duitse schrijfwijze en context: komma als decimaalteken, euro, Duitse namen en plaatsen.', n => `Klasse ${n}`],
    es: ['Spanje', 'Spaans basisonderwijs', 'het Spaans', 'Gebruik de Spaanse schrijfwijze en context: komma als decimaalteken, euro, Spaanse namen en plaatsen.', n => `${n}.º de Primaria`],
  };
  const AI_PAST = { nl: ['be', 'nl'], en: ['en', 'us'], fr: ['fr'], es: ['es'], de: ['de'] };
  function aiKader() {
    const taal = AI_PAST[window.LANCELOT_TAAL] ? window.LANCELOT_TAAL : 'nl';
    const land = AI_PAST[taal].includes(window.LANCELOT_DOELLAND) ? window.LANCELOT_DOELLAND : AI_PAST[taal][0];
    const [waar, onderwijs, schrijftaal, context, jaar] = AI_LAND[land];
    // "5e leerjaar" (de keuzelijst van de makers) wordt de jaarnaam van dat land; andere niveaus blijven zoals ze zijn.
    const niveau = level => { const m = /^([1-6])e leerjaar$/.exec(String(level || '').trim()); return m ? jaar(Number(m[1])) : level; };
    return { waar, onderwijs, taal: schrijftaal, context, niveau };
  }

  function kopieer(tekst) {
    // Een AI-prompt krijgt in een andere taal dan Nederlands de taalopdracht vooraan (zie i18n.js).
    if (window.I18n && I18n.aiPrompt) tekst = I18n.aiPrompt(tekst);
    const actief = document.activeElement;
    const t = document.createElement('textarea');
    t.value = tekst;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    // In een open venster (dialog) zelf: alles daarbuiten is onbereikbaar zolang het open staat.
    (document.querySelector('dialog[open]') || document.body).appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    t.remove();
    if (actief && actief.focus) actief.focus({ preventScroll: true });
    if (ok) return true;
    if (!navigator.clipboard?.writeText) return false;
    navigator.clipboard.writeText(tekst).catch(() => {});
    return true;
  }

  window.Ui = {
    tabs,
    kopieer,
    aiKader,
    vraag: (tekst, o = {}) => wachtrij(tekst, [
      { tekst: o.nee || 'Annuleren', klas: 'secondary', waarde: false },
      { tekst: o.ja || 'Ja', klas: o.gevaar ? 'danger' : '', waarde: true },
    ]),
    melding: tekst => wachtrij(tekst, [{ tekst: 'OK', waarde: true }]),
    uitleg: toonUitleg,
    getal,
    getalKlaar,
    // Een klein icoon uit style.css (.ic-…) voor in een knop.
    ic: naam => `<i class="ic ic-${naam}" aria-hidden="true"></i>`,
    // Het snelmenu opnieuw laten oplichten als een pagina zelf het adres verandert (host.js, rijk openen).
    snelMarkeer: () => { snelMarkeer(); zetAchter(); },
    pauze: Pauze,
    // De echte klok en timers, die doorlopen als het scherm stilstaat (Vragenstorm).
    echt,
    themas: THEMAS,
    get thema() { return thema; },
    // De AI die de leerkracht bij Instellingen koos (Gemini, Claude of ChatGPT), voor knoppen en teksten.
    ai: 'Gemini',
    zetAi(s) {
      if (!s || !s.aiNaam) return;
      this.ai = s.aiNaam;
      for (const el of document.querySelectorAll('.ai-naam')) el.textContent = s.aiNaam;
    },
  };
})();

// Mijn klas › Meer ▾: de lijst vast onder de knop (de tabbalk scrolt opzij), dicht bij een klik ernaast of op een keuze.
(() => {
  const plaats = d => {
    const r = d.querySelector('summary').getBoundingClientRect();
    const l = d.querySelector('.tab-meer-lijst');
    if (!l) return;
    l.style.top = `${r.bottom + 4}px`;
    l.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 190))}px`;
  };
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.tab-meer') && e.target.open) plaats(e.target); }, true);
  document.addEventListener('click', e => {
    for (const d of document.querySelectorAll('.tab-meer[open]')) if (!d.contains(e.target) || e.target.closest('.tab-meer-lijst a')) d.open = false;
  });
  addEventListener('scroll', () => { for (const d of document.querySelectorAll('.tab-meer[open]')) plaats(d); }, { passive: true });
})();
