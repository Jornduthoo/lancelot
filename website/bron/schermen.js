// Maakt de schermafbeeldingen van de website opnieuw, in elke taal, uit een echte LANcelot (zoals in de Microsoft Store).
// node website/bron/schermen.js   (start zelf per taal een LANcelot op poort 3999 met een lege demomap uit bron/demo.json)
// Nodig: playwright (npm i -g playwright) en python3 met Pillow om naar webp om te zetten.
'use strict';
const { chromium } = require('playwright');
const io = require('socket.io-client');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const POORT = 3999;
const ADRES = `http://localhost:${POORT}`;
const UIT = path.join(__dirname, '..', 'site', 'shots');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lancelot-shots-'));
const DEMO = JSON.parse(fs.readFileSync(path.join(__dirname, 'demo.json'), 'utf8'));
const TALEN = (process.env.TALEN || 'nl en fr es de').split(' ');
const wacht = ms => new Promise(r => setTimeout(r, ms));

// Een demoklas met twee toetsen: één om te proberen zoals een leerling, één met antwoorden om te verbeteren (blok Vandaag).
function vul(data, t, blad) {
  const d = DEMO[t];
  const code = `
    const BLAD = ${JSON.stringify(blad)};
    const R = ${JSON.stringify(path.join(ROOT, 'src') + path.sep)};
    const proeven = require(R + 'proeven'), klas = require(R + 'klas');
    const d = ${JSON.stringify(d)}, namen = ${JSON.stringify(DEMO.namen)};
    klas.write({ naam: d.klas, leerjaar: 6, namen });
    const T = d.toets;
    proeven.save(proeven.K.validate({ titel: T.titel, vragen: [
      { type: 'sorteren', vraag: T.sorteren, kolommen: T.kolommen.map(([naam, woorden]) => ({ naam, woorden })), punten: 8 },
      { type: 'meerkeuze', vraag: T.meerkeuze[0], opties: T.meerkeuze[1], juist: 0, punten: 1, blijft: true },
      { type: 'juistfout', vraag: T.juistfout, juist: true, punten: 1, blijft: true },
      { type: 'open', vraag: T.open, punten: 2, blijft: true },
    ] }), 'demo-toets.json');
    const V = d.verbeter;
    const toets = proeven.K.validate({ titel: V.titel, vragen: [{ type: 'kort', vraag: V.kort[0], antwoord: V.kort[1], punten: 1 }, { type: 'open', vraag: V.open, punten: 2 }] });
    proeven.save(toets, 'demo-verbeter.json');
    proeven.bewaarAfname({ title: V.titel, datum: new Date().toISOString(), toets, klaar: false,
      spelers: namen.slice(0, 8).map(naam => ({ naam, antwoorden: {}, auto: { 0: 1 }, hand: {}, events: [] })) });
    // Een blad met meetkunde en rekenen (kleurveld, veelhoek op stippen, rekenrooster) en drie vragen voor de galerij.
    proeven.save(proeven.K.validate({ titel: d.blad.toets, vragen: [{ type: 'blad', beeld: BLAD, verhouding: 0.56, velden: [
      { soort: 'kleur', x: 5, y: 20, w: 70, h: 10, kol: 10, rij: 1, kleuren: [{ kleur: 'rood', aantal: '3/5' }] },
      { soort: 'veelhoek', x: 5, y: 43, w: 42, h: 53, kol: 8, rij: 6, figuur: 'rechthoek' },
      { soort: 'rooster', x: 53, y: 43, w: 40, h: 38, kol: 6, rij: 3, nakijk: 'uitkomst', uitkomst: '3845' },
    ] }] }), 'demo-blad.json');
    const L = d.taal;
    proeven.save(proeven.K.validate({ titel: L.toets, vragen: [
      { type: 'markeren', vraag: L.markeren, kleuren: [{ kleur: 'geel', uitleg: L.kleuren[0] }, { kleur: 'groen', uitleg: L.kleuren[1] }], tekst: L.tekst },
      { type: 'groeperen', vraag: L.groeperen, groepen: [['1/2', '2/4', '50%'], ['1/4', '25%', L.komma], ['3/4', '75%', '6/8']], blijft: true },
      { type: 'getallenas', vraag: L.getallenas, min: '0', max: '2', stap: '0.25', antwoord: '0.75', breuk: true, getallen: 'alle', blijft: true },
    ] }), 'demo-taal.json');
    require(R + 'oefenbladen').save(d.oefenblad, 'demo-oefenblad.json');
    // De dagplanning van vandaag (Les › Dagplanning): vijf lessen met een doel, de eerste met onderdelen.
    const z = require(R + 'zonnewijzer');
    const nu = new Date(), wd = nu.getDay();
    z.zetDag({ week: z.weekVan(nu), dag: wd >= 1 && wd <= 5 ? wd : 1, lessen: d.dag.map((les, i) => ({ plek: (wd >= 1 && wd <= 5 ? wd : 1) + '-' + i, ...les })) });
  `;
  execFileSync(process.execPath, ['-e', code], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data }, stdio: 'ignore' });
}

// De pagina van het meetkundeblad (zoals een eigen toets-pdf), als beeld.
async function bladBeeld(b, B) {
  const p = await b.newPage({ viewport: { width: 1200, height: 672 } });
  const regel = (x, y, nr, tekst) => `<div style="position:absolute;left:${x}px;top:${y}px;font-size:26px"><b>${nr}</b>&nbsp; ${tekst}</div>`;
  await p.setContent(`<body style="margin:0;width:1200px;height:672px;background:#fff;font-family:'DejaVu Sans',Arial,sans-serif;color:#222">
    <div style="position:absolute;left:60px;top:18px;font-size:32px;font-weight:bold">${B.titel}</div>
    <div style="position:absolute;left:60px;top:64px;width:1080px;border-top:2px solid #333"></div>
    ${regel(60, 84, 1, B.o[0])}${regel(60, 228, 2, B.o[1])}${regel(640, 228, 3, B.o[2])}</body>`);
  const jpg = await p.screenshot({ type: 'jpeg', quality: 85 });
  await p.close();
  return 'data:image/jpeg;base64,' + jpg.toString('base64');
}

const zetTaal = t => new Promise(r => {
  const s = io(ADRES, { query: { role: 'host' } });
  s.on('connect', () => { s.emit('taal-zet', t); setTimeout(() => { s.close(); r(); }, 800); });
});

async function start(data) {
  const env = { ...process.env, LANCELOT_DATA: data, LANCELOT_STORE: '1', PORT: String(POORT) };
  const p = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    await wacht(250);
    try { if ((await fetch(ADRES + '/host')).ok) return p; } catch {}
  }
  p.kill(); throw new Error('LANcelot start niet');
}

let TAAL = 'nl';
const png = naam => path.join(TMP, `${TAAL}-${naam}.png`);
const vak = async (p, sel) => p.locator(sel).first().boundingBox();
const klikTekst = async (p, sel, tekst) => p.locator(sel).filter({ hasText: new RegExp(`^${tekst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click();

// Toetsen zoals de leerling ze ziet, deels ingevuld: het meetkundeblad, aanduiden in kleur, groeperen en de getallenas.
async function toetsGalerij(b, t) {
  let c = await b.newPage({ viewport: { width: 1060, height: 1100 }, deviceScaleFactor: 1.5 });
  // Het blad zelf, afgesneden net onder de laatste inhoud zodat er geen lege papierrand overblijft.
  const papier = async (naam, pagina = c) => {
    await pagina.mouse.click(3, 300); await pagina.mouse.move(2, 2); await pagina.waitForTimeout(400);
    const k = await vak(pagina, '#pf-paper');
    const onder = await pagina.evaluate(() => {
      let m = 0;
      for (const e of document.querySelectorAll('#pf-paper *')) {
        const r = e.getBoundingClientRect(), st = getComputedStyle(e);
        if (r.width && r.height && st.visibility !== 'hidden' && st.display !== 'none' && r.height < 900) m = Math.max(m, r.bottom + scrollY);
      }
      return m;
    });
    const h = Math.min(k.height, Math.max(120, onder - k.y + 26));
    await pagina.screenshot({ path: png(naam), fullPage: true, clip: { x: k.x, y: k.y, width: k.width, height: h } });
  };
  await c.goto(ADRES + '/proef-proberen?scherm=1&file=demo-blad.json'); await c.waitForTimeout(2200);
  const kv = await vak(c, '.kleurveld');
  for (let i = 0; i < 6; i++) { await c.mouse.click(kv.x + kv.width * (i + 0.5) / 10, kv.y + kv.height / 2); await c.waitForTimeout(80); }
  const stip = c.locator('.veelhoek .pf-stip');
  for (const i of [9, 13, 37, 33]) { const s = await stip.nth(i).boundingBox(); await c.mouse.click(s.x + s.width / 2, s.y + s.height / 2); await c.waitForTimeout(120); }
  const cellen = c.locator('.pf-veld input');
  const rooster = ['', '', '2', '4', '5', '6', '', '+', '1', '3', '8', '9', '', '', '3', '8', '4', '5'];
  for (let i = 0; i < rooster.length; i++) if (rooster[i]) await cellen.nth(i).fill(rooster[i]);
  await papier('toets-blad');
  await c.close();
  c = await b.newPage({ viewport: { width: 640, height: 900 }, deviceScaleFactor: 2 });
  await c.goto(ADRES + '/proef-proberen?scherm=1&file=demo-taal.json'); await c.waitForTimeout(2200);
  const L = DEMO[t].taal;
  const stukken = [...L.tekst.matchAll(/\[([^\]|]+)(\|2)?\]/g)];
  for (const k of [1, 2]) {
    await c.click(`.pf-stift[data-k="${k}"]`);
    for (const m of stukken) if (!!m[2] === (k === 2)) { await klikTekst(c, '.pf-woord', m[1]); await c.waitForTimeout(100); }
  }
  await papier('toets-markeren');
  await c.click('#pf-volgende'); await c.waitForTimeout(600);
  for (const [k, kaarten] of [[0, ['1/2', '2/4', '50%']], [1, ['1/4', '25%']]]) {
    await c.click(`.pf-groep-kleur[data-c="${k}"]`);
    for (const x of kaarten) { await klikTekst(c, '.pf-groep-k', x); await c.waitForTimeout(100); }
  }
  await papier('toets-groeperen');
  await c.click('#pf-volgende'); await c.waitForTimeout(600);
  const as = await vak(c, '.pf-as');
  await c.mouse.click(as.x + as.width * (0.06 + 0.88 * 0.375), as.y + as.height * 0.35);
  await papier('toets-getallenas');
  await c.close();
}

// De klastools op het bord, met de demoklas.
async function klastools(b) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [tool, klik, ms] of [['lot', '#lot-draai', 6500], ['banieren', '#ban-maak', 2500], ['zandloper', '#zl-start', 3500], ['runensteen', '#rs-gooi', 3000], ['indeling', '#ki-verdeel', 2000], ['wachtlijst', null, 800]]) {
    await p.goto(ADRES + '/wapenkamer#' + tool); await p.waitForTimeout(1800);
    if (klik) await p.click(klik);
    await p.waitForTimeout(ms);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.mouse.move(2, 2); await p.waitForTimeout(300);
    await p.screenshot({ path: png(`kt-${tool}`), clip: { x: 0, y: 90, width: 1440, height: 810 } });
  }
  await p.close();
}

// Werken met AI: de opdracht voor de chatbot, een hele reeks per les en een oefenblad zoals het uit de AI komt.
async function aiBeelden(b, t) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(ADRES + '/host'); await p.waitForTimeout(2000);
  await p.evaluate(() => openMaker()); await p.waitForTimeout(800);
  await p.fill('#m-topic', DEMO[t].ai); await p.dispatchEvent('#m-topic', 'input'); await p.waitForTimeout(600);
  let a = await vak(p, '#maker');
  let z = await vak(p, '#m-copy');
  await p.mouse.move(2, 2);
  await p.screenshot({ path: png('ai-maker'), fullPage: true, clip: { x: a.x, y: a.y, width: a.width, height: z.y + z.height + 24 - a.y } });
  await p.goto(ADRES + '/reeks'); await p.waitForTimeout(2000);
  await p.fill('#r-vak', DEMO[t].reeks.vak);
  await p.fill('#r-lessen', DEMO[t].reeks.lessen.join('\n')); await p.dispatchEvent('#r-lessen', 'input'); await p.waitForTimeout(400);
  const panelen = p.locator('.panel');
  a = await panelen.nth(0).boundingBox(); z = await panelen.nth(2).boundingBox();
  await p.screenshot({ path: png('ai-reeks'), fullPage: true, clip: { x: a.x, y: a.y, width: a.width, height: z.y + z.height - a.y } });
  await p.goto(ADRES + '/oefenblad-print?file=demo-oefenblad.json'); await p.waitForTimeout(2000);
  a = await vak(p, '.ob-paper');
  await p.screenshot({ path: png('ai-oefenblad'), fullPage: true, clip: { x: a.x, y: a.y, width: a.width, height: Math.min(a.height, a.width * 1.1) } });
  await p.close();
}

// ---------- Sinds december 2026: skins, leerlingthema's en de les (Live, Schermen, Dagplanning) ----------
const SKINS = ['klassiek', 'neonburcht', 'aluminium', 'zonnig', 'glas', 'vanilla'];
const THEMAS = { drakenvulkaan: 'Noor', onderwater: 'Lucas', ruimte: 'Sara', pixel: 'Finn', toverbos: 'Lina' };
const zetSkin = id => new Promise(r => {
  const s = io(ADRES, { query: { role: 'host' } });
  s.on('connect', () => { s.emit('skin-zet', id); setTimeout(() => { s.close(); r(); }, 700); });
});
// Leerlingpagina's krijgen hun eigen thema alleen als ze niet van de pc zelf komen: dus via het netwerkadres.
const lanAdres = () => {
  for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) return `http://${a.address}:${POORT}`;
  throw new Error('Geen netwerkadres gevonden voor de leerlingthema\'s');
};
const VERBERG = '#welkom-tip,#eerste-start{display:none!important}';
// Het blok Vandaag ingeklapt, zodat de vier deuren in beeld staan.
const klapVandaag = p => p.evaluate(() => { const k = document.getElementById('vandaag-klap'); if (k && k.getAttribute('aria-expanded') === 'true') k.click(); });

// Het startscherm in elke skin (het bord kiest één skin voor heel LANcelot).
async function skins(b) {
  for (const sk of SKINS) {
    await zetSkin(sk);
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
    await p.goto(ADRES + '/host'); await p.waitForTimeout(2600);
    await p.addStyleTag({ content: VERBERG }); await klapVandaag(p); await p.mouse.move(2, 2); await p.waitForTimeout(500);
    await p.screenshot({ path: png(`skin-${sk}`) });
    await p.close();
  }
  await zetSkin('klassiek');
}

// Elke leerling kiest zijn eigen wereld op zijn eigen Chromebook.
async function themas(b) {
  const lan = lanAdres();
  for (const [t, naam] of Object.entries(THEMAS)) {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript(([t, n]) => { localStorage.setItem('lancelot-name', n); localStorage.setItem('lancelot-lthema', t); localStorage.setItem('lancelot-lthema-naam', n); }, [t, naam]);
    const p = await c.newPage();
    await p.goto(lan + '/'); await p.waitForTimeout(3000);
    await p.screenshot({ path: png(`thema-${t}`) });
    await c.close();
  }
}

// Een les in volle gang: twaalf Chromebooks met de LANcelot-extensie (nagebootst), Live, Schermen en de dagplanning.
async function les(b, t) {
  const D = DEMO[t];
  const p0 = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p0.goto(ADRES + '/zonnewijzer'); await p0.waitForTimeout(2500); await p0.mouse.move(2, 2);
  await p0.screenshot({ path: png('les-dagplanning') });
  await p0.close();

  // Wat de Chromebooks tonen: echte leerlingschermen van LANcelot, en één leerling op een andere site.
  const beeld = async (url, html) => {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
    if (url) await p.goto(ADRES + url); else await p.setContent(html);
    await p.waitForTimeout(2200);
    const j = await p.screenshot({ type: 'jpeg', quality: 62 });
    await p.close();
    return j;
  };
  const W = D.web;
  const beelden = {
    toets: await beeld('/proef-proberen?scherm=1&file=demo-toets.json'),
    blad: await beeld('/proef-proberen?scherm=1&file=demo-taal.json'),
    taken: await beeld('/'),
    web: await beeld(null, `<body style="margin:0;font-family:Georgia,serif;background:#fff;color:#202122">
      <div style="height:64px;border-bottom:1px solid #c8ccd1;display:flex;align-items:center;padding:0 40px;font:600 22px sans-serif;color:#54595d">◎ Encyclopedie</div>
      <div style="display:flex;gap:40px;padding:34px 40px"><div style="flex:1"><h1 style="font-weight:400;font-size:44px;margin:0 0 14px;border-bottom:1px solid #a2a9b1">${W.titel}</h1>
      <p style="font-size:22px;line-height:1.6">${W.tekst}</p><p style="font-size:22px;line-height:1.6;color:#555">${W.tekst}</p></div>
      <div style="width:330px;height:420px;background:linear-gradient(160deg,#8fa7b8,#5c6f60 60%,#3d4a3a);border:1px solid #c8ccd1"></div></div></body>`),
  };
  const host = io(ADRES, { query: { role: 'host' } });
  await new Promise(r => host.on('connect', r));
  const vraag = (ev, d) => new Promise(r => host.emit(ev, d, r));
  await vraag('cb-zet', { tonen: true });
  const toets = 'LANcelot · Toets';
  const TAB = {
    toets: [{ id: 1, host: 'lancelot', titel: toets, soort: 'lancelot', pad: '/', actief: true }],
    blad: [{ id: 1, host: 'lancelot', titel: 'LANcelot', soort: 'lancelot', pad: '/', actief: true }],
    taken: [{ id: 1, host: 'lancelot', titel: 'LANcelot', soort: 'lancelot', pad: '/', actief: true }],
    web: [{ id: 1, host: 'encyclopedie.org', titel: W.titel, soort: 'web', actief: true }, { id: 2, host: 'lancelot', titel: 'LANcelot', soort: 'lancelot', pad: '/', actief: false }],
  };
  // Wie wat doet: een toets voor acht leerlingen, een oefenblad voor vier.
  const namen = DEMO.namen;
  const wat = { Noor: 'taken', Lucas: 'web', Emma: 'taken', Milan: 'toets', Lina: 'toets', Adam: 'blad', Sara: 'toets', Finn: 'toets', Mila: 'blad', Yusuf: 'toets', Lotte: 'blad', Jonas: 'taken' };
  const cbs = namen.map((n, i) => {
    const s = io(ADRES + '/cb', { localAddress: `127.0.0.${30 + i}`, transports: ['websocket'], forceNew: true });
    const email = `${n.toLowerCase()}@school.example`;
    s.on('connect', () => s.emit('meld', { email, versie: '1.4.0', tabs: TAB[wat[n]] }));
    let klok = null;
    s.on('kijk', k => { clearInterval(klok); if (k && k.stap) { const f = () => s.emit('beeld', beelden[wat[n]]); f(); klok = setInterval(f, Math.min(k.stap, 1500)); } });
    return { s, email, n, stop: () => { clearInterval(klok); s.close(); } };
  });
  await wacht(1500);
  for (const c of cbs) await vraag('cb-koppel', { email: c.email, naam: c.n });
  await wacht(800);

  // Live: de taken en de hulpvragen zoals ze tijdens een les binnenkomen.
  const min = m => new Date(Date.now() - m * 60000).toISOString();
  const T = { id: 'demo-t', titel: D.toets.titel, soort: 'proef' }, O = { id: 'demo-o', titel: D.blad_live, soort: 'oefenblad' };
  const tk = (status, pos, x = {}) => ({ status, pos, paginas: 6, gedaan: pos, totaal: 6, actief: min(1), posSinds: min(2), ...x });
  T.leerlingen = [
    { naam: 'Noor', ...tk('klaar', 6, { klaar: min(4) }) }, { naam: 'Emma', ...tk('klaar', 6, { klaar: min(9) }) },
    { naam: 'Milan', ...tk('bezig', 3) }, { naam: 'Lina', ...tk('bezig', 4) }, { naam: 'Sara', ...tk('bezig', 2, { opSlot: true }) },
    { naam: 'Finn', ...tk('bezig', 1, { posSinds: min(8) }) }, { naam: 'Yusuf', ...tk('bezig', 5) }, { naam: 'Jonas', ...tk('klaar', 6, { klaar: min(2) }) },
  ];
  O.leerlingen = [
    { naam: 'Adam', status: 'bezig', gedaan: 3, totaal: 8, actief: min(1) }, { naam: 'Mila', status: 'bezig', gedaan: 5, totaal: 8, actief: min(1) },
    { naam: 'Lotte', status: 'bezig', gedaan: 2, totaal: 8, actief: min(1) }, { naam: 'Lucas', status: 'bezig', gedaan: 1, totaal: 8, actief: min(6) },
  ];
  const hulp = [{ naam: 'Adam', sinds: min(3), waar: D.blad_live, plaats: 1 }, { naam: 'Milan', sinds: min(1), waar: D.toets.titel, plaats: 2 }];

  let p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  await p.goto(ADRES + '/live'); await p.waitForTimeout(3500);
  await p.evaluate(([taken, hulp]) => { st.taken = taken; st.hulp = hulp; teken(); }, [[T, O], hulp]);
  await p.waitForTimeout(3500); await p.mouse.move(2, 2);
  await p.screenshot({ path: png('les-live') });
  await p.close();

  p = await b.newPage({ viewport: { width: 1600, height: 1080 } });
  await p.goto(ADRES + '/chromebooks?schermen'); await p.waitForTimeout(5000); await p.mouse.move(2, 2);
  await p.screenshot({ path: png('les-schermen') });
  await p.close();

  for (const c of cbs) c.stop();
  await vraag('cb-zet', { tonen: false });
  host.close();
  await wacht(500);
}

(async () => {
  const b = await chromium.launch();
  for (const t of TALEN) {
    const data = path.join(TMP, `data-${t}`);
    fs.mkdirSync(data, { recursive: true });
    vul(data, t, await bladBeeld(b, DEMO[t].blad));
    const server = await start(data);
    TAAL = t;
    try {
      await zetTaal(t);
      // ALLEEN="les skins" maakt alleen die delen opnieuw (de andere beelden blijven zoals ze zijn).
      const alleen = (process.env.ALLEEN || '').split(' ').filter(Boolean);
      const doe = d => !alleen.length || alleen.includes(d);
      if (doe('start')) {
        const verberg = '#welkom-tip,#eerste-start{display:none!important}';
        const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
        await p.goto(ADRES + '/host'); await p.waitForTimeout(2500);
        await p.addStyleTag({ content: verberg }); await klapVandaag(p); await p.waitForTimeout(500);
        await p.screenshot({ path: path.join(TMP, `${t}-host.png`) });
        await p.click('[data-realm=les]'); await p.waitForTimeout(600);
        await p.click('#realm-les [data-rijk-link=arena]'); await p.waitForTimeout(1200);
        await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(TMP, `${t}-arena.png`) });
        const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
        await m.goto(ADRES + '/'); await m.waitForTimeout(2500);
        await m.screenshot({ path: path.join(TMP, `${t}-gsm.png`) });
        await p.close(); await m.close();
        await toetsGalerij(b, t);
        await klastools(b);
        await aiBeelden(b, t);
      }
      if (doe('les')) await les(b, t);
      if (doe('skins')) await skins(b);
      if (doe('themas')) await themas(b);
    } finally { server.kill(); await wacht(500); }
  }
  await b.close();
  // Bijsnijden en verkleinen: de Arena enkel de bovenste rij (zo staan er geen andere tegels op).
  execFileSync('python3', ['-c', `
import json, os
from PIL import Image
S, O = ${JSON.stringify(TMP + '/')}, ${JSON.stringify(UIT + '/')}
maten = json.load(open(O+'maten.json')) if os.path.exists(O+'maten.json') else {}
# Wat niet opnieuw gemaakt werd (ALLEEN=...), blijft zoals het was.
def bewaar(n, doe):
  if os.path.exists(S+n+'.png'): doe(Image.open(S+n+'.png').convert('RGB'))
for t in ${JSON.stringify(TALEN)}:
  bewaar(t+'-host', lambda im: im.resize((1200,833),Image.LANCZOS).save(O+t+'-host.webp',quality=78,method=6))
  bewaar(t+'-arena', lambda im: im.crop((0,0,1440,560)).resize((1200,467),Image.LANCZOS).save(O+t+'-arena.webp',quality=78,method=6))
  bewaar(t+'-gsm', lambda im: im.resize((390,844),Image.LANCZOS).save(O+t+'-gsm.webp',quality=80,method=6))
  # Galerijen: de breedte vast, de hoogte zoals het beeld; de maten gaan naar maten.json voor bouw.js.
  for n, w in [('toets-blad',1200),('toets-markeren',800),('toets-groeperen',800),('toets-getallenas',800),('kt-lot',960),('kt-banieren',960),('kt-zandloper',960),('kt-runensteen',960),('kt-indeling',960),('kt-wachtlijst',960),('ai-maker',1000),('ai-reeks',800),('ai-oefenblad',800),('les-dagplanning',1200),('les-live',1200),('les-schermen',1200),
      *[('skin-'+x,1200) for x in ${JSON.stringify(SKINS)}], *[('thema-'+x,800) for x in ${JSON.stringify(Object.keys(THEMAS))}]]:
    if not os.path.exists(S+t+'-'+n+'.png'): continue
    im = Image.open(S+t+'-'+n+'.png').convert('RGB')
    h = round(im.height * w / im.width)
    im.resize((w,h),Image.LANCZOS).save(O+t+'-'+n+'.webp',quality=76,method=6)
    maten[t+'-'+n] = [w, h]
json.dump(maten, open(O+'maten.json','w'), indent=1, sort_keys=True)
`], { stdio: 'inherit' });
  console.log('Schermafbeeldingen staan in website/site/shots.');
})();
