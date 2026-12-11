// Muurloper: een klein loopspel voor in de wachtzaal (idee van de leerlingen, Jorn 2026-12-11).
// Staat een leerling in een wachtzaal (section#lobby of section#xx-lobby), dan komt er één knop
// "Speel terwijl je wacht". De ridder loopt vanzelf over de kasteelmuur: springen over kratten en vuurkorven,
// bukken onder vleermuis-drones. Verdwijnt de wachtzaal (het spel start), dan stopt Muurloper meteen.
// De beelden zijn silhouetten (public/img/muurloper/) die we inkleuren met de tekstkleur van de wachtzaal:
// zo volgt het spel elke skin en elk leerlingthema vanzelf. Niets gaat naar de server; de beste score
// blijft enkel op dit toestel.
(function () {
  if (typeof document === 'undefined') return;
  const t = s => (window.I18n ? I18n.t(s) : s);
  const BESTE = 'lancelot-muurloper-beste';
  const BEELDEN = ['ren', 'ren2', 'spring', 'buk', 'krat', 'vuur', 'vaten', 'drone', 'burcht'];
  const img = {};
  let geladen = null;
  function laad() {
    if (geladen) return geladen;
    geladen = Promise.all(BEELDEN.map(n => new Promise(ok => {
      const i = new Image();
      i.onload = () => { img[n] = i; ok(); };
      i.onerror = () => ok();
      i.src = `/img/muurloper/${n}.webp`;
    })));
    return geladen;
  }

  // Een silhouet inkleuren (één keer per kleur, daarna enkel drawImage).
  const kleurCache = new Map();
  function getint(n, kleur) {
    const i = img[n];
    if (!i) return null;
    const k = n + kleur;
    let c = kleurCache.get(k);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = i.naturalWidth; c.height = i.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(i, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = kleur;
    g.fillRect(0, 0, c.width, c.height);
    kleurCache.set(k, c);
    return c;
  }

  const lees = () => { try { return +localStorage.getItem(BESTE) || 0; } catch { return 0; } };
  const schrijf = v => { try { localStorage.setItem(BESTE, String(v)); } catch { /* geen opslag */ } };

  let spel = null; // het lopende spel (maar één tegelijk)

  function maakKnop(lobby) {
    const vak = document.createElement('div');
    vak.className = 'ml-vak';
    vak.innerHTML = `<button type="button" class="secondary ml-start">🏰 Speel terwijl je wacht</button>
      <div class="ml-spel hidden">
        <div class="ml-kop"><strong>Muurloper</strong><span class="ml-beste"></span><button type="button" class="ml-dicht" aria-label="Stoppen" title="Stoppen">✕</button></div>
        <canvas class="ml-doek"></canvas>
        <div class="ml-knoppen"><button type="button" class="ml-spring">⬆ Spring</button><button type="button" class="ml-buk">⬇ Buk</button></div>
        <p class="muted small ml-uitleg ml-toetsen">Spatie of ↑ = springen · ↓ = bukken</p>
      </div>`;
    lobby.appendChild(vak);
    vak.querySelector('.ml-start').addEventListener('click', () => start(lobby, vak));
    vak.querySelector('.ml-dicht').addEventListener('click', () => stop());
    return vak;
  }

  function start(lobby, vak) {
    if (spel) stop();
    vak.querySelector('.ml-start').classList.add('hidden');
    lobby.classList.add('ml-speelt');
    vak.querySelector('.ml-spel').classList.remove('hidden');
    const doek = vak.querySelector('.ml-doek');
    const g = doek.getContext('2d');
    const s = spel = {
      lobby, vak, doek, g, W: 0, H: 0, schaal: 1,
      y: 0, vy: 0, buk: false, bukTot: 0, dood: false, doodSinds: 0,
      x: 0, snel: 0, afstand: 0, hindernis: [], volgende: 0, tijd: 0,
      beste: lees(), raf: 0, vorige: 0, kleur: '', accent: '', klaar: false,
    };
    maat();
    laad().then(() => { if (spel === s) { s.klaar = true; opnieuw(); s.vorige = performance.now(); s.raf = requestAnimationFrame(stap); } });
    const spring = vak.querySelector('.ml-spring');
    const buk = vak.querySelector('.ml-buk');
    s.uit = [];
    const aan = (el, ev, f, o) => { el.addEventListener(ev, f, o); s.uit.push(() => el.removeEventListener(ev, f, o)); };
    aan(spring, 'pointerdown', e => { e.preventDefault(); actie('spring'); });
    aan(buk, 'pointerdown', e => { e.preventDefault(); actie('buk', true); });
    aan(buk, 'pointerup', () => actie('buk', false));
    aan(buk, 'pointerleave', () => actie('buk', false));
    aan(doek, 'pointerdown', e => { e.preventDefault(); actie('spring'); });
    aan(window, 'keydown', e => {
      if (spel !== s || verborgen(lobby)) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); actie('spring'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); actie('buk', true); }
    });
    aan(window, 'keyup', e => { if (e.key === 'ArrowDown') actie('buk', false); });
    aan(window, 'resize', maat);
    // De wachtzaal verdwijnt (het spel start): meteen stoppen.
    s.kijker = new MutationObserver(() => { if (verborgen(lobby)) stop(); });
    s.kijker.observe(lobby, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    vak.querySelector('.ml-spel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function stop() {
    const s = spel;
    if (!s) return;
    spel = null;
    cancelAnimationFrame(s.raf);
    if (s.kijker) s.kijker.disconnect();
    for (const f of s.uit || []) f();
    s.lobby.classList.remove('ml-speelt');
    s.vak.querySelector('.ml-spel').classList.add('hidden');
    s.vak.querySelector('.ml-start').classList.remove('hidden');
  }

  function maat() {
    const s = spel;
    if (!s) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, Math.min(720, s.vak.clientWidth || 320));
    const h = Math.round(Math.min(220, Math.max(150, w * 0.36)));
    s.W = w; s.H = h; s.schaal = h / 180;
    s.doek.style.width = w + 'px';
    s.doek.style.height = h + 'px';
    s.doek.width = Math.round(w * dpr);
    s.doek.height = Math.round(h * dpr);
    s.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function kleuren() {
    const s = spel;
    const titel = s.lobby.querySelector('.title') || s.lobby;
    const kop = s.lobby.querySelector('.status') || titel;
    s.kleur = getComputedStyle(titel).color || '#fff';
    s.accent = getComputedStyle(kop).color || s.kleur;
    s.letter = getComputedStyle(titel).fontFamily || 'sans-serif';
  }

  function opnieuw() {
    const s = spel;
    kleuren();
    s.y = 0; s.vy = 0; s.buk = false; s.dood = false;
    s.snel = 260; s.afstand = 0; s.hindernis = []; s.volgende = 420; s.tijd = 0;
    s.vak.querySelector('.ml-beste').textContent = s.beste ? `🏆 ${s.beste} m` : '';
  }

  function actie(wat, aan) {
    const s = spel;
    if (!s || !s.klaar) return;
    if (s.dood) {
      if (wat === 'spring' && performance.now() - s.doodSinds > 500) opnieuw();
      return;
    }
    if (wat === 'spring' && s.y === 0 && !s.buk) s.vy = 620;
    if (wat === 'buk') {
      s.buk = !!aan;
      if (aan && s.y > 0) s.vy = Math.min(s.vy, -700); // snel neer
    }
  }

  // Wat er op de muur komt: kratten, vuurkorven, vaten (springen) en drones (laag: springen, hoog: bukken).
  const SOORTEN = [
    { n: 'krat', b: 34, h: 34, lucht: 0 },
    { n: 'vuur', b: 30, h: 46, lucht: 0 },
    { n: 'vaten', b: 44, h: 50, lucht: 0 },
    { n: 'drone', b: 50, h: 32, lucht: 6, vanaf: 25 }, // laag: springen
    { n: 'drone', b: 50, h: 32, lucht: 30, vanaf: 50 }, // hoog: bukken
  ];
  function nieuweHindernis() {
    const s = spel;
    const kan = SOORTEN.filter(x => !x.vanaf || s.afstand / 10 > x.vanaf); // vanaf = meter
    const k = kan[Math.floor(Math.random() * kan.length)];
    s.hindernis.push({ ...k, x: s.W / s.schaal + 20, fase: Math.random() * 6 });
  }

  function verborgen(el) {
    return !el.isConnected || el.classList.contains('hidden') || el.hidden || el.offsetParent === null;
  }

  function stap(nu) {
    const s = spel;
    if (!s) return;
    s.raf = requestAnimationFrame(stap);
    if (document.hidden) { s.vorige = nu; return; }
    const dt = Math.min(0.05, (nu - s.vorige) / 1000);
    s.vorige = nu;
    if (!s.dood) beweeg(dt);
    teken();
  }

  const ZWAARTE = 1900;
  const RX = 40; // plek van de ridder
  function beweeg(dt) {
    const s = spel;
    s.tijd += dt;
    s.snel = Math.min(640, s.snel + dt * 7);
    const dx = s.snel * dt;
    s.afstand += dx;
    // springen
    if (s.y > 0 || s.vy > 0) {
      s.vy -= ZWAARTE * dt * (s.vy < 0 ? 1.25 : 1);
      s.y += s.vy * dt;
      if (s.y <= 0) { s.y = 0; s.vy = 0; }
    }
    // hindernissen
    s.volgende -= dx;
    if (s.volgende <= 0) {
      nieuweHindernis();
      const min = 230 + s.snel * 0.45;
      s.volgende = min + Math.random() * 260;
    }
    for (const h of s.hindernis) h.x -= dx;
    s.hindernis = s.hindernis.filter(h => h.x + h.b > -20);
    // botsen (vakjes iets kleiner dan de prent: eerlijk voor de leerling)
    const rh = s.buk && s.y === 0 ? 26 : 50;
    const r = { x: RX + 10, y: s.y, b: 24, h: rh - 6 };
    for (const h of s.hindernis) {
      const hb = { x: h.x + 6, y: h.lucht + 4, b: h.b - 12, h: h.h - 8 };
      if (r.x < hb.x + hb.b && r.x + r.b > hb.x && r.y < hb.y + hb.h && r.y + r.h > hb.y) {
        s.dood = true;
        s.doodSinds = performance.now();
        const m = Math.floor(s.afstand / 10);
        if (m > s.beste) { s.beste = m; schrijf(m); s.nieuwRecord = true; } else s.nieuwRecord = false;
        s.vak.querySelector('.ml-beste').textContent = `🏆 ${s.beste} m`;
        break;
      }
    }
  }

  function teken() {
    const s = spel;
    const g = s.g;
    const k = s.schaal;
    const W = s.W / k, H = 180;
    const grond = H - 26;
    g.save();
    g.clearRect(0, 0, s.W, s.H);
    g.scale(k, k);
    // burcht ver weg (traag mee)
    const b = getint('burcht', s.kleur);
    if (b) {
      const bh = 70, bw = bh * b.width / b.height;
      const off = -((s.afstand * 0.25) % bw);
      g.globalAlpha = 0.18;
      for (let x = off; x < W; x += bw) g.drawImage(b, x, grond - bh + 4, bw, bh);
      g.globalAlpha = 1;
    }
    // de muur met kantelen
    g.fillStyle = s.kleur;
    g.globalAlpha = 0.85;
    g.fillRect(0, grond, W, 3);
    g.globalAlpha = 0.35;
    const stuk = 34, off2 = -(s.afstand % stuk);
    for (let x = off2; x < W; x += stuk) g.fillRect(x, grond + 7, stuk - 6, 8);
    for (let x = off2 + stuk / 2; x < W; x += stuk) g.fillRect(x, grond + 18, stuk - 6, 8);
    g.globalAlpha = 1;
    // hindernissen
    for (const h of s.hindernis) {
      const c = getint(h.n, s.kleur);
      let y = grond - h.lucht - h.h;
      if (h.n === 'drone') y += Math.sin(s.tijd * 9 + h.fase) * 3;
      if (c) g.drawImage(c, h.x, y, h.b, h.h);
      if (h.n === 'drone') { // het oog gloeit in de kleur van de wachtzaal
        g.fillStyle = s.accent;
        g.beginPath(); g.arc(h.x + h.b * 0.28, y + h.h * 0.5, 2.6, 0, 7); g.fill();
      }
      if (h.n === 'vuur') { // vonkjes
        g.fillStyle = s.accent;
        for (let i = 0; i < 3; i++) {
          const f = (s.tijd * 2 + i / 3 + h.fase) % 1;
          g.globalAlpha = 1 - f;
          g.fillRect(h.x + h.b / 2 + Math.sin(i * 2 + s.tijd * 5) * 6, y - f * 22, 2.5, 2.5);
        }
        g.globalAlpha = 1;
      }
    }
    // de ridder
    const lucht = s.y > 0;
    const bukt = s.buk && !lucht;
    let naam = lucht ? 'spring' : bukt ? 'buk' : (Math.floor(s.afstand / 38) % 2 ? 'ren2' : 'ren');
    if (!img[naam]) naam = 'ren';
    const r = getint(naam, s.kleur);
    if (r) {
      const rh = bukt ? 34 : 58;
      const rw = rh * r.width / r.height;
      const stuiter = lucht || bukt || s.dood ? 0 : Math.abs(Math.sin(s.afstand / 12)) * 2;
      g.save();
      if (s.dood) { g.translate(RX + rw / 2, grond - s.y - rh / 2); g.rotate(-0.5); g.translate(-(RX + rw / 2), -(grond - s.y - rh / 2)); }
      g.drawImage(r, RX + 22 - rw / 2, grond - s.y - rh - stuiter + 2, rw, rh);
      g.restore();
    }
    // score
    g.fillStyle = s.kleur;
    g.font = 'bold 18px Orbitron, system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(`${Math.floor(s.afstand / 10)} m`, W - 10, 24);
    if (s.dood) {
      g.textAlign = 'center';
      g.fillStyle = s.accent;
      g.font = `bold 20px ${s.letter}`;
      g.fillText(s.nieuwRecord ? t('Nieuw record!') : t('Oei, gevallen!'), W / 2, 62);
      g.fillStyle = s.kleur;
      g.font = '14px system-ui, sans-serif';
      g.fillText(t('Tik of spatie om opnieuw te lopen'), W / 2, 86);
    }
    g.restore();
  }

  // Wachtzalen zoeken: ook die van spellen die hun scherm pas later bouwen.
  function zoek() {
    if (!document.body || !document.body.classList.contains('player')) return;
    for (const l of document.querySelectorAll('section#lobby, section[id$="-lobby"]')) {
      if (l.classList.contains('hidden') || l.querySelector(':scope > .ml-vak')) continue;
      maakKnop(l);
    }
    if (spel && verborgen(spel.lobby)) stop();
  }
  setInterval(zoek, 800);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', zoek); else zoek();
  window.Muurloper = { stop, actief: () => !!spel };
})();
