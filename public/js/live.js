// Les › Live (nieuwe indeling, Jorn 4 dec): elke leerling een kaartje met bijna alles wat je tijdens de les wil weten.
// Hulp (rood), buiten LANcelot (oranje, met wat er openstaat), lang op één vraag of toets op slot (goud), klaar (groen),
// zit elders (stippellijn). Tik op een kaartje: alle opties (helpen, toets, Chromebook, volgende taak).
// Gegevens: les-taken (de open taken), cb-lijst (Chromebooks), hulp-lijst. Niets nieuws bewaard: alles gebruikt
// wat Taken, De Proef en Chromebooks al doen.
'use strict';
const socket = io({ query: { role: 'host' } });
const $ = id => document.getElementById(id);
const maak = (tag, cls, tekst) => { const e = document.createElement(tag); if (cls) e.className = cls; if (tekst !== undefined) e.textContent = tekst; return e; };
const key = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
const fout = r => { if (r && r.error) { Ui.melding(r.error); return true; } return false; };
const nieuwTab = url => window.open(url, '_blank');
$('brand').addEventListener('click', () => { location.href = '/host'; });

const GRENS = 5; // vanaf zoveel minuten op één vraag: "lang op één vraag"
let urlTaak = new URLSearchParams(location.search).get('taak') || '';
const st = { taken: [], cb: null, hulp: [], taak: '', filter: 'alle', beelden: true, open: '', groot: '' };
try { st.beelden = localStorage.getItem('lv-beelden') !== '0'; } catch {}
const beelden = new Map(); // sid -> { url, fout }
const onthuld = new Set(); // wazig tijdens een toets, maar de leerkracht tikte op 👁

// ---------- Per leerling alles bijeen ----------
const SOORT_IC = { proef: '📝', quiz: '❓', oefenblad: '📄' };
const minSinds = (iso, nu) => iso ? Math.max(0, (nu - Date.parse(iso)) / 60000) : null;
// Zoals de Live-kaders (live-raster.js): toets = hoe lang op deze vraag; quiz en oefenblad = hoe lang niets gedaan.
function stand(t, l, nu) {
  const toets = t.soort === 'proef';
  const stil = minSinds(l.actief, nu) || 0;
  const min = l.status !== 'bezig' ? null : toets ? minSinds(l.posSinds, nu) : l.actief ? stil : null;
  const achter = min !== null && min >= GRENS && (!toets || stil >= 1);
  const nr = toets ? l.pos + 1 : Math.min(l.gedaan + 1, l.totaal || l.gedaan + 1);
  const van = toets ? l.paginas : l.totaal;
  const wat = l.opSlot ? '🔒 Toets op slot'
    : l.status === 'klaar' ? `✔ Klaar${l.klaar ? ` om ${LiveRaster.uurTekst(l.klaar)}` : ''}`
    : l.status === 'bezig' && t.soort === 'oefenblad' ? `${achter ? '⚠ ' : ''}Bezig${min !== null && min >= 1 ? ` · ${Math.floor(min)} min niets ingevuld` : ''}`
    : l.status === 'bezig' ? `${achter ? '⚠ ' : ''}Vraag ${nr}${van ? ` van ${van}` : ''}${min !== null ? ` · ${min < 1 ? 'net' : `${Math.floor(min)} min`}` : ''}`
    : l.afwezig ? 'Afwezig: haalt in' : 'Nog niet begonnen';
  const pct = l.status === 'klaar' ? 100 : l.totaal ? Math.round((l.gedaan / l.totaal) * 100) : 0;
  return { wat, pct, achter };
}
const ORDE = { bezig: 0, nieuw: 1, klaar: 2 };
function takenVan(naam) {
  const k = key(naam);
  const uit = [];
  for (const t of st.taken) {
    if (st.taak && t.id !== st.taak) continue;
    const l = (t.leerlingen || []).find(x => !x.niet && key(x.naam) === k);
    if (l) uit.push({ t, l });
  }
  // Waar hij net nog aan werkte eerst (ook een toets die hij net inleverde, Jorn 8 dec: niet een oud blad van vorige week),
  // dan wat hij bezig is, dan wat nog moet, dan wat klaar is.
  const nu = Date.now();
  return uit.sort((a, b) => {
    const ra = recent(a.l, nu), rb = recent(b.l, nu);
    if (ra || rb) return rb - ra;
    return (ORDE[a.l.status] ?? 3) - (ORDE[b.l.status] ?? 3) || laatst(b.l) - laatst(a.l);
  });
}
// Het laatste wat de leerling aan deze taak deed: een vraag verder, iets ingevuld of ingeleverd.
function laatst(l) {
  return Math.max(0, ...[l.posSinds, l.actief, l.status === 'klaar' ? l.klaar : null].map(x => (x && Date.parse(x)) || 0));
}
// Binnen de laatste drie uur: dan telt alleen hoe kort geleden.
const RECENT = 3 * 60 * 60000;
const recent = (l, nu) => { const t = laatst(l); return nu - t < RECENT ? t : 0; };
const toestelVan = naam => ((st.cb && st.cb.toestellen) || []).find(t => t.naam && key(t.naam) === key(naam)) || null;
const eldersLijst = () => (((st.cb && st.cb.instellingen) || {}).elders || []).map(key);
const hulpVan = naam => st.hulp.find(h => key(h.naam) === key(naam)) || null;
const namen = () => {
  const n = (st.cb && st.cb.namen) || [];
  // Ook wie een taak heeft maar (nog) niet in de klaslijst staat, zoals een gast.
  const extra = new Set();
  for (const t of st.taken) for (const l of t.leerlingen || []) if (!l.niet && !n.some(x => key(x) === key(l.naam))) extra.add(l.naam);
  return [...n, ...extra];
};

function leerling(naam, nu) {
  const tk = takenVan(naam);
  const hoofd = tk[0] || null;
  const s = hoofd ? stand(hoofd.t, hoofd.l, nu) : null;
  const cb = toestelVan(naam);
  const elders = eldersLijst().includes(key(naam)) || !!(cb && cb.nietHier);
  const hulp = hulpVan(naam);
  const buiten = !elders && !!(cb && cb.actief && cb.actief.soort === 'web');
  const slot = tk.some(x => x.l.opSlot);
  const achter = !!(s && s.achter);
  const klaar = tk.length > 0 && tk.every(x => x.l.status === 'klaar');
  return { naam, tk, hoofd, s, cb, elders, hulp, buiten, slot, achter, klaar };
}
const GEWICHT = p => p.hulp ? 0 : p.buiten ? 1 : p.slot ? 2 : p.achter ? 3 : p.elders ? 6 : p.klaar ? 5 : 4;
const FILTERS = [
  ['alle', 'Iedereen', () => true],
  ['hulp', '✋ Hulp', p => !!p.hulp],
  ['buiten', '🌐 Buiten LANcelot', p => p.buiten],
  ['achter', '⚠ Lang op één vraag', p => p.achter || p.slot],
  ['klaar', '✔ Klaar', p => p.klaar],
  ['elders', '🚪 Zit elders', p => p.elders],
];

// ---------- Kaartjes ----------
function openZin(p) {
  if (p.elders) return '🚪 Zit vandaag elders';
  const c = p.cb;
  if (!c) return '';
  if (c.toets) return '🛡 In de toets';
  if (!c.actief) return '💤 Chromebook niet actief';
  if (c.actief.soort === 'lancelot') return `🛡 LANcelot${c.actief.titel ? ` · ${c.actief.titel}` : ''}`;
  if (c.actief.soort === 'web') return `🌐 ${c.actief.host}${c.actief.titel ? ` · ${c.actief.titel}` : ''}`;
  return '🗂 Nieuw tabblad';
}
const wazig = c => c && c.toets && ((st.cb && st.cb.instellingen) || {}).wazig !== false && !onthuld.has(c.sid);
function zetBeeld(img, leeg, b) {
  if (b && b.url) { if (img.getAttribute('src') !== b.url) img.src = b.url; img.classList.remove('hidden'); leeg.textContent = ''; }
  else { img.removeAttribute('src'); img.classList.add('hidden'); leeg.textContent = b && b.fout === 'dicht' ? 'Chromebook dicht' : b && b.fout ? 'Geen beeld' : 'Beeld komt eraan…'; }
}
function kaart(p) {
  const k = maak('button', 'lv-kaart');
  k.type = 'button';
  k.dataset.naam = p.naam;
  for (const c of ['hulp', 'buiten', 'slot', 'achter', 'klaar', 'elders']) if (p[c]) k.classList.add(c);
  const kop = maak('div', 'lv-k-kop');
  kop.append(maak('strong', 'lv-k-naam', p.naam));
  if (p.hulp) kop.append(maak('span', 'lv-k-hulp', `✋ ${p.hulp.plaats}`));
  if (p.tk.length > 1) kop.append(maak('span', 'lv-k-meer', `+${p.tk.length - 1}`));
  k.append(kop);
  if (p.hoofd) {
    const t = p.hoofd.t;
    k.append(maak('span', 'lv-k-taak', `${SOORT_IC[t.soort] || '📄'} ${t.titel}`));
    k.append(maak('span', 'lv-k-wat', p.s.wat));
    const balk = maak('span', 'lv-k-balk');
    balk.appendChild(maak('i')).style.width = `${p.s.pct}%`;
    k.append(balk);
  } else k.append(maak('span', 'lv-k-wat muted', 'Geen open taak'));
  const zin = openZin(p);
  if (zin) { const o = maak('span', 'lv-k-open', zin); o.title = zin; k.append(o); }
  if (st.beelden && p.cb && !p.elders) {
    const b = maak('span', 'lv-k-beeld');
    if (wazig(p.cb)) b.classList.add('cb-wazig');
    const img = maak('img'); img.alt = ''; img.className = 'hidden';
    const leeg = maak('span', 'lv-k-beeld-leeg');
    b.append(img, leeg);
    zetBeeld(img, leeg, beelden.get(p.cb.sid));
    b.dataset.sid = p.cb.sid;
    k.append(b);
  }
  k.title = 'Tik voor alle opties';
  // Het paneel toont de taak van dit kaartje en blijft daarbij, ook als de volgorde intussen verandert (Jorn 8 dec).
  k.addEventListener('click', () => openPaneel(p.naam, p.hoofd ? p.hoofd.t.id : ''));
  return k;
}

function teken() {
  const nu = Date.now();
  const alle = namen().map(n => leerling(n, nu));
  // Taakkeuze: alleen wie die taak heeft.
  const zicht = st.taak ? alle.filter(p => p.tk.length) : alle;
  const f = FILTERS.find(x => x[0] === st.filter) || FILTERS[0];
  const rij = zicht.filter(f[2]).sort((a, b) => GEWICHT(a) - GEWICHT(b) || (a.hulp && b.hulp ? a.hulp.plaats - b.hulp.plaats : 0) || a.naam.localeCompare(b.naam, 'nl'));
  $('lv-kaarten').replaceChildren(...rij.map(kaart));
  // Filterknoppen met hoeveel.
  $('lv-filters').replaceChildren(...FILTERS.map(([id, tekst, past]) => {
    const n = zicht.filter(past).length;
    const b = maak('button', `lv-filter${st.filter === id ? ' aan' : ''}`, id === 'alle' ? `${tekst} ${zicht.length}` : `${tekst} ${n}`);
    b.type = 'button';
    b.dataset.filter = id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', st.filter === id ? 'true' : 'false');
    if (id !== 'alle' && !n && st.filter !== id) b.disabled = true;
    b.addEventListener('click', () => { st.filter = st.filter === id ? 'alle' : id; teken(); });
    return b;
  }));
  const tel = s => zicht.filter(p => p.hoofd && p.hoofd.l.status === s).length;
  $('lv-samen').textContent = `${tel('bezig')} bezig · ${tel('klaar')} klaar · ${tel('nieuw')} nog niet begonnen`;
  const leeg = $('lv-leeg');
  leeg.textContent = !namen().length ? 'Nog geen leerlingen. Vul eerst de klaslijst in (Klas › Namen).'
    : !rij.length ? 'Niemand in deze keuze.' : '';
  leeg.classList.toggle('hidden', !leeg.textContent);
  tekenTaakKeuze();
  tekenCb();
  if (st.open && $('lv-paneel').open) tekenPaneel();
}
function tekenTaakKeuze() {
  const sel = $('lv-taak');
  const nu = [...sel.options].map(o => o.value).join('|');
  const wil = ['', ...st.taken.map(t => t.id)].join('|');
  if (nu !== wil) {
    sel.replaceChildren(maak('option', '', 'Alle open taken'));
    sel.options[0].value = '';
    for (const t of st.taken) { const o = maak('option', '', `${SOORT_IC[t.soort] || '📄'} ${t.titel}`); o.value = t.id; sel.append(o); }
  }
  // Vanuit Vandaag of Taken: /live?taak=… toont meteen die taak.
  if (urlTaak && st.taken.some(t => t.id === urlTaak)) { st.taak = urlTaak; urlTaak = ''; }
  if (st.taak && !st.taken.some(t => t.id === st.taak)) st.taak = '';
  sel.value = st.taak;
}
$('lv-taak').addEventListener('change', e => { st.taak = e.target.value; teken(); });

// ---------- Chromebooks: de hele klas ----------
function tekenCb() {
  const c = st.cb;
  const heeft = !!(c && (c.toestellen || []).length);
  const inst = (c && c.instellingen) || {};
  $('lv-vast').setAttribute('aria-pressed', inst.vast ? 'true' : 'false');
  $('lv-vast').textContent = inst.vast ? '🔓 Losmaken' : '🔒 Vastzetten';
  const bord = !!(c && c.pauze && c.pauze.aan);
  $('lv-bord').setAttribute('aria-pressed', bord ? 'true' : 'false');
  $('lv-bord').textContent = bord ? '▶ Verder werken' : '👀 Kijk naar het bord';
  $('lv-beelden').setAttribute('aria-pressed', st.beelden ? 'true' : 'false');
  $('lv-beelden').classList.toggle('hidden', !heeft);
}
const cbZet = w => socket.emit('cb-zet', w, r => { if (!fout(r) && st.cb) { st.cb.instellingen = r; teken(); } });
$('lv-vast').addEventListener('click', () => cbZet({ vast: !((st.cb && st.cb.instellingen) || {}).vast }));
$('lv-bord').addEventListener('click', () => {
  const aan = !(st.cb && st.cb.pauze && st.cb.pauze.aan);
  socket.emit('cb-kijkbord', { aan, tekst: '' }, r => { if (!fout(r) && st.cb) { st.cb.pauze = r; tekenCb(); } });
});
$('lv-terug').addEventListener('click', () => socket.emit('cb-terug', {}, r => { if (!fout(r)) Ui.melding('Alle Chromebooks gaan naar LANcelot.'); }));
$('lv-beelden').addEventListener('click', () => {
  st.beelden = !st.beelden;
  try { localStorage.setItem('lv-beelden', st.beelden ? '1' : '0'); } catch {}
  meldKijken();
  teken();
});

// Schermpjes: zolang Live openstaat, sturen de Chromebooks om de paar seconden een klein beeld (src/chromebooks.js).
function meldKijken() {
  const aan = (st.beelden || !!st.groot) && !document.hidden && !!(st.cb && (st.cb.toestellen || []).length);
  socket.emit('cb-kijk', { aan, groot: st.groot, alleen: !st.beelden }, () => {});
}
setInterval(meldKijken, 4000);
document.addEventListener('visibilitychange', meldKijken);
socket.on('cb-beeld', ({ sid, beeld, fout: f } = {}) => {
  if (!sid) return;
  const oud = beelden.get(sid);
  const b = { url: beeld ? URL.createObjectURL(new Blob([beeld], { type: 'image/jpeg' })) : '', fout: f || '' };
  beelden.set(sid, b);
  for (const el of document.querySelectorAll(`.lv-k-beeld[data-sid="${CSS.escape(sid)}"]`)) zetBeeld(el.querySelector('img'), el.querySelector('.lv-k-beeld-leeg'), b);
  if (sid === st.groot) zetBeeld($('lv-p-img'), $('lv-p-img-leeg'), b);
  if (oud && oud.url) setTimeout(() => URL.revokeObjectURL(oud.url), 2000);
});

// ---------- Het paneel van één leerling ----------
let paneelTaak = ''; // welke taak in het paneel (als hij er meer heeft)
let invoer = null; // { label, type, ok(tekst) }
function openPaneel(naam, taak = '') {
  st.open = naam;
  paneelTaak = taak;
  invoer = null;
  st.groot = '';
  if (!$('lv-paneel').open) $('lv-paneel').showModal();
  tekenPaneel();
}
function sluitPaneel() {
  st.open = '';
  st.groot = '';
  invoer = null;
  if ($('lv-paneel').open) $('lv-paneel').close();
  meldKijken();
}
$('lv-p-dicht').addEventListener('click', sluitPaneel);
$('lv-paneel').addEventListener('close', () => { if (st.open) sluitPaneel(); });
$('lv-paneel').addEventListener('click', e => { if (e.target === $('lv-paneel')) sluitPaneel(); });

function vraagInvoer(label, ok, { type = 'text', waarde = '' } = {}) {
  invoer = { label, ok, type, waarde };
  tekenPaneel();
  setTimeout(() => { const v = $('lv-p-invoer-veld'); v.focus(); v.select(); }, 30);
}
$('lv-p-invoer').addEventListener('submit', e => {
  e.preventDefault();
  if (!invoer) return;
  const tekst = $('lv-p-invoer-veld').value.trim();
  if (!tekst) return;
  const ok = invoer.ok;
  invoer = null;
  ok(tekst);
  tekenPaneel();
});
$('lv-p-invoer-weg').addEventListener('click', () => { invoer = null; tekenPaneel(); });

function knop(tekst, uitleg, doe, cls = 'secondary') {
  const b = maak('button', `lv-p-knop ${cls}`);
  b.type = 'button';
  b.append(maak('span', 'lv-p-knop-tekst', tekst));
  if (uitleg) b.append(maak('span', 'lv-p-knop-uitleg', uitleg));
  b.addEventListener('click', doe);
  return b;
}
// Een knop die het werk van de leerling in een nieuw tabblad opent: alleen op dit scherm, nooit mee op het bord
// (bureau-pc en bord tonen hetzelfde, maar het werk van één leerling hoort niet voor de klas).
function tabKnop(tekst, uitleg, url, cls) {
  const b = knop(tekst, uitleg, () => nieuwTab(typeof url === 'function' ? url() : url), cls);
  b.setAttribute('data-niet-gelijk', '');
  return b;
}
function groep(titel, knoppen) {
  const l = knoppen.filter(Boolean);
  if (!l.length) return null;
  const g = maak('section', 'lv-p-groep');
  g.append(maak('h3', '', titel));
  const r = maak('div', 'lv-p-knoppen');
  r.append(...l);
  g.append(r);
  return g;
}
function tekenPaneel() {
  const naam = st.open;
  if (!naam) return;
  const p = leerling(naam, Date.now());
  $('lv-p-naam').textContent = p.hulp ? `${naam} ✋` : naam;
  // Welke taak: de gekozen, anders zijn belangrijkste.
  const sel = $('lv-p-taak');
  $('lv-p-taak-rij').classList.toggle('hidden', p.tk.length < 2);
  if (paneelTaak && !p.tk.some(x => x.t.id === paneelTaak)) paneelTaak = '';
  const x = p.tk.find(y => y.t.id === paneelTaak) || p.hoofd;
  // Vastzetten wat nu getoond wordt: een nieuwe volgorde (iemand werkt verder) mag het paneel niet naar een andere taak doen springen.
  if (x) paneelTaak = x.t.id;
  if (p.tk.length > 1) {
    const wil = p.tk.map(y => y.t.id).join('|');
    if ([...sel.options].map(o => o.value).join('|') !== wil) {
      sel.replaceChildren(...p.tk.map(y => { const o = maak('option', '', `${SOORT_IC[y.t.soort] || '📄'} ${y.t.titel}`); o.value = y.t.id; return o; }));
    }
    sel.value = x.t.id;
  }
  const info = [];
  if (x) info.push(`${SOORT_IC[x.t.soort] || '📄'} ${x.t.titel}`, stand(x.t, x.l, Date.now()).wat);
  else info.push('Geen open taak');
  if (p.hulp) info.push(`✋ vraagt hulp${p.hulp.waar ? `: ${p.hulp.waar}` : ''}`);
  const zin = openZin(p);
  if (zin) info.push(zin);
  $('lv-p-info').textContent = info.join(' · ');

  // Het grote scherm van zijn Chromebook.
  const groot = !!st.groot && p.cb && st.groot === p.cb.sid;
  $('lv-p-groot').classList.toggle('hidden', !groot);
  if (groot) {
    $('lv-p-groot').classList.toggle('cb-wazig', wazig(p.cb));
    zetBeeld($('lv-p-img'), $('lv-p-img-leeg'), beelden.get(p.cb.sid));
  }
  // Iets intypen (tip, site, minuten).
  $('lv-p-invoer').classList.toggle('hidden', !invoer);
  if (invoer) {
    $('lv-p-invoer-label').textContent = invoer.label;
    const v = $('lv-p-invoer-veld');
    if (v.dataset.voor !== invoer.label) { v.type = invoer.type; v.value = invoer.waarde; v.dataset.voor = invoer.label; }
  } else $('lv-p-invoer-veld').dataset.voor = '';

  const t = x && x.t, l = x && x.l;
  const toets = t && t.soort === 'proef';
  const bron = t ? (toets ? t.file : t.bron) : '';
  const print = t && t.soort !== 'quiz' && bron ? `/${toets ? 'proef' : 'oefenblad'}-print?file=${encodeURIComponent(bron)}${l && l.niveau ? `&niveau=${encodeURIComponent(l.niveau)}` : ''}` : '';
  const naarTaken = t ? `/taken?taak=${encodeURIComponent(t.id)}&naam=${encodeURIComponent(l.naam)}` : '';

  const helpen = groep('Helpen', [
    p.hulp && knop('✔ Geholpen', 'Weg uit de hulprij', () => socket.emit('hulp-geholpen', { naam }, r => { if (!fout(r)) { st.hulp = st.hulp.filter(h => key(h.naam) !== key(naam)); teken(); } }), 'gold'),
    t && l.status !== 'nieuw' && tabKnop('👁 Meevolgen', 'Zie wat hij invult', toets && t.afname && l.status === 'bezig'
      ? `/proef?verbeter=${encodeURIComponent(t.afname)}&live=${encodeURIComponent(l.naam)}` : naarTaken),
    knop('💡 Tip geven', 'Een korte zin op zijn scherm', () => vraagInvoer(`Tip voor ${naam}`, tekst => socket.emit('les-tip', { naam, tekst }, r => { if (!fout(r)) Ui.melding(`Tip gestuurd naar ${naam}.`); }))),
    t && t.tijd && t.soort !== 'quiz' && knop('⏱ Tijd aanpassen', `Nu ${l.tijd || t.tijd} min`, () => vraagInvoer(`Hoeveel minuten krijgt ${naam}?`, tekst => {
      socket.emit('tk-tijd', { id: t.id, naam: l.naam, minuten: Number(tekst) }, r => { if (!fout(r)) Ui.melding(`${naam} krijgt ${r.minuten || tekst} minuten.`); });
    }, { type: 'number', waarde: String(l.tijd || t.tijd) })),
    t && l.opSlot && knop('🔓 Toets weer openen', 'Hij verliet de toets', () => socket.emit('tk-ontgrendel', { id: t.id, naam: l.naam }, r => { if (!fout(r)) Ui.melding(`De toets van ${naam} staat weer open.`); }), 'gold'),
    t && !l.opSlot && l.status === 'klaar' && knop('🔓 Opnieuw openzetten', 'Verder werken aan dit werk', async () => {
      if (!await Ui.vraag(`${t.titel} weer openzetten voor ${naam}? Wat hij al invulde, blijft staan.`, { ja: '🔓 Openzetten', nee: 'Nee' })) return;
      socket.emit('tk-heropen', { id: t.id, naam: l.naam }, r => { if (!fout(r)) Ui.melding(`${t.titel} staat weer open voor ${naam}.`); });
    }),
  ]);
  const toetsGroep = t && groep(toets ? 'Toets' : 'Taak', [
    print && tabKnop(toets ? '📄 Toets bekijken' : '📄 Blad bekijken', 'Zoals de leerling hem krijgt', `${print}&bekijk=1`),
    l.status !== 'nieuw' && tabKnop('✔ Correctie bekijken', toets ? 'Verbeterd, met punten' : 'Zijn antwoorden', toets && t.afname
      ? `/proef?verbeter=${encodeURIComponent(t.afname)}&leerling=${encodeURIComponent(l.naam)}` : naarTaken),
    print && tabKnop('🔑 Sleutel', 'De juiste antwoorden', `${print}&sleutel=1&bekijk=1`),
    tabKnop('📊 Resultaten', 'Al zijn taken en toetsen', '/opvolgen?naam=' + encodeURIComponent(l.naam)),
    tabKnop('🩺 Zorg', 'Notities en afspraken', '/zorg?naam=' + encodeURIComponent(l.naam)),
  ]);
  const c = p.cb;
  // Nog nooit een Chromebook verbonden (html[data-cb=nee]): geen Chromebook-knoppen.
  const cbGroep = document.documentElement.dataset.cb !== 'nee' && groep('Chromebook', [
    c && !p.elders && knop(groot ? '🖥 Scherm klein' : '🖥 Scherm groot', 'Zijn scherm hier bekijken', () => { st.groot = groot ? '' : c.sid; meldKijken(); tekenPaneel(); }),
    groot && c.toets && ((st.cb && st.cb.instellingen) || {}).wazig !== false && knop(onthuld.has(c.sid) ? '🌫 Weer wazig' : '👁 Toch tonen', 'Tijdens de toets is het beeld wazig', () => { if (onthuld.has(c.sid)) onthuld.delete(c.sid); else onthuld.add(c.sid); teken(); }),
    c && !p.elders && knop('↩ Terug naar LANcelot', 'Deze Chromebook', () => socket.emit('cb-terug', { sid: c.sid }, r => { if (!fout(r)) Ui.melding(`De Chromebook van ${naam} gaat naar LANcelot.`); })),
    c && knop('🌐 Site geven', 'Opent op zijn Chromebook', () => vraagInvoer(`Welke site voor ${naam}? (bv. bingel.be)`, url => {
      socket.emit('cb-open', { url, sid: c.sid }, r => { if (!fout(r)) Ui.melding(`De site gaat open bij ${naam}.`); });
    })),
    knop(p.elders ? '🏠 Weer bij mij' : '🚪 Zit elders', p.elders ? 'Weer vastzetten en volgen' : 'Vandaag niet vastzetten', () => socket.emit('cb-zet', { elders: { naam, aan: !p.elders } }, r => { if (!fout(r) && st.cb) { st.cb.instellingen = r; laadCb(); } })),
  ]);
  const volgende = groep('Volgende', [
    tabKnop('➕ Taak klaarzetten', 'Iets nieuws voor deze leerling', `/taken?namen=${encodeURIComponent(naam)}`),
  ]);
  $('lv-p-groepen').replaceChildren(...[helpen, toetsGroep, cbGroep, volgende].filter(Boolean));
}
$('lv-p-taak').addEventListener('change', e => { paneelTaak = e.target.value; invoer = null; tekenPaneel(); });

// ---------- Laden en live houden ----------
function zetTaken(r) { if (r && !r.error && Array.isArray(r.taken)) { st.taken = r.taken; teken(); } }
function laadTaken() { socket.emit('les-taken', {}, zetTaken); }
function laadCb() { socket.emit('cb-lijst', {}, r => { if (r && !r.error) { st.cb = r; teken(); meldKijken(); } }); }
function laadHulp() { socket.emit('hulp-lijst', null, l => { st.hulp = Array.isArray(l) ? l : []; teken(); }); }
socket.on('les-taken', zetTaken);
socket.on('hulp', l => { st.hulp = Array.isArray(l) ? l : []; teken(); });
socket.on('cb-bord', laadCb);
socket.on('cb-instellingen', s => { if (st.cb) { st.cb.instellingen = s; teken(); } });
socket.on('cb-stand', s => { if (st.cb && s && s.bord) { st.cb.pauze = s.bord; tekenCb(); } });
socket.on('connect', () => { laadTaken(); laadCb(); laadHulp(); });
// Chromebooks melden niet elke tabwissel: om de paar seconden kijken. De minuten op een vraag lopen ook door.
setInterval(() => { if (!document.hidden) laadCb(); }, 5000);
setInterval(() => { if (!document.hidden) teken(); }, 30000);

// Vanuit de zoekbalk: /live?naam=Abdullah opent meteen zijn kaartje.
{
  const naam = new URLSearchParams(location.search).get('naam');
  if (naam) {
    let keer = 0;
    const probeer = () => {
      const echt = namen().find(n => key(n) === key(naam));
      if (echt) return openPaneel(echt);
      if (++keer < 20) setTimeout(probeer, 250);
    };
    probeer();
  }
}
