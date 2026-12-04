// De Zonnewijzer: lesroosters en een weekplanning, met per les het doel en de succescriteria.
// Alles staat in kleine JSON-bestanden in zonnewijzer/: roosters.json en één bestand per week (week-2026-W44.json).
// Zo gaat het mee met Mijn lesmap: thuis plannen, en 's morgens staat het op het digibord.
// Een les hangt aan een plek: dag (1 = maandag) en het hoeveelste lesuur van die dag (pauzes tellen niet mee).
// Wissel je het rooster van een week, dan blijven de lessen dus op "maandag, 2e lesuur" staan.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const gegevens = require('./gegevens');
const doelen = require('./doelen');

const DIR = gegevens.pad('zonnewijzer');
const ROOSTERS = 'roosters.json';
const WEEK = /^\d{4}-W\d{2}$/;
const DAGEN = [1, 2, 3, 4, 5];
const MAX_UREN = 20;
const MAX_ROOSTERS = 12;
const tekst = (v, max) => String(v == null ? '' : v).replace(/[\x00-\x1f]/g, ' ').trim().slice(0, max);
// Een notitie houdt haar regels (stappen, lijstjes): enkel regelafbrekingen blijven, andere stuurtekens worden spaties.
const notitieTekst = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const tijd = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : '');

function lees(naam, leeg) {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, naam), 'utf8')); } catch { return leeg; }
}
function schrijf(naam, data) {
  fs.mkdirSync(DIR, { recursive: true });
  const doel = path.join(DIR, naam);
  fs.writeFileSync(`${doel}.tmp`, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(`${doel}.tmp`, doel);
}

// Een rooster = per dag (1 = maandag) een lijst uren: { van, tot, soort: 'les' | 'pauze', vak }.
// Elke dag heeft zijn eigen tijden: maandag begint met onthaal om 9 uur, woensdagnamiddag is vrij...
// Oudere roosters (één lijst uren voor alle dagen + vakken per dag) worden bij het lezen omgezet.

// Een gewone schooldag: vier lesuren voor de middag, drie erna (woensdagnamiddag vrij).
function voorbeeldRooster() {
  const uren = [
    ['08:30', '09:20'], ['09:20', '10:10'], ['10:10', '10:25', 'pauze'], ['10:25', '11:15'], ['11:15', '12:05'],
    ['12:05', '13:15', 'pauze'], ['13:15', '14:05'], ['14:05', '14:55'], ['14:55', '15:10', 'pauze'], ['15:10', '16:00'],
  ].map(([van, tot, soort]) => ({ van, tot, soort: soort || 'les' }));
  const vakken = { 1: ['Rekenen', 'Taal', 'Frans', 'WO', 'Muzo', 'Muzo', 'LO'], 2: ['Rekenen', 'Taal', 'Spelling', 'WO', 'Godsdienst', 'WO', 'Lezen'],
    3: ['Rekenen', 'Taal', 'Frans', 'Spelling'], 4: ['Rekenen', 'Taal', 'WO', 'Godsdienst', 'Frans', 'LO', 'Muzo'], 5: ['Rekenen', 'Taal', 'Spelling', 'Lezen', 'WO', 'Godsdienst', 'Muzo'] };
  return schoonRooster({ id: 'standaard', naam: 'Mijn rooster', uren, vakken });
}

// Van het oude formaat naar uren per dag. Een dag zonder vakken na de middag (woensdag) stopt na het laatste vak.
function naarDagen(r) {
  const dagen = {};
  for (const d of DAGEN) {
    const vakken = (r.vakken || {})[d] || [];
    let n = 0;
    const lijst = (Array.isArray(r.uren) ? r.uren : []).map(u => (u.soort === 'pauze' ? { ...u, vak: '' } : { ...u, vak: vakken[n++] || '' }));
    let laatste = -1;
    lijst.forEach((u, i) => { if (u.soort === 'les' && u.vak) laatste = i; });
    dagen[d] = laatste < 0 ? [] : lijst.slice(0, laatste + 1);
  }
  return dagen;
}

const schoonDag = lijst => (Array.isArray(lijst) ? lijst : []).slice(0, MAX_UREN)
  .map(u => ({ van: tijd(u.van), tot: tijd(u.tot), soort: u.soort === 'pauze' ? 'pauze' : 'les', vak: tekst(u.vak, 30) }))
  .sort((a, b) => (a.van && b.van ? a.van.localeCompare(b.van) : 0));

function schoonRooster(r) {
  const bron = r && r.dagen && typeof r.dagen === 'object' ? r.dagen : naarDagen(r || {});
  const dagen = {};
  for (const d of DAGEN) dagen[d] = schoonDag(bron[d]);
  return { id: /^[\w-]{1,40}$/.test((r && r.id) || '') ? r.id : crypto.randomBytes(4).toString('hex'), naam: tekst(r && r.naam, 40) || 'Rooster', dagen };
}

// De lesuren van een dag met hun nummer (pauzes tellen niet mee): de plek van een les is "dag-nummer".
const lesUren = (r, d) => (r.dagen[d] || []).filter(u => u.soort === 'les');

function roosters() {
  const data = lees(ROOSTERS, null);
  if (!data || !Array.isArray(data.roosters) || !data.roosters.length) return { roosters: [voorbeeldRooster()], standaard: 'standaard', nieuw: true };
  const lijst = data.roosters.map(schoonRooster);
  return { roosters: lijst, standaard: lijst.some(r => r.id === data.standaard) ? data.standaard : lijst[0].id };
}

function bewaarRoosters(data) {
  const lijst = (Array.isArray(data && data.roosters) ? data.roosters : []).slice(0, MAX_ROOSTERS).map(schoonRooster);
  if (!lijst.length) throw new Error('Hou minstens één rooster over.');
  if (new Set(lijst.map(r => r.id)).size !== lijst.length) throw new Error('Twee roosters hebben dezelfde id.');
  const standaard = lijst.some(r => r.id === data.standaard) ? data.standaard : lijst[0].id;
  schrijf(ROOSTERS, { roosters: lijst, standaard });
  return roosters();
}

// Roosters uit een bestand toevoegen (bv. van een collega of uit het schoolrooster). Zelfde naam = vervangen.
function importeerRoosters(data) {
  const nieuw = (Array.isArray(data && data.roosters) ? data.roosters : Array.isArray(data) ? data : []).map(schoonRooster);
  if (!nieuw.length) throw new Error('In dit bestand staan geen lesroosters.');
  const nu = lees(ROOSTERS, null) ? roosters() : { roosters: [], standaard: '' };
  const lijst = nu.roosters.slice();
  for (const r of nieuw) {
    const i = lijst.findIndex(x => x.naam.toLowerCase() === r.naam.toLowerCase());
    if (i >= 0) lijst[i] = { ...r, id: lijst[i].id };
    else {
      if (lijst.some(x => x.id === r.id)) r.id = crypto.randomBytes(4).toString('hex');
      lijst.push(r);
    }
  }
  if (lijst.length > MAX_ROOSTERS) throw new Error(`Hooguit ${MAX_ROOSTERS} roosters.`);
  const standaard = lijst.some(r => r.id === nu.standaard) ? nu.standaard : lijst.find(r => r.naam.toLowerCase() === nieuw[0].naam.toLowerCase()).id;
  return { ...bewaarRoosters({ roosters: lijst, standaard }), toegevoegd: nieuw.length };
}

// ---------- Weken ----------

function weekNaam(week) {
  if (!WEEK.test(String(week))) throw new Error('Ongeldige week.');
  return `week-${week}.json`;
}

const SLOT = /^[1-5]-\d{1,2}$/;

const MAX_OEFEN = 6;
const SOORTEN = ['quiz', 'oefenblad', 'proef'];
function schoonOefen(o) {
  if (!o || !SOORTEN.includes(o.soort)) return null;
  const file = tekst(o.file, 300);
  const vorm = tekst(o.vorm, 40);
  if (!file || file.includes('..') || !/^(\/[a-z-]+|live|print|taak|afnemen)$/.test(vorm)) return null;
  return { soort: o.soort, file, titel: tekst(o.titel, 120), vorm };
}

// { url, naam }: enkel een gewoon webadres (https of http), nooit iets anders.
function schoonBordboek(b) {
  if (!b) return null;
  const o = typeof b === 'string' ? { url: b } : b;
  if (typeof o !== 'object') return null;
  let u;
  try { u = new URL(String(o.url || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.href.length > 2000) return null;
  return { url: u.href, naam: tekst(o.naam, 80) || 'Bordboek' };
}

// Gewone links bij een les of een onderdeel (wens 4 dec): een Karrewiet-aflevering, Quizlet, Google Classroom...
// Zelfde regels als het bordboek: enkel een gewoon webadres. Zonder naam: de naam van de site.
const MAX_LINKS = 8;
function schoonLinks(lijst) {
  const uit = [];
  for (const x of (Array.isArray(lijst) ? lijst : []).slice(0, MAX_LINKS * 2)) {
    const b = schoonBordboek(x);
    if (!b || uit.some(y => y.url === b.url)) continue;
    if (!tekst(x && x.naam, 80)) { try { b.naam = new URL(b.url).hostname.replace(/^www\./, ''); } catch {} }
    uit.push(b);
    if (uit.length >= MAX_LINKS) break;
  }
  return uit;
}

// Meerdere onderdelen op één plek (wens 4 dec): een kort ochtendblok met Karrewiet, quiz, toets en woordenschat.
// Elk onderdeel heeft een eigen titel, notitie, links en oefeningen. Optioneel: een les zonder onderdelen blijft zoals ze was.
const MAX_ONDERDELEN = 10;
function schoonOnderdeel(o) {
  if (!o || typeof o !== 'object') return null;
  const uit = {
    titel: tekst(o.titel, 120),
    notitie: notitieTekst(o.notitie, 2000),
    links: schoonLinks(o.links),
    oefen: (Array.isArray(o.oefen) ? o.oefen : []).slice(0, MAX_OEFEN).map(schoonOefen).filter(Boolean),
  };
  const minuten = Math.floor(Number(o.minuten));
  if (minuten > 0 && minuten <= 240) uit.minuten = minuten;
  if (!uit.titel && !uit.notitie && !uit.links.length && !uit.oefen.length) return null;
  return uit;
}

const paginaNr = v => { const n = Math.floor(Number(v)); return n >= 1 && n <= 100000 ? n : 0; };
// Lesverloop: [{ titel, minuten, tekst }], hooguit 15 stappen. Een stap als gewone tekst mag ook.
const MAX_STAPPEN = 15;
function schoonVerloop(lijst) {
  return (Array.isArray(lijst) ? lijst : []).slice(0, MAX_STAPPEN).map(x => {
    const o = typeof x === 'string' ? { titel: x } : x;
    if (!o || typeof o !== 'object') return null;
    const stap = { titel: tekst(o.titel || o.stap, 120) };
    const m = Math.floor(Number(o.minuten));
    if (m > 0 && m <= 240) stap.minuten = m;
    const t = String(o.tekst == null ? '' : o.tekst).replace(/\r/g, '').replace(/[\x00-\x09\x0b-\x1f]/g, ' ').trim().slice(0, 1500);
    if (t) stap.tekst = t;
    return stap.titel || stap.tekst ? stap : null;
  }).filter(Boolean);
}
// { boek: "Rekenen/Blok 4/handleiding.pdf", pagina, naam }: een pdf uit Mijn methodes (zie src/dagplan.js voor de knop).
function schoonHandleiding(h) {
  if (!h || typeof h !== 'object') return null;
  const boek = tekst(h.boek, 300);
  if (!boek || boek.includes('..') || !/\.pdf$/i.test(boek)) return null;
  return { boek, pagina: paginaNr(h.pagina) || 1, ...(tekst(h.naam, 80) ? { naam: tekst(h.naam, 80) } : {}) };
}

function schoonLes(l) {
  if (!l || typeof l !== 'object') return null;
  const les = {
    vak: tekst(l.vak, 30),
    titel: tekst(l.titel, 120),
    map: tekst(l.map, 240),
    nr: Math.max(0, Math.min(999, Math.floor(Number(l.nr)) || 0)),
    doelen: (Array.isArray(l.doelen) ? l.doelen : []).map(doelen.clean).filter(Boolean).slice(0, 6),
    doel: tekst(l.doel, 300),
    criteria: (Array.isArray(l.criteria) ? l.criteria : []).map(c => tekst(c, 160)).filter(Boolean).slice(0, 8),
    af: (Array.isArray(l.af) ? l.af : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 8),
    notitie: notitieTekst(l.notitie, 2000),
    // Zelf gekoppelde oefeningen: een quiz in een gekozen spel, een oefenblad live, een toets... (zie public/js/lessen.js).
    oefen: (Array.isArray(l.oefen) ? l.oefen : []).slice(0, MAX_OEFEN).map(schoonOefen).filter(Boolean),
  };
  // De juiste pagina in het online bordboek voor deze les (wens 26 nov, punt 4): zo moet een dagplan die niet raden.
  const bb = schoonBordboek(l.bordboek);
  if (bb) {
    // Ronde 2 (4 dec): ook het paginanummer, zodat de knop zegt waar je zit ("p. 39").
    const pg = paginaNr(l.bordboek && l.bordboek.pagina);
    if (pg) bb.pagina = pg;
    les.bordboek = bb;
  }
  // Het lesverloop (ronde 2, 4 dec): genummerde stappen met minuten, naast de notitie.
  const verloop = schoonVerloop(l.verloop);
  if (verloop.length) les.verloop = verloop;
  // De handleiding bij deze les (een pdf in Mijn methodes, op de juiste pagina).
  const hl = schoonHandleiding(l.handleiding);
  if (hl) les.handleiding = hl;
  // Nieuw (4 dec), enkel bewaard als er iets in staat: zo blijven oude lessen precies zoals ze waren.
  const links = schoonLinks(l.links);
  if (links.length) les.links = links;
  const delen = (Array.isArray(l.onderdelen) ? l.onderdelen : []).slice(0, MAX_ONDERDELEN).map(schoonOnderdeel).filter(Boolean);
  if (delen.length) les.onderdelen = delen;
  if (!les.titel && !les.doel && !les.criteria.length && !les.notitie && !les.nr && !les.oefen.length && !les.bordboek && !links.length && !delen.length && !verloop.length && !hl) return null;
  return les;
}

// Een los blok "tussendoor" (wens 4 dec): speeltijd, het bezoek van de Sint, een toets meteen na de quiz...
// Het hangt niet aan een lesuur van het rooster: plek "dag-tN" (bv. "3-t1"), met een eigen tijd (van, tot)
// of "na" een lesuur (bv. "3-2"). Zonder tijd en zonder "na" staat het achteraan de dag.
const TSLOT = /^[1-5]-t\d{1,2}$/;
const MAX_TUSSEN = 12;
function schoonTussen(l, slot) {
  const les = schoonLes(l);
  if (!les) return null;
  const van = tijd(l.van);
  const tot = tijd(l.tot);
  const na = SLOT.test(String(l.na || '')) && String(l.na).split('-')[0] === String(slot).split('-')[0] ? String(l.na) : '';
  return { ...les, ...(van ? { van } : {}), ...(van && tot && tot > van ? { tot } : {}), ...(na && !van ? { na } : {}) };
}
// De volgende vrije plek voor een blok tussendoor op die dag.
function nieuweTussenPlek(w, d) {
  const n = Object.keys(w.tussen || {}).filter(k => k.startsWith(`${d}-t`)).map(k => Number(k.split('-t')[1]));
  if (n.length >= MAX_TUSSEN) throw new Error(`Hooguit ${MAX_TUSSEN} blokken tussendoor op één dag.`);
  const plek = `${d}-t${n.length ? Math.max(...n) + 1 : 1}`;
  if (!TSLOT.test(plek)) throw new Error('Geen plaats meer voor een blok tussendoor op die dag.');
  return plek;
}

function week(id) {
  return weekUit(lees(weekNaam(id), {}), id);
}
function weekUit(data, id) {
  const lessen = {};
  for (const [slot, l] of Object.entries(data.lessen || {})) {
    const les = SLOT.test(slot) && schoonLes(l);
    if (les) lessen[slot] = les;
  }
  // Enkel voor deze week: een dag met andere uren (les versleept, langer gemaakt, uur weg) of een vrije dag.
  // Het vaste rooster blijft zoals het is.
  const dagen = {};
  const vrij = {};
  for (const d of DAGEN) {
    if (data.dagen && Array.isArray(data.dagen[d])) dagen[d] = schoonDag(data.dagen[d]);
    if (data.vrij && typeof data.vrij[d] === 'string') vrij[d] = tekst(data.vrij[d], 60) || 'Vrije dag';
  }
  // Blokken tussendoor (nieuw 4 dec): een week zonder heeft gewoon een leeg lijstje.
  const tussen = {};
  for (const [slot, l] of Object.entries(data.tussen || {})) {
    const t = TSLOT.test(slot) && schoonTussen(l, slot);
    if (t) tussen[slot] = t;
  }
  return { week: id, rooster: typeof data.rooster === 'string' ? data.rooster : '', lessen, dagen, vrij, tussen };
}

function bewaarWeek(w) {
  const naam = weekNaam(w.week);
  const dagen = w.dagen || {};
  const vrij = w.vrij || {};
  const tussen = w.tussen || {};
  if (!w.rooster && !Object.keys(w.lessen).length && !Object.keys(dagen).length && !Object.keys(vrij).length && !Object.keys(tussen).length) {
    try { fs.unlinkSync(path.join(DIR, naam)); } catch {}
    return;
  }
  schrijf(naam, { week: w.week, rooster: w.rooster, lessen: w.lessen, dagen, vrij, ...(Object.keys(tussen).length ? { tussen } : {}) });
}

// Eén of meer dagen van deze week anders: { dagen: { 3: { uren, lessen } } } met de lessen per lesuurnummer van die dag.
// null = de dag weer zoals het rooster (met de lessen die meegegeven worden).
function zetDagen({ week: id, dagen } = {}) {
  const w = week(id);
  for (const [k, v] of Object.entries(dagen || {})) {
    const d = Number(k);
    if (!DAGEN.includes(d)) throw new Error('Ongeldige dag.');
    for (const slot of Object.keys(w.lessen)) if (slot.startsWith(`${d}-`)) delete w.lessen[slot];
    if (v && Array.isArray(v.uren)) w.dagen[d] = schoonDag(v.uren); else delete w.dagen[d];
    for (const [u, l] of Object.entries((v && v.lessen) || {})) {
      const slot = `${d}-${Number(u)}`;
      const les = SLOT.test(slot) && schoonLes(l);
      if (les) w.lessen[slot] = les;
    }
  }
  bewaarWeek(w);
  return w;
}

// Een vrije dag (bv. Wapenstilstand). De lessen van die dag blijven bewaard en komen terug als de dag weer een lesdag wordt.
function zetVrij({ week: id, dag, reden } = {}) {
  const d = Number(dag);
  if (!DAGEN.includes(d)) throw new Error('Ongeldige dag.');
  const w = week(id);
  if (reden === null || reden === false) delete w.vrij[d];
  else w.vrij[d] = tekst(reden, 60) || 'Vrije dag';
  bewaarWeek(w);
  return w;
}

function zetLes({ week: id, slot, les }) {
  if (/^[1-5]-t\d{0,2}$/.test(String(slot))) return zetTussen({ week: id, slot, les });
  if (!SLOT.test(String(slot))) throw new Error('Ongeldig lesuur.');
  const w = week(id);
  const schoon = schoonLes(les);
  if (schoon) w.lessen[slot] = schoon; else delete w.lessen[slot];
  bewaarWeek(w);
  return w;
}

// Een blok tussendoor zetten, wijzigen of (les = null) weghalen. slot = "dag-tN"; "dag-t" = een nieuw blok.
function zetTussen({ week: id, slot, les }) {
  const w = week(id);
  let plek = String(slot);
  if (/^[1-5]-t$/.test(plek)) plek = nieuweTussenPlek(w, Number(plek[0]));
  if (!TSLOT.test(plek)) throw new Error('Ongeldig blok tussendoor.');
  const schoon = les ? schoonTussen(les, plek) : null;
  if (schoon) w.tussen[plek] = schoon; else delete w.tussen[plek];
  bewaarWeek(w);
  return Object.assign(w, { plek });
}

// Meerdere lessen tegelijk, enkel op lege plekken (Vul de week aan).
function vul({ week: id, lessen }) {
  const w = week(id);
  for (const [slot, l] of Object.entries(lessen || {})) {
    if (!SLOT.test(slot) || w.lessen[slot]) continue;
    const les = schoonLes(l);
    if (les) w.lessen[slot] = les;
  }
  bewaarWeek(w);
  return w;
}

function zetWeekRooster({ week: id, rooster }) {
  const w = week(id);
  w.rooster = tekst(rooster, 40);
  bewaarWeek(w);
  return w;
}

// Afvinken tijdens de les: welke succescriteria zijn gehaald.
function vink({ week: id, slot, i, aan }) {
  const w = week(id);
  const l = w.lessen[slot] || w.tussen[slot];
  if (!l) throw new Error('Die les bestaat niet meer.');
  const set = new Set(l.af);
  if (aan) set.add(Number(i)); else set.delete(Number(i));
  l.af = [...set].filter(n => n < l.criteria.length).sort();
  bewaarWeek(w);
  return w;
}

// ---------- Een hele dag (wens 4 dec) ----------

// De dag in volgorde: lesuren (met plek), pauzes en blokken tussendoor. Een vrije dag is leeg.
function dagVolgorde(w, d, alle = roosters()) {
  if (w.vrij[d]) return [];
  const uren = w.dagen[d] || roosterVan(w, alle).dagen[d] || [];
  let n = 0;
  const lijst = uren.map(u => (u.soort === 'pauze' ? { soort: 'pauze', van: u.van, tot: u.tot, vak: u.vak } : { soort: 'les', plek: `${d}-${n++}`, van: u.van, tot: u.tot, vak: u.vak }));
  const tussen = Object.entries(w.tussen || {}).filter(([k]) => k.startsWith(`${d}-t`)).sort((a, b) => Number(a[0].split('-t')[1]) - Number(b[0].split('-t')[1]));
  const achteraan = [];
  // Eerst de blokken met een eigen tijd, dan die "na" een lesuur komen.
  for (const [plek, t] of tussen.filter(([, t]) => t.van)) {
    const item = { soort: 'tussendoor', plek, van: t.van, tot: t.tot || '', vak: t.vak };
    const i = lijst.findIndex(x => x.van && x.van > t.van);
    if (i < 0) lijst.push(item); else lijst.splice(i, 0, item);
  }
  for (const [plek, t] of tussen.filter(([, t]) => !t.van)) {
    const item = { soort: 'tussendoor', plek, van: '', tot: '', vak: t.vak, ...(t.na ? { na: t.na } : {}) };
    let i = t.na ? lijst.findIndex(x => x.plek === t.na) : -1;
    if (i < 0) { achteraan.push(item); continue; }
    while (lijst[i + 1] && lijst[i + 1].na === t.na) i++;
    lijst.splice(i + 1, 0, item);
  }
  return [...lijst, ...achteraan];
}

// ---------- Controle (ronde 2, 4 dec): wat op het bord niet goed zichtbaar is ----------
const minuten = t => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + m; };
const PAUZE = /speeltijd|pauze|middag|lunch|boterham|eetmoment|refter|^eten\b/i;
const tijdVan = (w, d, t, volgorde) => {
  if (t.van) return [minuten(t.van), t.tot ? minuten(t.tot) : minuten(t.van) + 10];
  return null;
};
// De pauze uit het rooster die met dit blok samenvalt (zelfde tijd of overlap), als het blok een pauze lijkt.
function pauzeDubbel(w, d, t, alle = roosters()) {
  if (!t || !PAUZE.test(`${t.titel || ''} ${t.vak || ''}`)) return null;
  const uren = w.dagen[d] || roosterVan(w, alle).dagen[d] || [];
  const blok = t.van ? [minuten(t.van), t.tot ? minuten(t.tot) : minuten(t.van) + 10] : null;
  return uren.find(u => u.soort === 'pauze' && u.van && u.tot && (!blok || (blok[0] < minuten(u.tot) + 10 && minuten(u.van) - 10 < blok[1]))) || null;
}
function controle(w, d, alle = roosters()) {
  if (w.vrij[d]) return [];
  const uit = [];
  const volgorde = dagVolgorde(w, d, alle);
  const lesuren = volgorde.filter(x => x.soort !== 'tussendoor' && x.van && x.tot);
  const blokken = [];
  for (const x of volgorde.filter(y => y.soort === 'tussendoor')) {
    const t = w.tussen[x.plek];
    const naam = t.titel || t.vak || 'blok tussendoor';
    if (!t.van && !t.na) uit.push({ plek: x.plek, melding: `"${naam}" heeft geen tijd en geen "na": het staat achteraan de dag.` });
    if (t.na && !volgorde.some(y => y.plek === t.na)) uit.push({ plek: x.plek, melding: `"${naam}" staat na lesuur ${t.na}, maar dat lesuur is er niet (meer): het staat achteraan de dag.` });
    if (t.van && !t.tot) uit.push({ plek: x.plek, melding: `"${naam}" heeft geen einduur: op het bord telt het als 10 minuten.` });
    const p = pauzeDubbel(w, d, t, alle);
    if (p) uit.push({ plek: x.plek, dubbel: true, melding: `"${naam}" is dubbel met de pauze uit het rooster (${p.van}–${p.tot}${p.vak ? ` ${p.vak}` : ''}).` });
    const blok = tijdVan(w, d, t, volgorde);
    if (!blok) continue;
    for (const u of lesuren) {
      if (blok[0] < minuten(u.tot) && minuten(u.van) < blok[1] && !(p && u === p)) {
        const les = u.soort === 'les' ? w.lessen[u.plek] : null;
        if (u.soort === 'pauze' && p) continue;
        uit.push({ plek: x.plek, overlap: u.plek || 'pauze', melding: `"${naam}" (${t.van}${t.tot ? `–${t.tot}` : ''}) overlapt met ${u.soort === 'pauze' ? `de pauze ${u.van}–${u.tot}` : `lesuur ${u.plek} ${(les && les.titel) || u.vak || ''} (${u.van}–${u.tot})`.replace(/\s+\(/, ' (')}. Beide blijven zichtbaar.` });
      }
    }
    for (const b of blokken) if (blok[0] < b.blok[1] && b.blok[0] < blok[1]) uit.push({ plek: x.plek, overlap: b.plek, melding: `"${naam}" overlapt met het blok tussendoor ${b.plek}.` });
    blokken.push({ plek: x.plek, blok });
  }
  return uit;
}

// ---------- De lesuren van één dag aanpassen (ronde 2): inkorten, verschuiven, weglaten, toevoegen ----------
// Enkel deze week: het vaste rooster blijft. wijzigingen = [{ plek: "3-2" | pauze: "10:10", van, tot, vak, weg }],
// nieuw = [{ van, tot, vak, soort }]. De lessen schuiven mee met hun lesuur; een weggelaten lesuur geeft zijn les terug
// in "weggehaald" (de vorige versie van de week blijft bewaard). Blokken "na" een lesuur blijven bij dat lesuur.
function pasUrenAan({ week: id, dag, wijzigingen, nieuw } = {}) {
  const d = Number(dag);
  if (!DAGEN.includes(d)) throw new Error('Ongeldige dag.');
  const w = week(id);
  if (w.vrij[d]) throw new Error(`Die dag is vrij (${w.vrij[d]}). Maak er eerst weer een lesdag van in De Zonnewijzer.`);
  let n = 0;
  const items = (w.dagen[d] || roosterVan(w, roosters()).dagen[d] || []).map(u => ({ ...u, oud: u.soort === 'les' ? `${d}-${n++}` : '' }));
  for (const [i, x] of (Array.isArray(wijzigingen) ? wijzigingen : []).entries()) {
    const it = x && x.plek ? items.find(u => u.oud === String(x.plek)) : x && x.pauze ? items.find(u => u.soort === 'pauze' && u.van === String(x.pauze)) : null;
    if (!it) throw new Error(`Wijziging ${i + 1}: ${x && x.plek ? `lesuur "${x.plek}"` : x && x.pauze ? `een pauze om ${x.pauze}` : 'geef "plek" (lesuur) of "pauze" (beginuur)'} bestaat niet op die dag.`);
    if (x.weg === true) { it.weg = true; continue; }
    if (x.van !== undefined) { if (!tijd(x.van)) throw new Error(`Wijziging ${i + 1}: "van" is een uur zoals 09:20.`); it.van = tijd(x.van); }
    if (x.tot !== undefined) { if (!tijd(x.tot)) throw new Error(`Wijziging ${i + 1}: "tot" is een uur zoals 10:10.`); it.tot = tijd(x.tot); }
    if (x.vak !== undefined) it.vak = tekst(x.vak, 30);
  }
  for (const [i, x] of (Array.isArray(nieuw) ? nieuw : []).entries()) {
    if (!x || !tijd(x.van) || !tijd(x.tot)) throw new Error(`Nieuw lesuur ${i + 1}: geef "van" en "tot", bv. "13:15" en "14:05".`);
    items.push({ van: tijd(x.van), tot: tijd(x.tot), soort: x.soort === 'pauze' ? 'pauze' : 'les', vak: tekst(x.vak, 30), oud: '' });
  }
  const blijft = items.filter(u => !u.weg).sort((a, b) => a.van.localeCompare(b.van));
  for (const u of blijft) if (u.van && u.tot && u.tot <= u.van) throw new Error(`${u.vak || u.soort} (${u.van}–${u.tot}): het einde moet na het begin komen.`);
  for (let i = 1; i < blijft.length; i++) if (blijft[i].van < blijft[i - 1].tot) throw new Error(`${blijft[i - 1].vak || blijft[i - 1].soort} (${blijft[i - 1].van}–${blijft[i - 1].tot}) en ${blijft[i].vak || blijft[i].soort} (${blijft[i].van}–${blijft[i].tot}) overlappen. Maak er een korter of schuif het op.`);
  if (blijft.length > MAX_UREN) throw new Error(`Hooguit ${MAX_UREN} uren op een dag.`);
  // De lessen en de blokken "na" een lesuur volgen hun lesuur naar zijn nieuwe nummer.
  const naar = new Map();
  let m = 0;
  for (const u of blijft) if (u.soort === 'les') { if (u.oud) naar.set(u.oud, `${d}-${m}`); m++; }
  const weggehaald = [];
  const lessen = {};
  for (const [k, l] of Object.entries(w.lessen)) {
    if (!k.startsWith(`${d}-`)) { lessen[k] = l; continue; }
    if (naar.has(k)) lessen[naar.get(k)] = l; else weggehaald.push({ plek: k, les: l });
  }
  for (const [k, t] of Object.entries(w.tussen)) {
    if (!k.startsWith(`${d}-t`) || !t.na) continue;
    if (naar.has(t.na)) t.na = naar.get(t.na);
    else {
      // Het lesuur ervoor is weg: dan na het lesuur dat er vlak voor kwam, of vooraan.
      const oudNr = Number(t.na.split('-')[1]);
      const ervoor = [...naar.keys()].filter(x => Number(x.split('-')[1]) < oudNr).pop();
      if (ervoor) t.na = naar.get(ervoor); else delete t.na;
    }
  }
  w.lessen = lessen;
  w.dagen[d] = blijft.map(({ van, tot, soort, vak }) => ({ van, tot, soort, vak }));
  bewaarWeek(w);
  return { weekData: week(id), weggehaald };
}

// Zonder lege velden: bij een plek waar al iets staat, veranderen alleen de velden die meegegeven worden.
const ingevuld = l => Object.fromEntries(Object.entries(l || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// Een lijst lessen voor één dag in één keer. Elk item heeft een plek: een lesuur ("3-0") of een blok tussendoor
// ("3-t1", of zonder plek / "tussendoor" voor een nieuw blok). vervang = eerst alles van die dag weghalen
// (de vorige versie blijft bewaard, zie dagTerug). Eerst alles nakijken, dan pas bewaren: alles of niets.
function zetDag({ week: id, dag, lessen, vervang } = {}) {
  const d = Number(dag);
  if (!DAGEN.includes(d)) throw new Error('Ongeldige dag.');
  if (!Array.isArray(lessen) || !lessen.length) throw new Error('Geef minstens één les.');
  if (lessen.length > 30) throw new Error('Hooguit 30 lessen op één dag.');
  const w = week(id);
  if (w.vrij[d]) throw new Error(`Die dag is vrij (${w.vrij[d]}). Maak er eerst weer een lesdag van in De Zonnewijzer.`);
  const lesuren = dagVolgorde(w, d).filter(x => x.soort === 'les').map(x => x.plek);
  if (vervang) {
    for (const k of Object.keys(w.lessen)) if (k.startsWith(`${d}-`)) delete w.lessen[k];
    for (const k of Object.keys(w.tussen)) if (k.startsWith(`${d}-t`)) delete w.tussen[k];
  }
  const gezet = [];
  lessen.forEach((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Les ${i + 1}: geef een object.`);
    const { plek: p, tussendoor, dubbel_mag: _d, ...l } = item;
    let plek = p == null || p === '' || p === 'tussendoor' || tussendoor === true ? '' : String(p);
    if (plek && !plek.startsWith(`${d}-`)) throw new Error(`Les ${i + 1}: plek "${plek}" ligt niet op deze dag (die begint met "${d}-").`);
    if (plek && SLOT.test(plek)) {
      if (!lesuren.includes(plek)) throw new Error(`Les ${i + 1}: lesuur "${plek}" bestaat niet op die dag. Lesuren: ${lesuren.join(', ') || 'geen'}. Iets zonder lesuur: geef geen plek (een blok tussendoor).`);
      const oud = w.lessen[plek];
      const les = schoonLes(oud ? { ...oud, ...ingevuld(l) } : l);
      if (!les) throw new Error(`Les ${i + 1}: die les is leeg. Geef minstens een titel, doel, notitie, link of onderdeel.`);
      w.lessen[plek] = les;
    } else {
      if (plek && !TSLOT.test(plek)) throw new Error(`Les ${i + 1}: plek "${plek}" is geen lesuur ("${d}-0") en geen blok tussendoor ("${d}-t1").`);
      if (!plek) plek = nieuweTussenPlek(w, d);
      const oud = w.tussen[plek];
      const t = schoonTussen(oud ? { ...oud, ...ingevuld(l) } : l, plek);
      if (!t) throw new Error(`Les ${i + 1}: dat blok tussendoor is leeg. Geef minstens een titel.`);
      // Ronde 2: een speeltijd of middagpauze die het rooster al heeft, niet nog eens als blok.
      const p = !item.dubbel_mag && pauzeDubbel(w, d, t);
      if (p) throw new Error(`Les ${i + 1}: "${t.titel || t.vak}" staat al in het rooster als pauze (${p.van}–${p.tot}${p.vak ? ` ${p.vak}` : ''}). Zet het niet dubbel; is het echt iets anders, geef dan "dubbel_mag": true.`);
      w.tussen[plek] = t;
    }
    gezet.push(plek);
  });
  bewaarWeek(w);
  return { weekData: w, gezet };
}

// Vorige versies van een week: vóór elke wijziging van buitenaf (de connector) een kopie in zonnewijzer/_versies/<week>/.
// Die map gaat niet mee met Mijn lesmap (begint met _): elke pc houdt zijn eigen vorige versies. Niets wordt gewist.
const VERSIES = '_versies';
function bewaarVersie(id) {
  const bron = path.join(DIR, weekNaam(id));
  if (!fs.existsSync(bron)) return null;
  const dir = path.join(DIR, VERSIES, id);
  fs.mkdirSync(dir, { recursive: true });
  const nu = new Date();
  const basis = `${gegevens.stempel(nu)}${String(nu.getSeconds()).padStart(2, '0')}`;
  let naam = '';
  for (let i = 1; !naam || fs.existsSync(path.join(dir, naam)); i++) naam = `${basis}-${String(i).padStart(2, '0')}.json`;
  fs.copyFileSync(bron, path.join(dir, naam));
  return naam.replace(/\.json$/, '');
}
function versies(id) {
  weekNaam(id);
  const dir = path.join(DIR, VERSIES, id);
  let lijst = [];
  try { lijst = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch {}
  return lijst.sort().reverse().map(f => {
    let data = {};
    try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch {}
    return { versie: f.replace(/\.json$/, ''), weekData: weekUit(data, id) };
  });
}
// Eén dag terugzetten zoals hij in een vorige versie stond (lessen, blokken tussendoor, eigen uren, vrije dag).
// Wat er nu staat, wordt eerst zelf een versie: terugzetten kan dus ook weer ongedaan gemaakt worden.
function dagTerug({ week: id, dag, versie } = {}) {
  const d = Number(dag);
  if (!DAGEN.includes(d)) throw new Error('Ongeldige dag.');
  const v = versies(id).find(x => x.versie === String(versie || ''));
  if (!v) throw new Error('Die versie bestaat niet (meer). Kijk welke er zijn.');
  const oud = v.weekData;
  const bewaard = bewaarVersie(id);
  const w = week(id);
  for (const k of Object.keys(w.lessen)) if (k.startsWith(`${d}-`)) delete w.lessen[k];
  for (const k of Object.keys(w.tussen)) if (k.startsWith(`${d}-t`)) delete w.tussen[k];
  for (const [k, l] of Object.entries(oud.lessen)) if (k.startsWith(`${d}-`)) w.lessen[k] = l;
  for (const [k, l] of Object.entries(oud.tussen)) if (k.startsWith(`${d}-t`)) w.tussen[k] = l;
  if (oud.dagen[d]) w.dagen[d] = oud.dagen[d]; else delete w.dagen[d];
  if (oud.vrij[d]) w.vrij[d] = oud.vrij[d]; else delete w.vrij[d];
  bewaarWeek(w);
  return { weekData: w, versie_van_daarnet: bewaard };
}

// ---------- Doorschuiven ----------

// De maandag van een ISO-week, en terug.
function maandag(id) {
  const [j, n] = id.split('-W').map(Number);
  const vier = new Date(Date.UTC(j, 0, 4));
  const d = new Date(vier);
  d.setUTCDate(vier.getUTCDate() - ((vier.getUTCDay() + 6) % 7) + (n - 1) * 7);
  return d;
}
function weekVan(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const j = t.getUTCFullYear();
  const n = 1 + Math.round((t - new Date(Date.UTC(j, 0, 4))) / 864e5 / 7 - (3 - ((new Date(Date.UTC(j, 0, 4)).getUTCDay() + 6) % 7)) / 7);
  return `${j}-W${String(n).padStart(2, '0')}`;
}
const volgendeWeek = id => {
  const d = maandag(id);
  d.setUTCDate(d.getUTCDate() + 7);
  return weekVan(d);
};

// De laatst geplande les van dit vak vóór dit lesuur (tot 12 weken terug), om de volgende les voor te stellen.
const slotNr = k => k.split('-').map(Number);
const vroeger = (a, b) => { const [da, ua] = slotNr(a); const [db, ub] = slotNr(b); return da - db || ua - ub; };
const vorigeWeek = id => {
  const d = maandag(id);
  d.setUTCDate(d.getUTCDate() - 7);
  return weekVan(d);
};
function laatsteVan({ vak, week: id, slot } = {}) {
  const v = tekst(vak, 30).toLowerCase();
  if (!v || !WEEK.test(String(id))) return { les: null };
  let w = String(id);
  for (let i = 0; i < 12; i++, w = vorigeWeek(w)) {
    const lessen = week(w).lessen || {};
    const kandidaten = Object.keys(lessen)
      .filter(k => (i > 0 || !SLOT.test(String(slot)) || vroeger(k, slot) < 0) && lessen[k].map && lessen[k].nr && String(lessen[k].vak || '').toLowerCase() === v)
      .sort(vroeger);
    if (kandidaten.length) {
      const l = lessen[kandidaten[kandidaten.length - 1]];
      return { les: { map: l.map, nr: l.nr } };
    }
  }
  return { les: null };
}

// Wanneer een les begint, als "JJJJ-MM-DDTHH:MM" (tijd van deze pc), om een taak op dat moment te laten verschijnen.
// Een vrije dag of een lesuur dat er niet is: ''.
function lesStart({ week: id, slot } = {}) {
  if (!WEEK.test(String(id)) || !SLOT.test(String(slot))) return '';
  const [d, n] = slotNr(slot);
  const w = week(id);
  if (w.vrij[d]) return '';
  const uren = w.dagen[d] || roosterVan(w, roosters()).dagen[d] || [];
  const u = uren.filter(x => x.soort === 'les')[n];
  if (!u || !u.van) return '';
  const dag = maandag(id);
  dag.setUTCDate(dag.getUTCDate() + d - 1);
  return `${dag.toISOString().slice(0, 10)}T${u.van}`;
}

function roosterVan(w, alle) {
  return alle.roosters.find(r => r.id === w.rooster) || alle.roosters.find(r => r.id === alle.standaard) || alle.roosters[0];
}

// Een les die niet gehaald werd, schuift naar het volgende uur van hetzelfde vak. De lessen erna schuiven mee,
// tot er een leeg uur van dat vak is. Hooguit acht weken vooruit.
function schuif({ week: id, slot }) {
  const alle = roosters();
  const start = week(id);
  const les = start.lessen[slot];
  if (!les) throw new Error('Daar staat geen les.');
  const vak = les.vak.toLowerCase();
  if (!vak) throw new Error('Geef de les eerst een vak: dan weet ik naar welk uur ze moet.');
  const weken = new Map([[id, start]]);
  const plekken = [];
  let w = id;
  for (let i = 0; i < 8 && plekken.length < 400; i++, w = volgendeWeek(w)) {
    const data = weken.get(w) || week(w);
    weken.set(w, data);
    const r = roosterVan(data, alle);
    for (const d of DAGEN) if (!data.vrij[d]) lesUren(data.dagen[d] ? { dagen: data.dagen } : r, d).forEach((x, u) => {
      if (x.vak.toLowerCase() === vak) plekken.push({ w, slot: `${d}-${u}`, d, u });
    });
  }
  plekken.sort((a, b) => a.w.localeCompare(b.w) || a.d - b.d || a.u - b.u);
  const [sd, su] = slot.split('-').map(Number);
  const vanaf = plekken.filter(p => p.w > id || (p.w === id && (p.d > sd || (p.d === sd && p.u >= su))));
  // Staat de les zelf niet op een uur van haar vak (rooster veranderd), dan begint de rij bij haar plek.
  if (!vanaf.length || vanaf[0].w !== id || vanaf[0].slot !== slot) vanaf.unshift({ w: id, slot });
  let mee = null;
  let geschoven = 0;
  for (const p of vanaf) {
    const data = weken.get(p.w);
    const hier = data.lessen[p.slot] || null;
    if (mee) data.lessen[p.slot] = { ...mee, af: [] }; else delete data.lessen[p.slot];
    mee = hier;
    if (hier) geschoven++;
    if (!hier && geschoven) break;
  }
  if (mee) throw new Error(`Er is geen vrij uur ${les.vak} meer in de komende acht weken.`);
  for (const data of weken.values()) bewaarWeek(data);
  return week(id);
}

// ---------- Doel en succescriteria ----------

// Van "De leerling kent ..." naar "Ik ken ...": een voorstel dat de leerkracht nog kan aanpassen.
const IK = { kan: 'kan', kunnen: 'kan', kent: 'ken', kennen: 'ken', weet: 'weet', weten: 'weet', is: 'ben', zijn: 'ben', heeft: 'heb', hebben: 'heb', verkent: 'verken', verkennen: 'verken', neemt: 'neem', nemen: 'neem', leest: 'lees', lezen: 'lees', schrijft: 'schrijf', schrijven: 'schrijf', maakt: 'maak', maken: 'maak', geeft: 'geef', geven: 'geef', gaat: 'ga', gaan: 'ga', doet: 'doe', doen: 'doe', ziet: 'zie', zien: 'zie' };
function ikZin(zin) {
  let s = String(zin || '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  // Soms staat het onderwerp er twee keer: "De leerlingen kunnen, ... de leerling kan ...".
  s = s.replace(/^de leerling(?:en)?\s+\S+?[,:]?\s+(?=de leerling(?:en)?\s)/i, '');
  const m = /^de leerling(?:en)?\s+([^\s,]+),?\s*/i.exec(s);
  if (m) {
    const ww = m[1].toLowerCase();
    let ik = IK[ww];
    if (!ik) ik = /en$/.test(ww) ? ww.slice(0, -2).replace(/(.)\1$/, '$1').replace(/v$/, 'f').replace(/z$/, 's') : ww.replace(/([^t])t$/, '$1');
    const stam = w => (IK[w] || w.slice(0, -2).replace(/(.)\1$/, '$1').replace(/v$/, 'f').replace(/z$/, 's'));
    s = `Ik ${ik} ${s.slice(m[0].length).replace(/^en (\w+en)\b/, (_, w) => `en ${stam(w)}`)}`;
  } else s = `Ik kan ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
  s = s.replace(/\bzijn\/haar\b/gi, 'mijn').replace(/\s+/g, ' ').trim();
  // Lange opsommingen worden ingekort: de details staan in het doel zelf.
  if (s.length > 150) s = `${s.slice(0, 147).replace(/[\s,;:]+\S*$/, '')}…`;
  return s.replace(/[.;:]$/, '');
}

function doelInfo(codes) {
  const lijst = (Array.isArray(codes) ? codes : []).map(doelen.clean).filter(Boolean).slice(0, 6);
  const info = lijst.map(code => {
    const d = doelen.find(code);
    return { code, tekst: d ? d.tekst : '', vak: d ? d.vak : '' };
  });
  const kort = t => ikZin(String(t).replace(/\s*\([^)]{15,}\)/g, ''));
  const eerste = info.find(d => d.tekst);
  // Het doel op het bord in de taal van de klas: "Vandaag leer ik ...".
  const doel = eerste ? `${kort(eerste.tekst).replace(/^Ik (kan|ken|weet) /, (_, ww) => (ww === 'kan' ? 'Vandaag leer ik ' : `Vandaag leer ik ${ww === 'ken' ? '' : 'weten '}`))}.`.replace(/^Ik /, 'Vandaag leer ik ') : '';
  return { doelen: info, doel, criteria: info.filter(d => d.tekst).map(d => kort(d.tekst)) };
}

// ---------- Mijn lessen: eigen lessen bewaren en later opnieuw kiezen (bv. elke maandag Onthaal) ----------
// Eén klein bestand in zonnewijzer/, dus het gaat mee met Mijn lesmap.
const MIJN = 'mijn-lessen.json';
const MAX_MIJN = 300;

function mijnLessen() {
  const d = lees(MIJN, {});
  return (Array.isArray(d.lessen) ? d.lessen : []).filter(l => l && typeof l.id === 'string');
}

function bewaarMijnLes(l) {
  const les = schoonLes(l);
  if (!les || !les.titel) throw new Error('Geef de les eerst een titel.');
  const { vak, titel, doel, criteria, doelen: codes, notitie, oefen } = les;
  const lijst = mijnLessen();
  // Dezelfde titel bij hetzelfde vak: die les bijwerken in plaats van een tweede te maken.
  const zelfde = x => x.titel.toLowerCase() === titel.toLowerCase() && x.vak.toLowerCase() === vak.toLowerCase();
  const oud = lijst.find(zelfde);
  const nieuw = { id: oud ? oud.id : crypto.randomBytes(6).toString('hex'), vak, titel, doel, criteria, doelen: codes, notitie, oefen, ...(les.bordboek ? { bordboek: les.bordboek } : {}), ...(les.links ? { links: les.links } : {}), ...(les.onderdelen ? { onderdelen: les.onderdelen } : {}), bewaard: Date.now() };
  const rest = lijst.filter(x => !zelfde(x));
  if (rest.length >= MAX_MIJN) throw new Error(`Hooguit ${MAX_MIJN} lessen in Mijn lessen. Haal er eerst een paar weg.`);
  schrijf(MIJN, { lessen: [nieuw, ...rest] });
  return { mijnLessen: mijnLessen(), id: nieuw.id };
}

function verwijderMijnLes(id) {
  schrijf(MIJN, { lessen: mijnLessen().filter(x => x.id !== id) });
  return { mijnLessen: mijnLessen() };
}

// ---------- Help me invullen: een doel en succescriteria voor een eigen les ----------
// Met een AI-sleutel vraagt de server het aan de AI; zonder sleutel (of als de AI faalt) komt dit ingebouwde voorstel.
const VASTE = [
  [/onthaal|ochtend|welkom|maandagverhaal|weekend/i, 'Ik kan vertellen hoe ik me voel en wat ik beleefde.'],
  [/journaal|nieuws|actua/i, 'Ik kan in eigen woorden vertellen wat er in het nieuws was.'],
  [/quiz/i, 'Ik kan de vragen beantwoorden en weet wat ik nog moet oefenen.'],
  [/kring|gesprek|klasraad/i, 'Ik kan luisteren naar anderen en wacht op mijn beurt.'],
  [/lees|bib|boek/i, 'Ik kan rustig lezen en vertellen waarover mijn boek gaat.'],
  [/contract|weektaak|hoek|zelfstandig/i, 'Ik kan zelfstandig werken en vraag hulp als ik vastzit.'],
  [/dictee|spelling/i, 'Ik kan de woorden juist schrijven met de regel die we leerden.'],
  [/toets|evaluatie|proef/i, 'Ik kan rustig en zelfstandig mijn toets maken en nakijken.'],
  [/turn|zwem|sport|bewe|lo\b/i, 'Ik kan veilig bewegen en hou me aan de afspraken.'],
  [/teken|knutsel|muzi|muziek|zang|drama|beeld/i, 'Ik kan mijn eigen idee uitwerken en vertellen wat ik maakte.'],
  [/godsdienst|levensbeschouw|filosof/i, 'Ik kan mijn mening vertellen en luister naar die van anderen.'],
  [/opruim|afsluit|einde|planning|agenda/i, 'Ik kan vertellen wat ik vandaag leerde en wat ik nog moet doen.'],
];

function ingebouwdVoorstel({ vak, titel } = {}) {
  const delen = tekst(titel, 120).split(/\s*(?:[/,;+&|]|\s-\s)\s*/).filter(Boolean);
  if (!delen.length && vak) delen.push(tekst(vak, 30));
  if (!delen.length) throw new Error('Geef de les eerst een titel, dan help ik met het doel en de succescriteria.');
  const criteria = [];
  for (const deel of delen.slice(0, 5)) {
    const vast = VASTE.find(([re]) => re.test(deel));
    const zin = vast ? vast[1] : `Ik kan vertellen wat ik leerde bij ${deel.charAt(0).toLowerCase()}${deel.slice(1)}.`;
    if (!criteria.includes(zin)) criteria.push(zin);
  }
  const lijst = delen.length > 1 ? `${delen.slice(0, -1).join(', ')} en ${delen[delen.length - 1]}` : delen[0];
  return { doel: `Vandaag: ${lijst.charAt(0).toLowerCase()}${lijst.slice(1)}.`, criteria };
}

function voorstelPrompt({ vak, titel, notitie, leerjaar } = {}) {
  return [
    `Je helpt een leerkracht in Vlaanderen (${leerjaar || '6e leerjaar'}) een les voor te bereiden.`,
    `Vak of activiteit: ${tekst(vak, 30) || 'onbekend'}. Titel van de les: ${tekst(titel, 120)}.`,
    notitie ? `Notitie van de leerkracht: ${tekst(notitie, 600)}` : '',
    'Schrijf het lesdoel zoals de klas het op het bord ziet, kort en in kindertaal, beginnend met "Vandaag leer ik" of "Vandaag".',
    'Schrijf 2 tot 4 succescriteria, elk één korte zin die begint met "Ik kan", concreet en zichtbaar voor de leerkracht.',
    'Standaardnederlands zoals in Vlaanderen. Geen bronverwijzingen zoals [cite: 1]. Geef enkel JSON: {"doel": "...", "criteria": ["Ik kan ...", "..."]}',
  ].filter(Boolean).join('\n');
}

// Het antwoord van een AI of chatbot. Chatbots noemen de velden soms anders ("lesdoel", "succescriteria")
// of geven de criteria als één tekst met een streepje per regel.
function leesVoorstel(data) {
  const d = data && typeof data === 'object' ? data : {};
  const doel = tekst(d.doel || d.lesdoel || d.Doel || d.goal, 300);
  let lijst = d.criteria || d.succescriteria || d.Criteria || d.Succescriteria || [];
  if (typeof lijst === 'string') lijst = lijst.split(/\n+/);
  const criteria = (Array.isArray(lijst) ? lijst : [])
    .map(c => tekst(typeof c === 'string' ? c.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '') : c, 160)).filter(Boolean).slice(0, 6);
  if (!doel && !criteria.length) throw new Error('De AI gaf geen bruikbaar voorstel.');
  return { doel, criteria };
}

module.exports = { DIR, controle, pauzeDubbel, pasUrenAan, zetTussen, zetDag, dagVolgorde, bewaarVersie, versies, dagTerug, roosterVan, maandag, mijnLessen, bewaarMijnLes, verwijderMijnLes, ingebouwdVoorstel, voorstelPrompt, leesVoorstel, vul, roosters, bewaarRoosters, importeerRoosters, schoonRooster, week, laatsteVan, zetLes, zetWeekRooster, vink, schuif, zetDagen, zetVrij, doelInfo, ikZin, weekVan, lesStart };
