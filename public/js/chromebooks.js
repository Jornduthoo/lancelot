// Namen › Chromebooks: welke sites staan open, terug naar LANcelot, vastzetten, kijk naar het bord, geschiedenis.
// De gegevens komen van de LANcelot-extensie op de Chromebooks (src/chromebooks.js).
const socket = io({ query: { role: 'host' } });
const $ = id => document.getElementById(id);
const klein = new URLSearchParams(location.search).has('klein');
if (klein) document.body.classList.add('cb-klein');
// Les › Schermen (nieuwe indeling, Jorn 4 dec): in een eigen tabblad alleen alle schermen, met de drie knoppen voor de hele klas.
const alleenSchermen = new URLSearchParams(location.search).has('schermen');
if (alleenSchermen) {
  document.body.classList.add('cb-alleen-schermen');
  document.title = 'LANcelot · Schermen';
  const sub = document.querySelector('.topbar .subtitle');
  if (sub) sub.textContent = 'Schermen';
}
$('brand').addEventListener('click', () => { location.href = '/host'; });
$('to-home').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = '/host'; });

let data = { instellingen: {}, toestellen: [], namen: [], pauze: {} };
const fout = r => { if (r && r.error) { Ui.melding(r.error); return true; } return false; };
const tijd = ms => new Date(ms).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
const duur = (van, tot) => { const m = Math.round((tot - van) / 60000); return m < 1 ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} u ${m % 60} min`; };

// ---------- Schakelaars ----------
function schakel(id, aan) { $(id).setAttribute('aria-pressed', aan ? 'true' : 'false'); }
function tekenSchakels() {
  const s = data.instellingen || {};
  schakel('cb-tonen', s.tonen);
  schakel('cb-vast', s.vast);
  schakel('cb-bord', data.pauze && data.pauze.aan);
  schakel('cb-wazig', s.wazig !== false);
  schakel('cb-s-vast', s.vast);
  $('cb-s-vast').textContent = s.vast ? '🔓 Losmaken' : '🔒 Vastzetten';
  schakel('cb-s-bord', data.pauze && data.pauze.aan);
  $('cb-s-bord').textContent = data.pauze && data.pauze.aan ? '▶ Verder werken' : '👀 Kijk naar het bord';
  $('cb-slot-stijl').value = s.slotScherm || 'a';
  $('cb-bord-stijl').value = s.bordScherm || 'a';
  $('cb-slot-zin').classList.toggle('hidden', s.slotScherm !== 'f');
  if (document.activeElement !== $('cb-slot-zin')) $('cb-slot-zin').value = s.slotZin || '';
  schakel('cb-sturen', !!data.scherm);
  $('cb-gesch-aan').checked = !!s.geschiedenis;
  if (s.dagen) $('cb-dagen').value = String(s.dagen);
  if (document.activeElement !== $('cb-lk')) $('cb-lk').value = (s.leerkrachten || []).join(', ');
  tekenSites();
  tekenNamen();
  tekenVrij();
}
const zet = w => socket.emit('cb-zet', w, r => { if (!fout(r)) { data.instellingen = r; tekenSchakels(); } });
// Wat de leerlingen zien (A tot F): apart bij vastzetten en bij Kijk naar het bord.
$('cb-slot-stijl').addEventListener('change', e => zet({ slotScherm: e.target.value }));
$('cb-bord-stijl').addEventListener('change', e => zet({ bordScherm: e.target.value }));
$('cb-slot-zin').addEventListener('change', e => zet({ slotZin: e.target.value.trim() }));
$('cb-stijl-voorbeeld').addEventListener('click', e => { e.preventDefault(); window.open('/img/chromebook-schermen.webp', '_blank'); });
$('cb-tonen').addEventListener('click', () => zet({ tonen: !data.instellingen.tonen }));
$('cb-vast').addEventListener('click', () => zet({ vast: !data.instellingen.vast }));
// "Kijk naar het bord": alleen de Chromebooks, met een eigen zin als je die typt. Jouw scherm blijft werken.
$('cb-bord').addEventListener('click', () => {
  const aan = !(data.pauze && data.pauze.aan);
  socket.emit('cb-kijkbord', { aan, tekst: aan ? $('cb-bord-tekst').value.trim() : '' }, r => { if (!fout(r)) { data.pauze = r; tekenSchakels(); } });
});
$('cb-bord-form').addEventListener('submit', e => {
  e.preventDefault();
  socket.emit('cb-kijkbord', { aan: true, tekst: $('cb-bord-tekst').value.trim() }, r => { if (!fout(r)) { data.pauze = r; tekenSchakels(); } });
});
socket.on('cb-stand', s => { if (s && s.bord) { data.pauze = s.bord; tekenSchakels(); } });
socket.on('cb-instellingen', s => { data.instellingen = s; tekenSchakels(); });
$('cb-gesch-aan').addEventListener('change', e => zet({ geschiedenis: e.target.checked }));
$('cb-dagen').addEventListener('change', e => zet({ dagen: Number(e.target.value) }));
$('cb-lk-form').addEventListener('submit', e => {
  e.preventDefault();
  socket.emit('cb-zet', { leerkrachten: $('cb-lk').value }, r => { if (!fout(r)) { data.instellingen = r; tekenSchakels(); Ui.melding('Bewaard.'); } });
});

// Toegelaten sites: elk een blokje met ✕; Toevoegen zet er één bij zonder de rest te wissen.
const zetSites = (sites, klaar) => socket.emit('cb-zet', { sites }, r => { if (!fout(r)) { data.instellingen = r; tekenSchakels(); if (klaar) klaar(); } });
function tekenSites() {
  const l = data.instellingen.sites || [];
  $('cb-site-lijst').replaceChildren(...(l.length ? l.map(h => {
    const c = document.createElement('span');
    c.className = 'cb-site';
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.title = 'Weghalen';
    x.addEventListener('click', () => zetSites(l.filter(y => y !== h)));
    c.append(h, x);
    return c;
  }) : [Object.assign(document.createElement('span'), { className: 'muted small', textContent: 'Nog geen: alleen LANcelot mag open.' })]));
}
$('cb-sites-form').addEventListener('submit', e => {
  e.preventDefault();
  const nieuw = $('cb-sites').value.trim();
  if (nieuw) zetSites([...(data.instellingen.sites || []), nieuw], () => { $('cb-sites').value = ''; });
});
// Wie zit nu bij mij: een vinkje per naam van de klaslijst.
function tekenNamen() {
  const elders = new Set((data.instellingen.elders || []).map(n => n.toLowerCase()));
  $('cb-namen').replaceChildren(...(data.namen || []).map(n => {
    const l = document.createElement('label');
    const hier = !elders.has(n.toLowerCase());
    l.className = 'cb-naam' + (hier ? '' : ' weg');
    const v = document.createElement('input');
    v.type = 'checkbox';
    v.checked = hier;
    v.addEventListener('change', () => socket.emit('cb-zet', { elders: { naam: n, aan: !v.checked } }, r => { if (!fout(r)) { data.instellingen = r; tekenSchakels(); laad(); } }));
    l.append(v, document.createTextNode(n));
    return l;
  }));
}

// Vrijgesteld van vastzetten: tik op een naam om die aan of uit te zetten.
function tekenVrij() {
  const vrij = new Set((data.instellingen.vrij || []).map(n => n.toLowerCase()));
  $('cb-vrij').replaceChildren(...(data.namen || []).map(n => {
    const k = document.createElement('button');
    const aan = vrij.has(n.toLowerCase());
    k.type = 'button';
    k.className = 'cb-naam cb-vrij-naam' + (aan ? ' aan' : '');
    k.setAttribute('aria-pressed', aan ? 'true' : 'false');
    k.textContent = (aan ? '🔓 ' : '') + n;
    k.addEventListener('click', () => zet({ vrij: { naam: n, aan: !aan } }));
    return k;
  }));
}

$('cb-s-vast').addEventListener('click', () => zet({ vast: !data.instellingen.vast }));
$('cb-s-bord').addEventListener('click', () => {
  const aan = !(data.pauze && data.pauze.aan);
  socket.emit('cb-kijkbord', { aan, tekst: '' }, r => { if (!fout(r)) { data.pauze = r; tekenSchakels(); } });
});
$('cb-s-terug').addEventListener('click', () => socket.emit('cb-terug', {}, r => { if (!fout(r)) Ui.melding('Alle Chromebooks gaan naar LANcelot.'); }));
$('cb-terug').addEventListener('click', () => socket.emit('cb-terug', {}, r => { if (!fout(r)) Ui.melding('Alle Chromebooks gaan naar LANcelot.'); }));
$('cb-link').addEventListener('submit', e => {
  e.preventDefault();
  const url = $('cb-url').value.trim();
  if (!url) return;
  socket.emit('cb-open', { url }, r => { if (!fout(r)) { $('cb-url').value = ''; Ui.melding('De link gaat open op alle Chromebooks.'); } });
});

// ---------- Nu ----------
function kaart(t) {
  const k = document.createElement('article');
  k.className = 'cb-kaart' + (t.elders ? ' elders' : '') + (t.nietHier ? ' niet-hier' : '');
  const kop = document.createElement('div');
  kop.className = 'cb-kaart-kop';
  const naam = document.createElement('strong');
  naam.textContent = t.naam || t.email.split('@')[0] || 'Chromebook';
  // Klik op de naam (of 🖥): het scherm van dit kind groot.
  naam.className = 'cb-naam-knop';
  naam.title = 'Scherm bekijken';
  naam.addEventListener('click', () => openGroot(t.sid));
  const kijkKnop = document.createElement('button');
  kijkKnop.type = 'button';
  kijkKnop.className = 'secondary';
  kijkKnop.textContent = '🖥 Scherm';
  kijkKnop.addEventListener('click', () => openGroot(t.sid));
  kop.append(naam);
  // Nog niet (zeker) gekoppeld: kies de leerling.
  if (!t.gekoppeld) {
    const sel = document.createElement('select');
    sel.title = 'Welke leerling is dit?';
    sel.innerHTML = '<option value="">Wie is dit?</option>';
    for (const n of data.namen) { const o = document.createElement('option'); o.value = n; o.textContent = n; if (n === t.naam) o.selected = true; sel.append(o); }
    sel.addEventListener('change', () => socket.emit('cb-koppel', { email: t.email, naam: sel.value }, r => { if (!fout(r)) laad(); }));
    kop.append(sel);
  }
  const mail = document.createElement('small');
  mail.className = 'cb-mail';
  mail.textContent = t.email || '';
  const waar = document.createElement('div');
  waar.className = 'cb-waar';
  waar.textContent = t.nietHier ? '🚪 Zit elders: niet vastgezet' : t.vrij && data.instellingen.vast ? '🔓 Vrijgesteld: niet vastgezet' : !t.actief ? '💤 Niet actief' : t.actief.soort === 'lancelot' ? '✅ In LANcelot' : t.actief.soort === 'web' ? `🌐 ${t.actief.host}` : '🗂 Nieuw tabblad';
  const ul = document.createElement('ul');
  for (const tab of t.tabs) {
    const li = document.createElement('li');
    if (tab.actief) li.className = 'actief';
    const s = document.createElement('span');
    s.textContent = tab.soort === 'lancelot' ? 'LANcelot' : tab.soort === 'web' ? `${tab.host} · ${tab.titel}` : (tab.titel || 'Nieuw tabblad');
    s.title = tab.titel;
    li.append(s);
    if (tab.soort !== 'lancelot') {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'secondary';
      x.textContent = '✕';
      x.title = 'Dit tabblad sluiten';
      x.addEventListener('click', () => socket.emit('cb-sluit', { sid: t.sid, tab: tab.id }, r => { if (!fout(r)) setTimeout(laad, 800); }));
      li.append(x);
    }
    ul.append(li);
  }
  const knoppen = document.createElement('div');
  knoppen.className = 'cb-kaart-knoppen';
  const terug = document.createElement('button');
  terug.type = 'button';
  terug.className = 'secondary';
  terug.textContent = '↩ Naar LANcelot';
  terug.addEventListener('click', () => socket.emit('cb-terug', { sid: t.sid }, fout));
  if (!t.nietHier) knoppen.append(kijkKnop);
  knoppen.append(terug);
  k.append(kop, mail, waar, ul, knoppen);
  return k;
}
function tekenNu() {
  const l = data.toestellen || [];
  $('cb-leeg').classList.toggle('hidden', l.length > 0);
  // Wie op een andere site zit, eerst.
  const rij = l.slice().sort((a, b) => (b.elders - a.elders) || (a.naam || a.email).localeCompare(b.naam || b.email, 'nl'));
  $('cb-raster').replaceChildren(...rij.map(kaart));
}
function laad() {
  socket.emit('cb-lijst', {}, r => {
    if (!r || fout(r)) return;
    data = r;
    tekenSchakels();
    tekenNu();
    if (tab === 'schermen') tekenSchermen();
    $('cb-beleid').textContent = JSON.stringify({ server: { Value: r.adres } });
    tekenAfstand(r.afstand);
    const wie = $('cb-wie');
    const gekozen = wie.value;
    wie.innerHTML = '<option value="">Iedereen</option>';
    for (const n of r.namen) { const o = document.createElement('option'); o.value = n; o.textContent = n; wie.append(o); }
    wie.value = gekozen;
  });
}
socket.on('connect', laad);
socket.on('cb-bord', () => { if (tab === 'nu' || tab === 'schermen') laad(); });
setInterval(() => { if ((tab === 'nu' || tab === 'schermen') && !document.hidden) laad(); }, 5000);

// ---------- Schermen ----------
// Zolang dit tabblad openstaat, sturen de Chromebooks om de paar seconden een klein beeld (src/chromebooks.js).
const beelden = new Map(); // sid -> { url, fout }
const kaarten = new Map(); // sid -> element
const onthuld = new Set(); // wazig, maar de leerkracht klikte op 👁
let groot = '';
const wazig = t => data.instellingen.wazig !== false && t.toets && !onthuld.has(t.sid);
const waarZin = t => t.toets ? '📝 Toets' : !t.actief ? '💤 Niet actief' : t.actief.soort === 'lancelot' ? '✅ LANcelot' : t.actief.soort === 'web' ? `🌐 ${t.actief.host}` : '🗂 Nieuw tabblad';
const FOUT = { intern: 'Een pagina van Chrome zelf (geen beeld).', dicht: 'Chromebook dicht of geen venster open.' };
function zetBeeld(img, leeg, b) {
  if (b && b.url) { if (img.getAttribute('src') !== b.url) img.src = b.url; img.classList.remove('hidden'); leeg.textContent = ''; }
  else { img.removeAttribute('src'); img.classList.add('hidden'); leeg.textContent = b && b.fout ? (FOUT[b.fout] || '') : 'Beeld komt eraan…'; }
}
function schermKaart(t) {
  let k = kaarten.get(t.sid);
  if (!k) {
    k = document.createElement('article');
    k.className = 'cb-scherm';
    k.innerHTML = '<div class="cb-scherm-kop"><strong></strong><span></span><button type="button" class="secondary hidden" title="Toch kijken">👁</button></div><div class="cb-scherm-beeld"><img alt="" class="hidden"><p></p></div>';
    k.querySelector('button').addEventListener('click', e => { e.stopPropagation(); if (onthuld.has(t.sid)) onthuld.delete(t.sid); else onthuld.add(t.sid); tekenSchermen(); });
    // Eén tik is genoeg (ook op het bord met een vinger); dubbelklikken werkt ook nog.
    k.addEventListener('click', () => openGroot(k.dataset.sid));
    k.dataset.sid = t.sid;
    kaarten.set(t.sid, k);
  }
  k.classList.toggle('elders', !!t.elders);
  k.querySelector('strong').textContent = t.naam || t.email.split('@')[0] || 'Chromebook';
  const zin = k.querySelector('span');
  zin.textContent = waarZin(t);
  zin.title = t.actief ? t.actief.titel || '' : '';
  const oog = k.querySelector('button');
  oog.classList.toggle('hidden', !(data.instellingen.wazig !== false && t.toets));
  k.querySelector('.cb-scherm-beeld').classList.toggle('cb-wazig', wazig(t));
  zetBeeld(k.querySelector('img'), k.querySelector('p'), beelden.get(t.sid));
  return k;
}
function tekenSchermen() {
  const l = (data.toestellen || []).filter(t => !t.nietHier);
  $('cb-schermen-leeg').classList.toggle('hidden', l.length > 0);
  const rij = l.slice().sort((a, b) => (a.naam || a.email).localeCompare(b.naam || b.email, 'nl'));
  for (const sid of kaarten.keys()) if (!rij.some(t => t.sid === sid)) { kaarten.delete(sid); const b = beelden.get(sid); if (b && b.url) URL.revokeObjectURL(b.url); beelden.delete(sid); }
  $('cb-schermen').replaceChildren(...rij.map(schermKaart));
  if (groot) tekenGroot();
}
socket.on('cb-beeld', ({ sid, beeld, fout: f } = {}) => {
  if (!sid) return;
  const oud = beelden.get(sid);
  const b = { url: beeld ? URL.createObjectURL(new Blob([beeld], { type: 'image/jpeg' })) : '', fout: f || '' };
  beelden.set(sid, b);
  const k = kaarten.get(sid);
  if (k) zetBeeld(k.querySelector('img'), k.querySelector('p'), b);
  if (sid === groot) zetBeeld($('cb-groot-img'), $('cb-groot-leeg'), b);
  // Het oude beeld pas vrijgeven als het nieuwe getekend is (anders flikkert het).
  if (oud && oud.url) setTimeout(() => URL.revokeObjectURL(oud.url), 2000);
});
// Laten weten dat er gekeken wordt (en naar wie groot); zonder dit bericht stoppen de Chromebooks vanzelf.
function meldKijken() {
  const aan = (tab === 'schermen' || !!groot) && !document.hidden;
  socket.emit('cb-kijk', { aan, groot, alleen: tab !== 'schermen' }, () => {});
}
setInterval(() => { if (tab === 'schermen' || groot) meldKijken(); }, 4000);
document.addEventListener('visibilitychange', meldKijken);
socket.on('connect', () => { if (tab === 'schermen') meldKijken(); });

function grootToestel() { return (data.toestellen || []).find(t => t.sid === groot); }
function tekenGroot() {
  const t = grootToestel();
  if (!t) return sluitGroot();
  $('cb-groot-naam').textContent = t.naam || t.email.split('@')[0] || 'Chromebook';
  $('cb-groot-waar').textContent = waarZin(t) + (t.actief && t.actief.titel ? ` · ${t.actief.titel}` : '');
  $('cb-groot-oog').classList.toggle('hidden', !(data.instellingen.wazig !== false && t.toets));
  $('cb-groot-oog').textContent = onthuld.has(t.sid) ? '🌫 Wazig' : '👁 Toon';
  $('cb-groot-sluit').classList.toggle('hidden', !(t.actief && t.actief.soort !== 'lancelot'));
  document.querySelector('.cb-groot-beeld').classList.toggle('cb-wazig', wazig(t));
  zetBeeld($('cb-groot-img'), $('cb-groot-leeg'), beelden.get(t.sid));
}
function openGroot(sid) {
  groot = sid;
  $('cb-groot').classList.remove('hidden');
  tekenGroot();
  meldKijken();
}
function sluitGroot() {
  groot = '';
  $('cb-groot').classList.add('hidden');
  meldKijken();
}
$('cb-groot-dicht').addEventListener('click', sluitGroot);
// Wegklikken: Klaar, Escape, of gewoon op het beeld of de rand klikken.
$('cb-groot').addEventListener('click', e => { if (e.target === $('cb-groot') || e.target.closest('.cb-groot-beeld')) sluitGroot(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && groot) sluitGroot(); });
$('cb-groot-oog').addEventListener('click', () => { if (onthuld.has(groot)) onthuld.delete(groot); else onthuld.add(groot); tekenSchermen(); });
$('cb-groot-terug').addEventListener('click', () => socket.emit('cb-terug', { sid: groot }, r => { if (!fout(r)) Ui.melding('Deze Chromebook gaat naar LANcelot.'); }));
$('cb-groot-sluit').addEventListener('click', () => {
  const t = grootToestel();
  if (t && t.actief) socket.emit('cb-sluit', { sid: t.sid, tab: t.actief.id }, r => { if (!fout(r)) setTimeout(laad, 800); });
});
$('cb-wazig').addEventListener('click', () => zet({ wazig: data.instellingen.wazig === false }));
$('cb-naar-schermen').addEventListener('click', () => toonTab('schermen'));

// Mijn scherm sturen: een klein venster neemt het scherm op en stuurt het (public/js/scherm-sturen.js).
$('cb-sturen').addEventListener('click', () => {
  if (data.scherm) return socket.emit('cb-scherm', { aan: false }, r => { if (!fout(r)) { data.scherm = r.aan; tekenSchakels(); } });
  const w = window.open('/scherm-sturen', 'lancelot-scherm-sturen', 'width=460,height=360');
  if (!w) Ui.melding('Je browser hield het venster tegen. Sta pop-ups toe voor LANcelot.');
});
socket.on('cb-scherm', ({ aan } = {}) => { data.scherm = !!aan; tekenSchakels(); });

// ---------- Geschiedenis ----------
function laadDagen() {
  socket.emit('cb-dagen', {}, dagen => {
    if (!Array.isArray(dagen)) return;
    const sel = $('cb-dag');
    const gekozen = sel.value;
    sel.innerHTML = '';
    for (const d of dagen) {
      const o = document.createElement('option');
      o.value = d;
      o.textContent = new Date(d + 'T12:00').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' });
      sel.append(o);
    }
    if (gekozen && dagen.includes(gekozen)) sel.value = gekozen;
    laadGeschiedenis();
  });
}
// Zoeken: over alle dagen; de lijst toont dan ook de datum.
const datumKort = ms => new Date(ms).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
let zoekTimer = null;
$('cb-zoek').addEventListener('input', () => { clearTimeout(zoekTimer); zoekTimer = setTimeout(laadGeschiedenis, 250); });
function laadGeschiedenis() {
  const zoek = $('cb-zoek').value.trim();
  $('cb-dag-label').classList.toggle('hidden', !!zoek);
  if (zoek) {
    socket.emit('cb-zoek', { tekst: zoek, wie: $('cb-wie').value }, r => {
      if (!r || fout(r) || zoek !== $('cb-zoek').value.trim()) return;
      const zonder = $('cb-zonder-lancelot').checked;
      toonBezoeken(r.bezoeken.filter(b => !zonder || b.host !== 'LANcelot'), true);
      $('cb-gesch-leeg').textContent = zoek.length < 2 ? 'Typ minstens 2 letters.' : !r.bezoeken.length ? 'Niets gevonden.' : r.meer ? 'Alleen de 300 nieuwste bezoeken.' : '';
    });
    return;
  }
  const datum = $('cb-dag').value;
  if (!datum) { $('cb-gesch').innerHTML = ''; $('cb-gesch-leeg').textContent = 'Nog geen geschiedenis.'; return; }
  socket.emit('cb-geschiedenis', { datum, wie: $('cb-wie').value }, r => {
    if (!r || fout(r)) return;
    const zonder = $('cb-zonder-lancelot').checked;
    const rij = r.bezoeken.filter(b => !zonder || b.host !== 'LANcelot');
    toonBezoeken(rij, false);
    $('cb-gesch-leeg').textContent = rij.length ? '' : 'Niets op deze dag.';
  });
}
function toonBezoeken(rij, metDatum) {
  $('cb-gesch').replaceChildren(...rij.map(b => {
    const tr = document.createElement('tr');
    if (b.host === 'LANcelot') tr.className = 'lancelot';
    const d = duur(b.van, b.tot);
    for (const tekst of [`${metDatum ? datumKort(b.van) + ' ' : ''}${tijd(b.van)}${d ? ` · ${d}` : ''}`, b.naam, b.host, b.titel]) {
      const td = document.createElement('td');
      td.textContent = tekst;
      tr.append(td);
    }
    return tr;
  }));
}
$('cb-dag').addEventListener('change', laadGeschiedenis);
$('cb-wie').addEventListener('change', laadGeschiedenis);
$('cb-zonder-lancelot').addEventListener('change', laadGeschiedenis);
$('cb-wis').addEventListener('click', async () => {
  if (!await Ui.vraag('De hele surfgeschiedenis wissen? Dat kan niet ongedaan gemaakt worden.')) return;
  socket.emit('cb-wis', {}, r => { if (!fout(r)) laadDagen(); });
});

// ---------- Installeren ----------
$('cb-kopieer').addEventListener('click', () => Ui.kopieer ? Ui.kopieer($('cb-beleid').textContent) : navigator.clipboard.writeText($('cb-beleid').textContent));

// Van overal bedienen: een code voor de Chrome van de leerkracht, en alles weer loskoppelen.
function tekenAfstand(a) {
  if (!a) return;
  const n = a.gekoppeld || 0;
  $('cb-afstand-stand').textContent = (n === 1 ? '1 Chrome gekoppeld.' : `${n} Chromes gekoppeld.`) + ' '
    + (a.adres ? `Van buitenaf via ${a.adres}` : 'De tunnel staat uit: van buitenaf werkt het nu niet.');
  $('cb-afstand-los').classList.toggle('hidden', !n);
  const code = a.code && a.code.tot > Date.now() ? a.code.code : '';
  $('cb-afstand-toon').textContent = code ? `${code.slice(0, 3)} ${code.slice(3)}` : '';
  $('cb-afstand-toon').classList.toggle('hidden', !code);
}
$('cb-afstand-code').addEventListener('click', () => socket.emit('cb-afstand-code', {}, r => { if (!fout(r)) tekenAfstand(r); }));
$('cb-afstand-los').addEventListener('click', async () => {
  if (!await Ui.vraag('Alle Chromes loskoppelen? Ze kunnen de Chromebooks dan niet meer van overal bedienen tot je opnieuw koppelt.')) return;
  socket.emit('cb-afstand-los', {}, r => { if (!fout(r)) tekenAfstand(r); });
});
socket.on('cb-afstand', tekenAfstand);

// ---------- Tabbladen ----------
let tab = 'nu';
function toonTab(t) {
  tab = t;
  for (const b of document.querySelectorAll('.cb-tabs button')) b.classList.toggle('on', b.dataset.tab === t);
  for (const s of document.querySelectorAll('section.cb-tab')) s.classList.toggle('hidden', s.dataset.tab !== t);
  if (t === 'geschiedenis') laadDagen();
  if (t === 'nu' || t === 'schermen') laad();
  if (t !== 'schermen' && groot) sluitGroot();
  meldKijken();
  if (!klein && !alleenSchermen) history.replaceState(null, '', t === 'nu' ? location.pathname : `#${t}`);
}
for (const b of document.querySelectorAll('.cb-tabs button')) b.addEventListener('click', () => toonTab(b.dataset.tab));
if (alleenSchermen) toonTab('schermen');
else if (['schermen', 'geschiedenis', 'installeren'].includes(location.hash.slice(1))) toonTab(location.hash.slice(1));
