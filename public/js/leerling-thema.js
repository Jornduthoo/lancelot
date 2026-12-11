// Leerlingen kiezen zelf hun thema (src/leerling-thema.js). De server zet dit script alleen in pagina's voor leerlingen,
// nooit op het bord. Het thema staat op naam op de pc van de leerkracht; de browser onthoudt het enkel om
// meteen in de juiste wereld te openen. Knoppen met [data-lthema-knop] openen de kiezer.
(function () {
  const SLEUTEL = 'lancelot-lthema';
  const THEMAS = [
    { id: '', naam: 'Zoals het bord', zin: 'Dezelfde stijl als op het bord.' },
    { id: 'drakenvulkaan', naam: 'Drakenvulkaan', zin: 'Lavarots, gloeiende kolen en een jonge draak.' },
    { id: 'onderwater', naam: 'Onderwaterburcht', zin: 'Een burcht van koraal en glas op de zeebodem.' },
    { id: 'ruimte', naam: 'Ruimtestation Camelot', zin: 'Een burcht die tussen de planeten zweeft.' },
    { id: 'pixel', naam: 'Pixelrijk', zin: 'Alles in blokjes, zoals een oud spelletje.' },
    { id: 'toverbos', naam: 'Toverbos bij nacht', zin: 'Reuzepaddenstoelen, vuurvliegjes en runen.' },
    { id: 'winter', naam: 'Winterpret', zin: 'Schaatsen, sneeuwpoppen en noorderlicht.' },
    { id: 'lente', naam: 'Lentefeest', zin: 'Bloesems, tulpen, lammetjes en een regenboog.' },
    { id: 'zomer', naam: 'Zomerzot', zin: 'Zandkastelen, glijbanen en zwembanden.' },
    { id: 'herfst', naam: 'Herfststorm', zin: 'Vliegers, pompoenen en bergen bladeren.' },
    { id: 'neonkust', naam: 'Neonkust', zin: 'Palmbomen, neonlicht en een zonsondergang aan zee.' },
    { id: 'sterrensaga', naam: 'Sterrensaga', zin: 'Een woestijnplaneet met twee zonnen en ruimteschepen.' },
  ];
  const html = document.documentElement;
  const lees = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const schrijf = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* geen opslag */ } };
  const geldig = t => THEMAS.some(x => x.id === t) ? t : '';
  const naam = () => lees('lancelot-name').trim();

  // Alleen op leerlingschermen (niet in Junior of een pagina van de leerkracht).
  const leerlingPagina = () => !!document.body && (document.body.classList.contains('player') || document.body.classList.contains('pf-leerling'));

  // De skin van het bord blijft bewaard in html[data-bordskin]: ui.js vergelijkt daarmee wanneer het bord een
  // skin stuurt, anders laadt dit scherm zich eindeloos opnieuw (het eigen thema haalt data-skin weg).
  let skin = html.dataset.skin || html.dataset.bordskin || '';
  html.dataset.bordskin = skin;
  let kleur = html.dataset.thema || '';
  function zet(t) {
    t = geldig(t);
    if (t && document.body && !leerlingPagina()) t = '';
    if (t) {
      html.dataset.lthema = t;
      if (html.dataset.skin) { skin = html.dataset.skin; html.dataset.bordskin = skin; delete html.dataset.skin; }
      if (html.dataset.thema) { kleur = html.dataset.thema; delete html.dataset.thema; }
    } else {
      delete html.dataset.lthema;
      if (skin && !html.dataset.skin) html.dataset.skin = skin;
      if (kleur && !html.dataset.thema) html.dataset.thema = kleur;
    }
    for (const b of document.querySelectorAll('.lt-keuze')) b.setAttribute('aria-pressed', String(b.dataset.id === t));
  }
  // Het bord kan zijn kleurthema of skin sturen (ui.js): een eigen thema blijft dan toch staan.
  new MutationObserver(() => {
    const t = html.dataset.lthema;
    if (!t) return;
    if (html.dataset.skin) { skin = html.dataset.skin; html.dataset.bordskin = skin; delete html.dataset.skin; }
    if (html.dataset.thema) { kleur = html.dataset.thema; delete html.dataset.thema; }
  }).observe(html, { attributes: true, attributeFilter: ['data-skin', 'data-thema'] });

  // Wat de pc van de leerkracht bewaarde, wint. Heeft die nog niets en koos deze leerling hier al, dan gaat het naar de pc.
  let gevraagd = '';
  // Thema's die deze leerling nog moet verdienen met Eer: { id: Eer nodig }. Zonder antwoord van de pc: niets op slot.
  let slot = {};
  let eer = 0;
  function haal() {
    const n = naam();
    if (!n || n === gevraagd) return;
    gevraagd = n;
    fetch(`/api/lthema?naam=${encodeURIComponent(n)}`).then(r => r.json()).then(res => {
      slot = (res && res.slot) || {};
      eer = (res && res.eer) || 0;
      toonSlot();
      const server = geldig(res && res.thema);
      const hier = geldig(lees(SLEUTEL));
      const eigenaar = lees('lancelot-lthema-naam');
      if (!server && hier && !slot[hier] && (!eigenaar || eigenaar === n)) return bewaar(hier);
      schrijf(SLEUTEL, server);
      schrijf('lancelot-lthema-naam', n);
      cookie(server);
      zet(server);
    }).catch(() => {});
  }
  // Het cookie lthema=1 vertelt de server dat deze browser de klassieke beelden wil in plaats van die van de bord-skin.
  // Bij een wissel worden de beelden die al op het scherm staan meteen opnieuw gehaald.
  // nieuw: het cookie kwam pas bij deze pagina (eerste keer): de browser haalde sommige beelden misschien al vooraf.
  function cookie(t, nieuw) {
    const had = /(?:^|; )lthema=1/.test(document.cookie);
    if (!!t === had && !nieuw) return;
    document.cookie = t ? 'lthema=1;path=/;max-age=31536000;samesite=lax' : 'lthema=;path=/;max-age=0;samesite=lax';
    for (const img of document.querySelectorAll('img[src*="/img/"]')) {
      const u = new URL(img.src, location.href);
      if (!u.pathname.startsWith('/img/') || u.origin !== location.origin) continue;
      u.searchParams.set('lt', t ? '1' : '0');
      img.src = u.pathname + u.search;
    }
  }
  function bewaar(t) {
    t = geldig(t);
    if (slot[t]) return;
    schrijf(SLEUTEL, t);
    cookie(t);
    zet(t);
    const n = naam();
    if (!n) return;
    schrijf('lancelot-lthema-naam', n);
    fetch('/api/lthema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: n, thema: t }) })
      .then(r => r.json()).then(res => {
        if (!res || res.error !== 'slot') return;
        // De pc zegt: nog niet genoeg Eer. Terug naar wat de pc bewaarde.
        slot[t] = res.vanaf;
        gevraagd = '';
        schrijf(SLEUTEL, '');
        haal();
        toonSlot();
      }).catch(() => {});
  }
  // Een thema op slot: een slotje op de kaart en hoeveel Eer je nodig hebt.
  function toonSlot() {
    for (const b of document.querySelectorAll('.lt-keuze')) {
      const n = slot[b.dataset.id] || 0;
      b.classList.toggle('lt-dicht', !!n);
      b.setAttribute('aria-disabled', String(!!n));
      const s = b.querySelector('.lt-slot');
      if (s) s.textContent = n ? `🔒 ${n} Eer` : '';
    }
    const u = document.querySelector('#lt-venster .lt-eer');
    if (u) {
      u.classList.toggle('hidden', !Object.keys(slot).length);
      u.textContent = `Jij hebt ${eer} Eer. Met meer Eer speel je de thema's met een slotje vrij.`;
    }
  }

  // De kiezer: één groot venster met een kaart per thema (een prent en één zin).
  function kiezer() {
    gevraagd = '';
    haal();
    let v = document.getElementById('lt-venster');
    if (!v) {
      v = document.createElement('div');
      v.id = 'lt-venster';
      v.setAttribute('role', 'dialog');
      v.setAttribute('aria-modal', 'true');
      v.innerHTML = '<div class="lt-doos"><h2 class="lt-kop"></h2><p class="lt-uitleg"></p><p class="lt-eer hidden"></p><div class="lt-lijst"></div><button type="button" class="secondary lt-sluit"></button></div>';
      v.querySelector('.lt-kop').textContent = 'Kies je thema';
      v.querySelector('.lt-uitleg').textContent = 'Zo ziet LANcelot eruit op jouw scherm. Het bord verandert niet.';
      v.querySelector('.lt-sluit').textContent = 'Klaar';
      const lijst = v.querySelector('.lt-lijst');
      for (const t of THEMAS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lt-keuze';
        b.dataset.id = t.id;
        b.innerHTML = '<span class="lt-prent"><span class="lt-slot"></span></span><strong></strong><span class="lt-zin"></span>';
        b.querySelector('.lt-prent').style.backgroundImage = t.id ? `url('/leerling-themas/${t.id}/kaart.webp')` : '';
        b.querySelector('strong').textContent = t.naam;
        b.querySelector('.lt-zin').textContent = t.zin;
        b.addEventListener('click', () => bewaar(t.id));
        lijst.appendChild(b);
      }
      v.addEventListener('click', e => { if (e.target === v || e.target.closest('.lt-sluit')) v.classList.add('hidden'); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') v.classList.add('hidden'); });
      document.body.appendChild(v);
    }
    zet(html.dataset.lthema || '');
    toonSlot();
    v.classList.remove('hidden');
  }

  // Lancelot leeft mee (Jorn 11 dec 2026): bij een goed antwoord juicht de ridder van je thema, bij een fout troost hij.
  // Werkt in elk spel dat zijn uitslag toont met .result / .tw-q-result / .kr-result en de klasse good of bad.
  const JUICH = ['Super!', 'Knap gedaan!', 'Ja, raak!', 'Wat een ridder!', 'Top!'];
  const TROOST = ['Geen nood, volgende keer!', 'Niet erg, je leert ervan!', 'Kop op, ridder!', 'Bijna! Volgende vraag.'];
  const UITSLAG = '.result, .tw-q-result, .kr-result';
  let meeTimer = 0;
  let laatste = new WeakMap();
  function leefMee(goed) {
    if (!html.dataset.lthema) return;
    let m = document.getElementById('lt-mee');
    if (!m) {
      m = document.createElement('div');
      m.id = 'lt-mee';
      m.setAttribute('aria-hidden', 'true');
      m.innerHTML = '<span class="lt-mee-wolk"></span><span class="lt-mee-ridder"></span>';
      document.body.appendChild(m);
    }
    const lijst = goed ? JUICH : TROOST;
    m.querySelector('.lt-mee-wolk').textContent = lijst[Math.floor(Math.random() * lijst.length)];
    m.className = '';
    void m.offsetWidth;
    m.className = goed ? 'lt-juich' : 'lt-troost';
    clearTimeout(meeTimer);
    meeTimer = setTimeout(() => { m.className = ''; }, 2600);
  }
  function bekijkUitslag(el) {
    if (!el.matches || !el.matches(UITSLAG)) return;
    const k = el.classList.contains('good') ? 'good' : el.classList.contains('bad') ? 'bad' : '';
    const vorige = laatste.get(el);
    laatste.set(el, k);
    if (!k || k === vorige) return;
    // Pas tonen als de uitslag ook echt op het scherm staat.
    requestAnimationFrame(() => { if (el.getClientRects().length && el.classList.contains(k)) leefMee(k === 'good'); });
  }

  function start() {
    if (!leerlingPagina()) { zet(''); return; }
    if (html.dataset.ltnieuw) { delete html.dataset.ltnieuw; cookie(geldig(lees(SLEUTEL)), true); }
    zet(lees(SLEUTEL));
    haal();
    // De naam komt soms pas na het aanmelden: dan alsnog bij de pc navragen.
    setInterval(haal, 3000);
    document.addEventListener('click', e => { if (e.target.closest('[data-lthema-knop]')) { e.preventDefault(); kiezer(); } });
    new MutationObserver(lijst => {
      for (const r of lijst) {
        if (r.type === 'attributes') { bekijkUitslag(r.target); continue; }
        for (const n of r.addedNodes) if (n.nodeType === 1) { bekijkUitslag(n); n.querySelectorAll && n.querySelectorAll(UITSLAG).forEach(bekijkUitslag); }
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.LThema = { kies: kiezer, zet: bewaar };
})();
