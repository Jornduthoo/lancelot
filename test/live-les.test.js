'use strict';
// Les › Live (nieuwe indeling, Jorn 4 dec): een kaartje per leerling in een nieuw tabblad, met alle opties bij een tik.
// Live gebruikt alleen wat al bestaat (taken, Chromebooks, hulp); nieuw is enkel de tip naar één leerling.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lees = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('Live heeft een eigen pagina en de tegel in Les opent die in een nieuw tabblad', () => {
  const server = lees('server.js');
  assert.ok(server.includes("['/live', 'live.html']"));
  const host = lees('public', 'host.html');
  assert.ok(/data-nieuw-tab="\/live" data-niet-gelijk/.test(host));
  assert.ok(!host.includes('data-nieuw-tab="/taken"'), 'Live gaat niet meer naar Taken');
  const html = lees('public', 'live.html');
  assert.ok(html.indexOf('/js/ui.js') < html.indexOf('/js/live-raster.js') && html.indexOf('/js/live-raster.js') < html.indexOf('/js/live.js'));
  assert.ok(html.includes('/live.css'));
  // Zoeken op een naam opent het kaartje van die leerling.
  assert.ok(lees('public', 'js', 'ui.js').includes('/live?naam='));
});

test('Live krijgt alleen de open taken en blijft live', () => {
  const server = lees('server.js');
  assert.ok(/const lesTaken = lijst => lijst\.filter\(t => !t\.dicht && !t\.vanaf\)/.test(server));
  assert.ok(server.includes("io.to(LES_KIJKERS).emit('les-taken'"));
  assert.ok(server.includes("socket.on('les-taken'"));
});

test('alle opties gebruiken de bestaande acties (niets aan toetsen of taken veranderd)', () => {
  const js = lees('public', 'js', 'live.js');
  for (const ev of ['tk-ontgrendel', 'tk-heropen', 'tk-tijd', 'hulp-geholpen', 'cb-terug', 'cb-open', 'cb-zet', 'cb-kijk', 'cb-kijkbord', 'les-tip'])
    assert.ok(js.includes(`'${ev}'`), ev);
  assert.ok(js.includes('/proef?verbeter=') && js.includes('&live=') && js.includes('&leerling='), 'meevolgen en correctie via De Proef');
  assert.ok(js.includes('&sleutel=1'));
  assert.ok(js.includes('/taken?namen='), 'klaarzetten voor deze leerling');
});

test('een tip gaat alleen naar die ene leerling en Mijn taken toont hem', () => {
  const server = lees('server.js');
  const i = server.indexOf("socket.on('les-tip'");
  assert.ok(i > 0);
  const blok = server.slice(i, i + 600);
  assert.ok(blok.includes('io.to(kamer(naam)).emit(\'tip\''));
  assert.ok(blok.includes('.slice(0, 300)'));
  assert.ok(server.lastIndexOf('if (host) {', i) > server.lastIndexOf("socket.on('hulp-stand'", i), 'alleen de leerkracht stuurt tips');
  const speler = lees('public', 'js', 'tk-player.js');
  assert.ok(speler.includes("socket.on('tip'"));
  assert.ok(/textContent = tekst/.test(speler), 'de tip als tekst, nooit als html');
});

test('Live werkt in beide skins en heeft een vertaling', () => {
  const css = lees('public', 'live.css');
  assert.ok(css.includes('html[data-skin="neonburcht"] .lv-kaart'));
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(css.replace(/#fff\b/g, '')), 'kleuren via --k-*');
  for (const taal of ['en', 'fr', 'es', 'de']) {
    const d = JSON.parse(lees('lang', taal, 'live.json'));
    assert.ok(d['💡 Tip geven'] && d['Tip van je leerkracht'], taal);
  }
});

test('Live en Schermen in een eigen tabblad tonen de knoppenbalk niet (Jorn 4 dec)', () => {
  assert.ok(lees('public', 'live.css').includes('.live-host .snelmenu, .live-host .kop-vast-rij { display: none !important; }'));
  assert.ok(lees('public', 'chromebooks.css').includes('body.cb-alleen-schermen .snelmenu, body.cb-alleen-schermen .kop-vast-rij { display: none !important; }'));
});

test('nieuwe indeling: geen Chromebooks-knop meer in het venster Namen (Jorn 4 dec)', () => {
  const js = lees('public', 'js', 'namen-host.js');
  const i = js.indexOf("cbRij.className = 'namen-cb'");
  assert.ok(i > 0 && js.lastIndexOf("if (document.documentElement.dataset.indeling !== 'nieuw') {", i) > i - 300);
});

test('Resultaten in Live toont alleen die leerling (Jorn 4 dec)', () => {
  assert.ok(lees('public', 'js', 'live.js').includes("'/opvolgen?naam=' + encodeURIComponent(l.naam)"));
  const js = lees('public', 'js', 'opvolgen.js');
  assert.ok(js.includes("get('naam')") && js.includes('const zichtRijen'));
  assert.ok(!js.includes('const rijen = data.rijen;'), 'beide tabellen filteren op de leerling');
  assert.ok(lees('public', 'opvolgen.html').includes('id="op-alleen"'));
});

test('Live: kleuren zie je van ver en geen zwevend Chromebook-kader (Jorn 4 dec, foto van het bord)', () => {
  const css = lees('public', 'live.css');
  assert.ok(css.includes('.live-host .cb-bord, .live-host .cb-stand-knop { display: none !important; }'));
  for (const k of ['klaar', 'achter', 'buiten', 'hulp']) assert.ok(new RegExp(`\\.lv-kaart\\.${k}[^{]*\\{ background: linear-gradient\\(rgb\\(var\\(--k-[a-z]+\\) / \\.(3|4|5)`).test(css), k);
});

test('Chromebooks verbinden is te vinden voor een nieuwe leerkracht (Jorn 4 dec)', () => {
  const host = lees('public', 'host.html');
  assert.ok(host.includes('<button type="button" data-tab="chromebooks">Chromebooks</button>'));
  assert.ok(host.includes('id="cb-in-bericht"') && host.includes('href="/chromebooks/extensie.zip" download'), 'stappen, download en bericht voor de ICT\'er');
  assert.ok(/id="cb-schermen-leeg">[^<]*<a [^>]*href="\/chromebooks#installeren"/.test(lees('public', 'chromebooks.html')), 'lege Schermen-pagina wijst de weg');
  assert.ok(lees('public', 'js', 'ui.js').includes("['Chromebooks verbinden', '/host?instellingen=chromebooks']"));
});

test('Chromebook-knoppen pas na de eerste verbonden Chromebook (Jorn 4 dec)', () => {
  const server = lees('server.js');
  assert.ok(server.includes("document.documentElement.dataset.cb='${cb ? 'ja' : 'nee'}'"));
  const css = lees('public', 'style.css');
  assert.ok(css.includes('html[data-cb="nee"] :is([data-nieuw-tab="/chromebooks?schermen"], .lv-cb, .lv-leg-cb, .lv-filter[data-filter="buiten"], .cb-bord, .cb-stand-knop)'));
  assert.ok(lees('public', 'js', 'live.js').includes("document.documentElement.dataset.cb !== 'nee' && groep('Chromebook'"));
  assert.ok(lees('public', 'js', 'ui.js').includes("socket.on('cb-verbonden'"));
});

test('ooitVerbonden: nieuw = nee, eerste leerling-Chromebook = ja (leerkracht telt niet)', () => {
  const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-cb-'));
  const oud = process.env.LANCELOT_DATA;
  process.env.LANCELOT_DATA = dir;
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}src${path.sep}`)) delete require.cache[k];
  const cb = require('../src/chromebooks');
  cb.reset();
  assert.strictEqual(cb.ooitVerbonden(), false);
  cb.meld('a', { email: '' });
  assert.strictEqual(cb.ooitVerbonden(), false, 'een Chrome zonder account is de leerkracht');
  const r = cb.meld('b', { email: 'emma@school.be', tabs: [] });
  assert.strictEqual(r.eerste, true);
  assert.strictEqual(cb.ooitVerbonden(), true);
  assert.strictEqual(cb.meld('c', { email: 'liam@school.be', tabs: [] }).eerste, false);
  cb.reset();
  assert.strictEqual(cb.ooitVerbonden(), true, 'onthouden in de instellingen');
  if (oud === undefined) delete process.env.LANCELOT_DATA; else process.env.LANCELOT_DATA = oud;
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}src${path.sep}`)) delete require.cache[k];
});

test('het paneel opent de taak van het kaartje en springt niet naar een andere (Jorn 8 dec)', () => {
  const js = lees('public', 'js', 'live.js');
  // Net ingeleverd of net nog aan gewerkt komt eerst, niet een oud blad dat al dagen "bezig" staat.
  assert.ok(js.includes('const RECENT = 3 * 60 * 60000'));
  assert.ok(/l\.status === 'klaar' \? l\.klaar : null/.test(js), 'inleveren telt als laatste activiteit');
  // Tik op het kaartje: het paneel krijgt de taak van dat kaartje mee en houdt die vast.
  assert.ok(js.includes("openPaneel(p.naam, p.hoofd ? p.hoofd.t.id : '')"));
  assert.ok(js.includes('if (x) paneelTaak = x.t.id;'));
});

test('werk van een leerling in een nieuw tabblad opent niet mee op het andere scherm', () => {
  const js = lees('public', 'js', 'live.js');
  assert.ok(/function tabKnop[\s\S]*?setAttribute\('data-niet-gelijk', ''\)/.test(js));
  // Elke knop die een nieuw tabblad opent, loopt via tabKnop.
  assert.equal((js.match(/nieuwTab\(/g) || []).length, 1);
  // En de spiegel slaat zulke knoppen over.
  assert.ok(/t\.closest\('label, \.scherm-merk, #to-home, \[data-niet-gelijk\]'\)/.test(lees('public', 'js', 'ui.js')));
});
