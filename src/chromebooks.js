// Chromebooks met de LANcelot-extensie (src/chromebook-extensie/). Jorn 27 nov: "ik wil controle over welke sites
// ze bezoeken". De extensie meldt per Chromebook welke tabbladen openstaan (alleen de site en de titel, nooit het
// volledige adres) en wie er aangemeld is (het schoolaccount). LANcelot koppelt dat account aan een naam van de klas:
// vanzelf (dezelfde Chromebook zit met die naam in LANcelot) of met de hand.
// De leerkracht kan (Namen › Chromebooks):
//  - tonen: op elk leerkrachtenscherm komt de naam van wie op een andere site dan LANcelot zit, met die sites;
//  - iedereen of één leerling terug naar LANcelot sturen, een link openen, een tabblad sluiten;
//  - LANcelot vastzetten: alleen LANcelot (en links die de leerkracht stuurde) gaan open;
//  - "Kijk naar het bord" is de pauzeknop: elke Chromebook toont dan het logo en het bericht;
//  - de surfgeschiedenis per dag bekijken: wie wanneer op welke site zat (standaard 30 dagen bewaard).
// Alles staat alleen op deze pc (chromebooks/), nooit in de lesmap en niet in de back-up-zip.
// Van overal bedienen (Jorn 27 nov): de Chrome van de leerkracht koppelt zich één keer met een code van het bord en
// krijgt een eigen sleutel. Daarmee bedient de extensie de Chromebooks ook van thuis, via de tunnel van de connector.
// De Chromebooks zelf melden nog altijd alleen op school (over het schoolnetwerk).
// Schermen (Jorn 1 dec): zolang een leerkracht Namen › Chromebooks › Schermen openheeft, stuurt elke Chromebook om de
// paar seconden een klein beeld van het tabblad waar de leerling naar kijkt (dubbelklik: groot, elke seconde). Niets
// wordt bewaard. Wie in een toets zit, staat standaard wazig. "Mijn scherm sturen" toont het scherm van de leerkracht
// op alle Chromebooks (een venster over het hele scherm, net als "Kijk naar het bord").
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const gegevens = require('./gegevens');
const settings = require('./settings');
const klas = require('./klas');

const DIR = () => gegevens.pad('chromebooks');
const KOPPEL = () => path.join(DIR(), 'koppel.json');
const GESCH = () => path.join(DIR(), 'geschiedenis');
const STIJLEN = ['a', 'b', 'c', 'd', 'e', 'f']; // wat de leerling ziet: zoals altijd, ander logo, zwart, hackerconsole, burcht, eigen zin
const STANDAARD = { slotScherm: 'a', bordScherm: 'a', slotZin: '', tonen: false, vast: false, wazig: true, geschiedenis: true, dagen: 30, leerkrachten: [], sites: [], vrij: [], elders: { dag: '', lijst: [] } };
const DAGEN = [7, 30, 90, 365];
// Twee meldingen van dezelfde site met meer dan 3 minuten ertussen: twee bezoeken (de Chromebook stond uit of dicht).
const NIEUW_BEZOEK = 3 * 60000;

const kort = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const sleutel = e => kort(e, 120).toLowerCase();
const dag = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const geldigeDag = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

function leesJson(f, standaard) {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return standaard; }
}
function schrijfJson(f, data) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, f);
}

// ---------- Instellingen ----------
function instellingen() {
  const s = { ...STANDAARD, ...(settings.read().chromebooks || {}) };
  if (!DAGEN.includes(Number(s.dagen))) s.dagen = STANDAARD.dagen;
  const leerkrachten = (Array.isArray(s.leerkrachten) ? s.leerkrachten : []).map(sleutel).filter(e => /^[^@\s]+@[^@\s]+$/.test(e));
  const sites = (Array.isArray(s.sites) ? s.sites : []).filter(h => typeof h === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h));
  // Wie vandaag elders zit (bij een andere leerkracht): elke dag staat iedereen weer bij jou.
  const e = s.elders && typeof s.elders === 'object' ? s.elders : {};
  const elders = e.dag === dag() && Array.isArray(e.lijst) ? e.lijst.map(x => kort(x, 80)).filter(Boolean) : [];
  return { slotScherm: STIJLEN.includes(s.slotScherm) ? s.slotScherm : 'a', bordScherm: STIJLEN.includes(s.bordScherm) ? s.bordScherm : 'a', slotZin: kort(s.slotZin, 160), tonen: !!s.tonen, vast: !!s.vast, wazig: s.wazig !== false, geschiedenis: !!s.geschiedenis, dagen: Number(s.dagen), leerkrachten, sites, vrij: Array.isArray(s.vrij) ? s.vrij.map(x => kort(x, 80)).filter(Boolean).slice(0, 60) : [], elders };
}
// Toegelaten sites terwijl LANcelot vastzit (bv. bingel.be tijdens een toets): "bingel.be, https://www.wikipedia.org/x".
function sitesUit(tekst) {
  const l = (Array.isArray(tekst) ? tekst.join(' ') : String(tekst || '')).split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
  const uit = [];
  for (const x of l) {
    const u = link(x);
    if (!u) throw new Error(`"${kort(x, 60)}" is geen site.`);
    uit.push(u.hostname.toLowerCase().replace(/^www\./, ''));
  }
  return [...new Set(uit)].slice(0, 30);
}
// Per naam van de klaslijst (Namen › Chromebooks: wie zit er nu niet bij mij).
const zitElders = email => {
  if (!email) return false;
  const n = naamVan(email).naam;
  return !!n && instellingen().elders.some(x => x.toLowerCase() === n.toLowerCase());
};
// Vrijgesteld van vastzetten (Namen › Chromebooks): die Chromebook gaat niet op slot, al de rest blijft gewoon.
// Blijft staan tot de leerkracht het weer uitzet.
const isVrij = email => {
  if (!email) return false;
  const n = naamVan(email).naam;
  return !!n && instellingen().vrij.some(x => x.toLowerCase() === n.toLowerCase());
};
// Een leerkracht met de extensie: zijn Chrome wordt een bedieningspaneel en wordt zelf niet gevolgd of vastgezet.
const isLeerkracht = email => !!email && instellingen().leerkrachten.includes(sleutel(email));
function zet(wijz = {}) {
  const nu = instellingen();
  for (const k of ['tonen', 'vast', 'wazig', 'geschiedenis']) if (k in wijz) nu[k] = !!wijz[k];
  if ('dagen' in wijz && DAGEN.includes(Number(wijz.dagen))) nu.dagen = Number(wijz.dagen);
  for (const k of ['slotScherm', 'bordScherm']) if (k in wijz && STIJLEN.includes(wijz[k])) nu[k] = wijz[k];
  if ('slotZin' in wijz) nu.slotZin = kort(wijz.slotZin, 160);
  if ('sites' in wijz) nu.sites = sitesUit(wijz.sites);
  // Eén leerling elders of weer bij mij: { elders: { naam, aan } }.
  if (wijz.elders && typeof wijz.elders === 'object' && wijz.elders.naam) {
    const m = klas.match(String(wijz.elders.naam));
    if (!m) throw new Error('Die naam staat niet op de klaslijst.');
    const l = nu.elders.filter(x => x.toLowerCase() !== m.naam.toLowerCase());
    if (wijz.elders.aan) l.push(m.naam);
    nu.elders = l.slice(-60);
  }
  // Eén leerling vrijstellen van vastzetten of niet meer: { vrij: { naam, aan } }.
  if (wijz.vrij && typeof wijz.vrij === 'object' && wijz.vrij.naam) {
    const m = klas.match(String(wijz.vrij.naam));
    if (!m) throw new Error('Die naam staat niet op de klaslijst.');
    const l = nu.vrij.filter(x => x.toLowerCase() !== m.naam.toLowerCase());
    if (wijz.vrij.aan) l.push(m.naam);
    nu.vrij = l.slice(-60);
  }
  if ('leerkrachten' in wijz) {
    const l = (Array.isArray(wijz.leerkrachten) ? wijz.leerkrachten : String(wijz.leerkrachten || '').split(/[\s,;]+/)).map(sleutel).filter(Boolean);
    const fout = l.find(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
    if (fout) throw new Error(`"${fout}" is geen e-mailadres.`);
    nu.leerkrachten = [...new Set(l)].slice(0, 20);
  }
  settings.write({ chromebooks: { ...nu, elders: { dag: dag(), lijst: nu.elders } } });
  // Losgemaakt: de links die tijdens het vastzetten mochten, vervallen.
  if (!nu.vast) toegestaan.clear();
  if ('dagen' in wijz) opruimen();
  return nu;
}

// ---------- Wie is wie ----------
let koppelCache = null;
function koppelingen() {
  if (!koppelCache) koppelCache = leesJson(KOPPEL(), {}) || {};
  return koppelCache;
}
function koppel(email, naam, auto = false) {
  const k = sleutel(email);
  if (!k) throw new Error('Geen account.');
  const l = koppelingen();
  if (!naam) delete l[k];
  else {
    const m = klas.match(naam);
    if (!m) throw new Error('Die naam staat niet op de klaslijst.');
    l[k] = { naam: m.naam, auto: !!auto };
  }
  schrijfJson(KOPPEL(), l);
  return l[k] || null;
}
// Een account dat nog niet gekoppeld is: lijkt het begin op precies één voornaam van de klas? (emma.peeters@… → Emma)
function raad(email) {
  const voor = sleutel(email).split('@')[0].split(/[._\-\d]+/)[0];
  if (!voor || voor.length < 2) return '';
  const hits = klas.names().filter(n => n.toLowerCase().split(/\s+/)[0] === voor);
  return hits.length === 1 ? hits[0] : '';
}
function naamVan(email) {
  const k = koppelingen()[sleutel(email)];
  if (k && k.naam) return { naam: k.naam, gekoppeld: true, auto: !!k.auto };
  const r = raad(email);
  return r ? { naam: r, gekoppeld: false, geraden: true } : { naam: '', gekoppeld: false };
}

// ---------- Wat nu openstaat ----------
const live = new Map(); // socket-id -> { email, ip, tabs, versie, sinds, laatst }
const toegestaan = new Set(); // sites die mogen terwijl LANcelot vastzit (de leerkracht stuurde er een link naartoe)

function schoonTabs(tabs) {
  if (!Array.isArray(tabs)) return [];
  return tabs.slice(0, 40).filter(t => t && Number.isInteger(t.id)).map(t => ({
    id: t.id,
    host: kort(t.host, 100).toLowerCase().replace(/[^a-z0-9.:-]/g, ''),
    titel: kort(t.titel, 150),
    soort: ['lancelot', 'web', 'intern'].includes(t.soort) ? t.soort : 'intern',
    actief: !!t.actief,
    // Alleen voor LANcelot zelf: welke pagina (om te zien wie in een toets zit).
    pad: t.soort === 'lancelot' && /^\/[\w\-/.]*$/.test(String(t.pad || '')) ? String(t.pad).slice(0, 60) : '',
  }));
}

// Een Chromebook meldt zich (bij elke wissel van tabblad en elke halve minuut).
// Nooit op slot (Jorn 1 dec, het bord zat vast): een leerkracht-account, een Chrome zonder schoolaccount (geen
// leerling-Chromebook: die is altijd aangemeld), de pc van LANcelot zelf en een gekoppelde bureau-pc (leerkrachtIp).
// Ooit een leerling-Chromebook met de extensie verbonden? (Jorn 4 dec: de extensie installeren lukt niet op elke school.)
// Tot dan tonen Live en Les geen Chromebook-knoppen en geen Schermen; alleen Instellingen › Chromebooks › verbinden.
// Wie al Chromebooks had (koppelingen of geschiedenis), telt meteen als verbonden.
let ooitMemo = false;
function ooitVerbonden() {
  if (ooitMemo) return true;
  try {
    ooitMemo = !!settings.read().cbVerbonden || Object.keys(koppelingen()).length > 0
      || (fs.existsSync(GESCH()) && fs.readdirSync(GESCH()).some(f => f.endsWith('.json')));
  } catch { ooitMemo = false; }
  return ooitMemo;
}
function markeerVerbonden() {
  if (ooitVerbonden()) return false;
  try { settings.write({ cbVerbonden: new Date().toISOString() }); } catch {}
  ooitMemo = true;
  return true;
}
function meld(sid, data = {}, ip = '', naamOpIp = () => '', leerkrachtIp = () => false) {
  const email = kort(data.email, 120);
  const adres = String(ip || '').replace(/^::ffff:/, '');
  if (isLeerkracht(email) || !email || data.bediening === true || leerkrachtIp(adres)) { live.delete(sid); return { leerkracht: true }; }
  const tabs = schoonTabs(data.tabs);
  const nu = Date.now();
  const oud = live.get(sid);
  live.set(sid, { email, ip: String(ip || '').replace(/^::ffff:/, ''), tabs, versie: kort(data.versie, 20), sinds: oud ? oud.sinds : nu, laatst: nu });
  // Vanzelf koppelen: op dezelfde Chromebook zit iemand met een naam in LANcelot.
  if (email && !koppelingen()[sleutel(email)]) {
    const n = naamOpIp(String(ip || '').replace(/^::ffff:/, ''));
    if (n && klas.match(n)) try { koppel(email, n, true); } catch {}
  }
  bewaarBezoek(email, tabs.find(t => t.actief), nu);
  return { leerkracht: false, eerste: markeerVerbonden() };
}
function weg(sid) {
  const t = live.get(sid);
  live.delete(sid);
  if (t) bewaarBezoek(t.email, null, Date.now());
}

// Zit de leerling in een toets? De toetspagina van LANcelot (/toets), of de titel "LANcelot · Toets" (ook een
// toets als taak op Mijn taken zet die titel; vertaald Test/Examen).
const inToets = tab => !!tab && tab.soort === 'lancelot' && (/^\/toets(\/|$|\.)/.test(tab.pad || '') || /·\s*(Toets|Test|Examen)$/.test(tab.titel || ''));
function toestellen() {
  return [...live.entries()].map(([sid, t]) => {
    const n = naamVan(t.email);
    const actief = t.tabs.find(x => x.actief) || null;
    return { sid, email: t.email, ...n, nietHier: zitElders(t.email), vrij: isVrij(t.email), ip: t.ip, versie: t.versie, tabs: t.tabs, actief, elders: !!(actief && actief.soort === 'web'), toets: inToets(actief), sinds: t.sinds };
  }).sort((a, b) => (a.naam || a.email).localeCompare(b.naam || b.email, 'nl'));
}

// Op het bord (als "tonen" aanstaat): wie zit nu op een andere site dan LANcelot, met de sites die openstaan.
function bord() {
  if (!instellingen().tonen) return [];
  return toestellen().filter(t => t.elders && !t.nietHier).map(t => ({
    sid: t.sid,
    naam: t.naam || t.email.split('@')[0] || 'Chromebook',
    actief: t.actief.host,
    titel: t.actief.titel,
    sites: [...new Set(t.tabs.filter(x => x.soort === 'web').map(x => x.host).filter(Boolean))],
  }));
}

// ---------- Geschiedenis ----------
// Per dag één bestand: { "<account>": [{ van, tot, host, titel, naam }] }. Alleen het tabblad waar de leerling naar kijkt.
const open = new Map(); // account -> het bezoek dat nu loopt
const dagCache = new Map(); // datum -> inhoud (alleen vandaag en wat net gelezen werd)
let schrijfTimer = null;
const vuil = new Set();

function dagData(d) {
  if (!dagCache.has(d)) dagCache.set(d, leesJson(path.join(GESCH(), d + '.json'), {}) || {});
  return dagCache.get(d);
}
function bewaarBezoek(email, tab, nu) {
  const k = sleutel(email);
  if (!k) return;
  const loopt = open.get(k);
  const host = tab ? (tab.soort === 'lancelot' ? 'LANcelot' : tab.soort === 'web' ? tab.host : '') : '';
  if (loopt && loopt.host === host && host && nu - loopt.tot < NIEUW_BEZOEK && dag(loopt.van) === dag(nu)) {
    loopt.tot = nu;
    if (tab.titel) loopt.titel = tab.titel;
    vuil.add(dag(nu));
    return planSchrijven();
  }
  if (loopt) { loopt.tot = Math.max(loopt.tot, Math.min(nu, loopt.tot + NIEUW_BEZOEK)); vuil.add(dag(loopt.van)); open.delete(k); }
  if (!host || !instellingen().geschiedenis) return planSchrijven();
  const b = { van: nu, tot: nu, host, titel: tab.titel || '', naam: naamVan(email).naam || '' };
  const d = dagData(dag(nu));
  (d[k] = d[k] || []).push(b);
  open.set(k, b);
  vuil.add(dag(nu));
  planSchrijven();
}
function planSchrijven() {
  if (schrijfTimer) return;
  schrijfTimer = setTimeout(schrijfNu, 20000);
  if (schrijfTimer.unref) schrijfTimer.unref();
}
function schrijfNu() {
  clearTimeout(schrijfTimer);
  schrijfTimer = null;
  for (const d of vuil) try { schrijfJson(path.join(GESCH(), d + '.json'), dagData(d)); } catch (err) { console.error('Surfgeschiedenis bewaren mislukt:', err.message); }
  vuil.clear();
  // Alleen vandaag in het geheugen houden.
  for (const d of dagCache.keys()) if (d !== dag()) dagCache.delete(d);
}

function dagen() {
  let f = [];
  try { f = fs.readdirSync(GESCH()).filter(x => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).map(x => x.slice(0, 10)); } catch {}
  if (vuil.size) f.push(...vuil);
  return [...new Set(f)].sort().reverse();
}
// De geschiedenis van één dag: per bezoek wie, van wanneer tot wanneer, welke site.
function geschiedenis(d, wie = '') {
  if (!geldigeDag(d)) d = dag();
  const data = dagData(d);
  const filter = sleutel(wie);
  const rij = [];
  for (const [k, lijst] of Object.entries(data)) {
    const n = naamVan(k);
    const naam = n.naam || (lijst.find(b => b.naam) || {}).naam || k.split('@')[0];
    if (filter && filter !== k && filter !== naam.toLowerCase()) continue;
    for (const b of lijst) rij.push({ naam, email: k, van: b.van, tot: b.tot, host: b.host, titel: b.titel });
  }
  rij.sort((a, b) => a.van - b.van);
  return { datum: d, bezoeken: rij };
}
// Zoeken naar een site of titel over alle bewaarde dagen (en eventueel één leerling). Nieuwste eerst, max. 300.
function zoek(tekst, wie = '') {
  const z = kort(tekst, 80).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (z.length < 2) return { tekst: z, bezoeken: [], meer: false };
  const rij = [];
  for (const d of dagen()) {
    for (const b of geschiedenis(d, wie).bezoeken) {
      if (String(b.host).toLowerCase().includes(z) || String(b.titel).toLowerCase().includes(z)) rij.push(b);
    }
    if (rij.length > 300) break;
  }
  rij.sort((a, b) => b.van - a.van);
  // Alleen vandaag in het geheugen houden.
  for (const d of dagCache.keys()) if (d !== dag() && !vuil.has(d)) dagCache.delete(d);
  return { tekst: z, bezoeken: rij.slice(0, 300), meer: rij.length > 300 };
}
function opruimen() {
  const grens = dag(Date.now() - instellingen().dagen * 864e5);
  let n = 0;
  for (const d of dagen()) if (d < grens) {
    try { fs.unlinkSync(path.join(GESCH(), d + '.json')); n++; } catch {}
    dagCache.delete(d);
  }
  return n;
}
function wisGeschiedenis() {
  for (const d of dagen()) try { fs.unlinkSync(path.join(GESCH(), d + '.json')); } catch {}
  dagCache.clear();
  open.clear();
  vuil.clear();
}

// ---------- Wat de Chromebooks moeten doen ----------
// Wat één Chromebook moet doen. Wie vandaag elders zit, wordt niet vastgezet en niet op het bord gezet.
function stand(pauzeStand = { aan: false, tekst: '' }, email = '', scherm = false) {
  const s = instellingen();
  if (zitElders(email)) return { vast: false, toegestaan: [], pauze: { aan: false, tekst: '' }, scherm: false };
  const vast = s.vast && !isVrij(email);
  return { vast, toegestaan: vast ? [...new Set([...s.sites, ...toegestaan])] : [], pauze: { aan: !!pauzeStand.aan, tekst: pauzeStand.tekst || '' }, scherm: !!scherm, stijl: { slot: s.slotScherm, bord: s.bordScherm }, slotZin: s.slotZin };
}
// Een link die de leerkracht stuurt: geldig http(s)-adres (zonder http ervoor mag ook).
function link(url) {
  let s = String(url || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u;
  } catch { return null; }
}
function staToe(host) {
  if (instellingen().vast && host) toegestaan.add(host.replace(/^www\./, ''));
}

// ---------- Van overal bedienen ----------
// Een code van 6 tekens op het scherm van de leerkracht (10 minuten, 5 pogingen) geeft één Chrome een lange sleutel.
// LANcelot bewaart alleen een hash van die sleutel (chromebooks/afstand.json). Alles loskoppelen kan altijd.
const AFSTAND = () => path.join(DIR(), 'afstand.json');
const CODE_TEKENS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
let afstandCode = null;
function afstandSleutels() {
  const d = leesJson(AFSTAND(), {}) || {};
  return Array.isArray(d.sleutels) ? d.sleutels.filter(x => x && typeof x.hash === 'string') : [];
}
function nieuweAfstandCode() {
  afstandCode = { code: Array.from(crypto.randomBytes(6), b => CODE_TEKENS[b % CODE_TEKENS.length]).join(''), tot: Date.now() + 10 * 60000, fouten: 0 };
  return { code: afstandCode.code, tot: afstandCode.tot };
}
function afstandKoppel(code, wie = '') {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!afstandCode || Date.now() > afstandCode.tot || c !== afstandCode.code) {
    if (afstandCode && ++afstandCode.fouten >= 5) afstandCode = null;
    throw new Error('Die code klopt niet. Maak een nieuwe code in LANcelot: Namen › Chromebooks › Installeren.');
  }
  afstandCode = null;
  const sleutel = crypto.randomBytes(32).toString('base64url');
  const l = afstandSleutels();
  l.push({ hash: hash(sleutel), wie: kort(wie, 120), gemaakt: Date.now() });
  schrijfJson(AFSTAND(), { sleutels: l.slice(-10) });
  return sleutel;
}
function afstandGeldig(sleutel) {
  if (!sleutel || String(sleutel).length < 30) return false;
  const h = hash(sleutel);
  const l = afstandSleutels();
  const s = l.find(x => x.hash === h);
  if (!s) return false;
  if (!s.laatst || Date.now() - s.laatst > 3600000) { s.laatst = Date.now(); try { schrijfJson(AFSTAND(), { sleutels: l }); } catch {} }
  return true;
}
function afstandIntrekken() {
  afstandCode = null;
  schrijfJson(AFSTAND(), { sleutels: [] });
}
function afstandView() {
  const code = afstandCode && Date.now() < afstandCode.tot ? { code: afstandCode.code, tot: afstandCode.tot } : null;
  return { gekoppeld: afstandSleutels().length, code };
}

// ---------- Schermen ----------
// Hoe vaak en hoe groot een Chromebook een beeld stuurt: klein voor het overzicht, groot voor wie dubbelgeklikt is.
const KIJK = {
  uit: { stap: 0 },
  klein: { stap: 3000, breedte: 400, kwaliteit: 0.5 },
  groot: { stap: 1000, breedte: 1920, kwaliteit: 0.85 }, // scherp genoeg om groot op het bord te lezen
};
const KIJK_GELDIG = 12000; // een leerkrachtenscherm meldt zich elke 4 s; daarna stopt het kijken vanzelf
const BEELD_MAX = 600e3;
const SCHERM_STIL = 9000; // "Mijn scherm sturen" stopt vanzelf als er zo lang geen beeld kwam (venster dicht)

function reset() { ooitMemo = false; live.clear(); open.clear(); dagCache.clear(); vuil.clear(); toegestaan.clear(); koppelCache = null; afstandCode = null; clearTimeout(schrijfTimer); schrijfTimer = null; }

// ---------- Aan de server hangen ----------
// io: de socket.io-server. naamOpIp(ip): de naam waarmee iemand vanaf dat adres in LANcelot zit.
// pauze: src/pauze.js (de pauzeknop is ook "Kijk naar het bord"). adres(): het adres van deze pc voor de Chromebooks.
// afstandAdres(): het internetadres van de tunnel (leeg als die uit staat). app/tunnel: waar de routes voor
// "van overal bedienen" komen (de gewone server en de kleine server achter de tunnel).
function start({ io, naamOpIp, leerkrachtIp = () => false, pauze, adres, afstandAdres = () => '', app = null, tunnel = null, express = null }) {
  const ns = io.of('/cb');
  let bordTimer = null;
  const naarBord = () => {
    if (bordTimer) return;
    bordTimer = setTimeout(() => { bordTimer = null; io.to('host').emit('cb-bord', bord()); }, 600);
  };
  // Alleen naar de leerlingen: de Chromebook van de leerkracht gaat nooit op slot.
  // Wie vandaag elders zit, krijgt niets (geen slot, geen bordscherm, niet terug, geen links).
  const emailVan = sid => (live.get(sid) || {}).email || '';
  // Alleen wie zich al meldde en geen leerkracht is (een Chrome die net verbindt, krijgt nog niets: misschien is het het bord).
  const leerlingen = () => [...(ns.sockets || new Map()).values()].filter(s => s.data.leerkracht === false);
  const bijMij = () => leerlingen().filter(s => !zitElders(emailVan(s.id)));
  // "Kijk naar het bord" (Jorn 2 dec): alleen de Chromebooks, niet de pauzeknop van LANcelot (die zette ook het bord
  // stil, zodat de leerkracht niet verder kon werken). De pauzeknop zelf zet de Chromebooks wel nog op het bordscherm.
  let kijkBord = { aan: false, tekst: '' };
  const bordStand = () => { const p = pauze.stand(); return kijkBord.aan ? kijkBord : p.aan ? { aan: true, tekst: p.tekst || '' } : { aan: false, tekst: '' }; };
  const naarLeerkrachten = () => io.to('host').emit('cb-stand', { vast: instellingen().vast, bord: kijkBord });
  const naarChromebooks = () => { const p = bordStand(); for (const s of leerlingen()) s.emit('stand', stand(p, emailVan(s.id), !!scherm)); };

  // Schermen bekijken: wie kijkt (leerkrachtenschermen) en naar wie groot.
  const kijkers = new Map(); // host-socket-id -> { groot: sid, tot }
  let kijkTimer = null;
  function kijkStand() {
    const nu = Date.now();
    for (const [id, k] of kijkers) if (k.tot < nu) kijkers.delete(id);
    const groot = new Set([...kijkers.values()].map(k => k.groot).filter(Boolean));
    // Alleen één kind groot (vanuit Nu): de andere Chromebooks hoeven niets te sturen.
    const overzicht = [...kijkers.values()].some(k => !k.alleen);
    for (const s of leerlingen()) {
      const soort = !kijkers.size || zitElders(emailVan(s.id)) ? 'uit' : groot.has(s.id) ? 'groot' : overzicht ? 'klein' : 'uit';
      if (s.data.kijk === soort) continue;
      s.data.kijk = soort;
      s.emit('kijk', KIJK[soort]);
    }
    if (kijkers.size && !kijkTimer) { kijkTimer = setInterval(kijkStand, 4000); kijkTimer.unref(); }
    if (!kijkers.size && kijkTimer) { clearInterval(kijkTimer); kijkTimer = null; }
  }
  function kijk(socket, { aan, groot, alleen } = {}) {
    if (aan) {
      kijkers.set(socket.id, { groot: typeof groot === 'string' ? groot : '', alleen: !!alleen && !!groot, tot: Date.now() + KIJK_GELDIG });
      socket.join('cb-kijk');
    } else {
      kijkers.delete(socket.id);
      socket.leave('cb-kijk');
    }
    kijkStand();
    return { ok: true };
  }

  // Mijn scherm sturen: het laatste beeld van de leerkracht, voor wie net binnenkomt.
  const meekijk = io.of('/scherm');
  let scherm = null; // { beeld, laatst }
  let schermTimer = null;
  function schermZet(aan) {
    const was = !!scherm;
    if (aan && !scherm) scherm = { beeld: null, laatst: Date.now() };
    if (!aan) { scherm = null; meekijk.emit('stop'); }
    clearInterval(schermTimer);
    schermTimer = null;
    if (scherm) {
      schermTimer = setInterval(() => { if (scherm && Date.now() - scherm.laatst > SCHERM_STIL) schermZet(false); }, 3000);
      schermTimer.unref();
    }
    if (was !== !!scherm) { naarChromebooks(); io.to('host').emit('cb-scherm', { aan: !!scherm }); }
    return { aan: !!scherm };
  }
  function schermBeeld(buf) {
    if (!scherm || !Buffer.isBuffer(buf) || buf.length > BEELD_MAX * 2) return;
    scherm.beeld = buf;
    scherm.laatst = Date.now();
    meekijk.volatile.emit('beeld', buf);
  }
  meekijk.on('connection', s => { if (scherm && scherm.beeld) s.emit('beeld', scherm.beeld); else if (!scherm) s.emit('stop'); });
  ns.on('connection', socket => {
    const ip = socket.handshake.address;
    socket.data.kijk = 'uit';
    // De stand komt na de eerste melding: dan weet LANcelot wie het is (en of die vandaag elders zit).
    socket.on('meld', data => {
      try {
        const { leerkracht, eerste } = meld(socket.id, data, ip, naamOpIp, leerkrachtIp);
        // De eerste Chromebook ooit: de Chromebook-knoppen verschijnen meteen op elk leerkrachtenscherm.
        if (eerste) io.to('host').emit('cb-verbonden');
        if (leerkracht !== socket.data.leerkracht) {
          socket.data.leerkracht = leerkracht;
          if (leerkracht) socket.join('lk'); else socket.leave('lk');
          socket.emit('rol', { leerkracht });
          if (!leerkracht) socket.emit('stand', stand(bordStand(), emailVan(socket.id), !!scherm));
          kijkStand();
        }
      } catch (err) { console.error('Chromebook-melding:', err.message); }
      naarBord();
    });
    // Een beeld van het scherm: alleen als de leerkracht kijkt, alleen naar de leerkrachtenschermen die kijken.
    socket.on('beeld', buf => {
      if (socket.data.leerkracht || !socket.data.kijk || socket.data.kijk === 'uit') return;
      const fout = buf && !Buffer.isBuffer(buf) && typeof buf.fout === 'string' ? buf.fout.slice(0, 20) : '';
      if (!fout && (!Buffer.isBuffer(buf) || buf.length > BEELD_MAX)) return;
      io.to('cb-kijk').volatile.emit('cb-beeld', { sid: socket.id, beeld: fout ? null : buf, fout, groot: socket.data.kijk === 'groot' });
    });
    // Eigen kanaal /cb: dit is de enige disconnect-listener op deze socket (de spellen gebruiken weg(socket)).
    socket.once('disconnect', () => { weg(socket.id); naarBord(); });
  });
  pauze.opWijziging(naarChromebooks);
  opruimen();
  setInterval(opruimen, 6 * 3600000).unref();
  // Bij het afsluiten wat nog in het geheugen staat bewaren.
  process.once('exit', schrijfNu);

  // Wat de leerkracht kan doen: vanaf een leerkrachtenscherm (socket) en van overal (de extensie met een sleutel).
  const afstand = () => ({ ...afstandView(), adres: afstandAdres() || '' });
  const doe = {
    lijst: () => ({ instellingen: instellingen(), toestellen: toestellen(), namen: klas.names(), adres: adres(), pauze: kijkBord, afstand: afstand(), scherm: !!scherm }),
    zet: w => {
      const r = zet(w);
      naarChromebooks();
      kijkStand();
      naarBord();
      io.to('host').emit('cb-instellingen', r);
      naarLeerkrachten();
      return r;
    },
    pauze: ({ aan, tekst }) => {
      kijkBord = { aan: !!aan, tekst: kort(tekst, 120) };
      naarChromebooks();
      naarLeerkrachten();
      return kijkBord;
    },
    terug: ({ sid }) => {
      if (sid) ns.to(sid).emit('terug'); else for (const s of bijMij()) s.emit('terug');
      return { ok: true };
    },
    open: ({ url, sid }) => {
      const u = link(url);
      if (!u) throw new Error('Dat is geen geldig adres.');
      staToe(u.hostname);
      naarChromebooks();
      if (sid) ns.to(sid).emit('open', { url: u.href }); else for (const s of bijMij()) s.emit('open', { url: u.href });
      return { ok: true };
    },
    sluit: ({ sid, tab }) => {
      if (!sid || !Number.isInteger(tab)) throw new Error('Welk tabblad?');
      ns.to(sid).emit('sluit', { tab });
      return { ok: true };
    },
  };

  // De handlers voor een leerkrachtenscherm.
  function leerkracht(socket) {
    const cb = f => (arg, antwoord) => {
      if (typeof antwoord !== 'function') return;
      try { antwoord(f(arg || {})); } catch (err) { antwoord({ error: err.message }); }
    };
    socket.on('cb-bord', cb(() => bord()));
    socket.on('cb-lijst', cb(doe.lijst));
    socket.on('cb-zet', cb(doe.zet));
    socket.on('cb-terug', cb(doe.terug));
    socket.on('cb-open', cb(doe.open));
    socket.on('cb-sluit', cb(doe.sluit));
    socket.on('cb-koppel', cb(({ email, naam }) => { const r = koppel(email, naam); naarBord(); return { ok: true, koppeling: r }; }));
    socket.on('cb-dagen', cb(() => dagen()));
    socket.on('cb-geschiedenis', cb(({ datum, wie }) => geschiedenis(datum, wie)));
    socket.on('cb-zoek', cb(({ tekst, wie }) => zoek(tekst, wie)));
    socket.on('cb-wis', cb(() => { wisGeschiedenis(); return { ok: true }; }));
    socket.on('cb-afstand-code', cb(() => { nieuweAfstandCode(); return afstand(); }));
    socket.on('cb-afstand-los', cb(() => { afstandIntrekken(); return afstand(); }));
    socket.on('cb-kijk', cb(w => kijk(socket, w)));
    // Het kleine knopje op de leerkrachtenschermen: vast en/of kijk naar het bord.
    socket.on('cb-stand-view', cb(() => ({ vast: instellingen().vast, bord: kijkBord })));
    socket.on('cb-kijkbord', cb(w => doe.pauze(w)));
    socket.on('cb-scherm', cb(({ aan }) => schermZet(!!aan)));
    socket.on('cb-scherm-stand', cb(() => ({ aan: !!scherm })));
    socket.on('cb-scherm-beeld', buf => schermBeeld(buf));
  }

  // Van overal bedienen: de extensie in de Chrome van de leerkracht, met haar eigen sleutel.
  // Op de gewone server (op school) en achter de tunnel (thuis). Koppelen met de code kan alleen op school.
  if (express) {
    const json = express.json({ limit: '4kb' });
    const metSleutel = f => (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const sleutel = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!afstandGeldig(sleutel)) return res.status(401).json({ error: 'Deze Chrome is niet (meer) gekoppeld. Koppel opnieuw met een code van LANcelot.' });
      try { res.json(f(req.body || {})); } catch (err) { res.status(400).json({ error: err.message }); }
    };
    // Alleen wat het venstertje nodig heeft: geen e-mailadressen, geen geschiedenis.
    const overzicht = () => ({
      instellingen: (({ tonen, vast }) => ({ tonen, vast }))(instellingen()),
      pauze: { aan: !!kijkBord.aan },
      toestellen: toestellen().map(t => ({ sid: t.sid, naam: t.naam || t.email.split('@')[0] || 'Chromebook', elders: t.elders, host: t.actief ? (t.actief.soort === 'lancelot' ? 'LANcelot' : t.actief.host) : '', titel: t.actief ? t.actief.titel : '' })),
    });
    const ACTIES = {
      zet: w => doe.zet(Object.fromEntries(Object.entries(w).filter(([k]) => ['tonen', 'vast'].includes(k)))),
      pauze: w => doe.pauze({ aan: w.aan }),
      terug: w => doe.terug({ sid: typeof w.sid === 'string' ? w.sid : '' }),
      open: w => doe.open({ url: w.url, sid: typeof w.sid === 'string' ? w.sid : '' }),
    };
    const bediening = r => {
      r.get('/cb-afstand/stand', metSleutel(overzicht));
      r.post('/cb-afstand/doe', json, metSleutel(b => {
        const f = ACTIES[b.actie];
        if (!f) throw new Error('Onbekende actie.');
        f(b);
        return overzicht();
      }));
    };
    if (app) {
      bediening(app);
      // De pagina die de Chromebooks openen bij "Mijn scherm sturen".
      app.get('/meekijken', (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, '..', 'public', 'meekijken.html')); });
      app.post('/cb-afstand/koppel', json, (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try { res.json({ sleutel: afstandKoppel((req.body || {}).code, (req.body || {}).email), adres: afstandAdres() || '' }); } catch (err) { res.status(400).json({ error: err.message }); }
        io.to('host').emit('cb-afstand', afstand());
      });
      // Het internetadres opvragen (verandert als de snelle tunnel herstart): alleen met een sleutel.
      app.get('/cb-afstand/adres', metSleutel(() => ({ adres: afstandAdres() || '' })));
    }
    if (tunnel) bediening(tunnel);
  }
  // doe: dezelfde acties voor de connector (Les: leerling_elders, sites_geven).
  return { leerkracht, naarBord, doe };
}

module.exports = { ooitVerbonden, zoek, inToets, isVrij, KIJK, sitesUit, zitElders, start, instellingen, zet, isLeerkracht, koppel, naamVan, raad, meld, weg, toestellen, bord, geschiedenis, dagen, opruimen, wisGeschiedenis, schrijfNu, stand, link, staToe, reset, dag, DAGEN, nieuweAfstandCode, afstandKoppel, afstandGeldig, afstandIntrekken, afstandView };
