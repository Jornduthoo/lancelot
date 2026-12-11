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
  function haal() {
    const n = naam();
    if (!n || n === gevraagd) return;
    gevraagd = n;
    fetch(`/api/lthema?naam=${encodeURIComponent(n)}`).then(r => r.json()).then(res => {
      const server = geldig(res && res.thema);
      const hier = geldig(lees(SLEUTEL));
      const eigenaar = lees('lancelot-lthema-naam');
      if (!server && hier && (!eigenaar || eigenaar === n)) return bewaar(hier);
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
    schrijf(SLEUTEL, t);
    cookie(t);
    zet(t);
    const n = naam();
    if (!n) return;
    schrijf('lancelot-lthema-naam', n);
    fetch('/api/lthema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ naam: n, thema: t }) }).catch(() => {});
  }

  // De kiezer: één groot venster met acht kaarten (een prent en één zin).
  function kiezer() {
    let v = document.getElementById('lt-venster');
    if (!v) {
      v = document.createElement('div');
      v.id = 'lt-venster';
      v.setAttribute('role', 'dialog');
      v.setAttribute('aria-modal', 'true');
      v.innerHTML = '<div class="lt-doos"><h2 class="lt-kop"></h2><p class="lt-uitleg"></p><div class="lt-lijst"></div><button type="button" class="secondary lt-sluit"></button></div>';
      v.querySelector('.lt-kop').textContent = 'Kies je thema';
      v.querySelector('.lt-uitleg').textContent = 'Zo ziet LANcelot eruit op jouw scherm. Het bord verandert niet.';
      v.querySelector('.lt-sluit').textContent = 'Klaar';
      const lijst = v.querySelector('.lt-lijst');
      for (const t of THEMAS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lt-keuze';
        b.dataset.id = t.id;
        b.innerHTML = '<span class="lt-prent"></span><strong></strong><span class="lt-zin"></span>';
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
    v.classList.remove('hidden');
  }

  function start() {
    if (!leerlingPagina()) { zet(''); return; }
    if (html.dataset.ltnieuw) { delete html.dataset.ltnieuw; cookie(geldig(lees(SLEUTEL)), true); }
    zet(lees(SLEUTEL));
    haal();
    // De naam komt soms pas na het aanmelden: dan alsnog bij de pc navragen.
    setInterval(haal, 3000);
    document.addEventListener('click', e => { if (e.target.closest('[data-lthema-knop]')) { e.preventDefault(); kiezer(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.LThema = { kies: kiezer, zet: bewaar };
})();
