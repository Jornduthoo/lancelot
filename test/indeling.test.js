// Nieuwe indeling (Jorn 4 dec): vier deuren Voorbereiden, Les, Opvolgen, Klas. Zoals vroeger is weg sinds 10 dec (Jorn: "beter zo").
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const host = fs.readFileSync(path.join(ROOT, 'public', 'host.html'), 'utf8');

test('het startscherm heeft de vier deuren en houdt de vijf oude rijken', () => {
  for (const d of ['voorbereiden', 'les', 'opvolgen', 'klas']) {
    assert.match(host, new RegExp(`class="realm nieuw-blok" data-realm="${d}"`));
    assert.match(host, new RegExp(`id="realm-${d}"`));
  }
  for (const r of ['arena', 'tafel', 'smidse', 'wapenkamer', 'kronieken']) {
    assert.match(host, new RegExp(`class="realm oud-blok" data-realm="${r}"`));
    assert.match(host, new RegExp(`id="realm-${r}"`));
  }
});

test('Les heeft de zeven tegels uit de schets', () => {
  const les = host.slice(host.indexOf('id="realm-les"'), host.indexOf('id="realm-opvolgen"'));
  const namen = [...les.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]);
  assert.deepEqual(namen, ['Dagplanning', 'Live', 'Schermen', 'Spelen', 'Peilen', 'Klastools', 'Bordboeken']);
});

test('elke tegel in de deuren gaat naar een plek die bestaat', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  for (const m of host.matchAll(/data-(?:ga|nieuw-tab)="(\/[a-z-]+)/g)) {
    const route = m[1];
    assert.ok(route === '/host' || server.includes(`['${route}',`), `${route} bestaat niet`);
  }
  for (const m of host.matchAll(/data-klik="([\w-]+)"/g)) assert.match(host, new RegExp(`id="${m[1]}"`));
  for (const m of host.matchAll(/data-rijk-link="(\w+)"/g)) assert.match(host, new RegExp(`id="realm-${m[1]}"`));
});

test('de server zet altijd de nieuwe indeling, ook wie vroeger Zoals vroeger koos (Jorn 10 dec)', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(server, /const ind = 'nieuw';/);
  assert.match(server, /dataset\.indeling=/);
  assert.ok(!server.includes("socket.on('indeling-zet'"));
  const ui = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ui.js'), 'utf8');
  assert.ok(!ui.includes('indeling-raster') && !ui.includes('Zoals vroeger'));
  const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
  assert.match(css, /html\[data-indeling="nieuw"\] \.realms \.realm\.oud-blok/);
});

test('Klas toont geen dubbels: Klasindeling zit in Klastools, Chromebooks in Les (Jorn 4 dec)', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'host.html'), 'utf8');
  const a = html.indexOf('id="realm-klas"');
  const klas = html.slice(a, html.indexOf('</div></div>', a));
  assert.ok(!klas.includes('wapenkamer#indeling') && !klas.includes('data-ga="/chromebooks"'));
  assert.ok(klas.includes('data-ga="/klas"'));
});

test('elke deur zonder dubbels: één plek per scherm (Jorn 4 dec, "ik wil duidelijkheid")', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'host.html'), 'utf8');
  const doelen = [];
  for (const r of ['voorbereiden', 'les', 'opvolgen', 'klas']) {
    const a = html.indexOf(`id="realm-${r}"`);
    const stuk = html.slice(a, html.indexOf('</div></div>', a));
    for (const m of stuk.matchAll(/data-(?:ga|nieuw-tab|rijk-link|klik)="([^"]+)"/g)) doelen.push(m[1].replace(/\?start=1$/, ''));
  }
  const dubbel = doelen.filter((d, i) => doelen.indexOf(d) !== i);
  assert.deepStrictEqual(dubbel, []);
});

test('nieuwe indeling: geen Mijn klas-tabs meer, elk scherm alleen bij zijn deur (Jorn 4 dec)', () => {
  const fs = require('fs'), path = require('path');
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
  assert.ok(css.includes('html[data-indeling="nieuw"] #klas-tabs { display: none !important; }'));
  const ui = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ui.js'), 'utf8');
  assert.ok(ui.includes("if (pad === 'klas' && /^#(doelen|logboek)/.test(location.hash)) return 'opvolgen';"));
});

test('alles op één plek (Jorn 4 dec): Live, Chromebooks en Zorg per leerling', () => {
  const fs = require('fs'), path = require('path');
  const lees = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
  // Live: in de nieuwe indeling enkel Les › Live, ook vanuit Vandaag, de gouden balk en Taken.
  const host = lees('public', 'js', 'host.js');
  assert.ok(host.includes("NIEUWE_INDELING ? window.open(`/live?taak=${encodeURIComponent(id)}`, '_blank') : LiveKaders.open(id, titel)"));
  assert.ok(host.includes("l.addEventListener('click', () => openLive(id, titel));"), 'Vandaag gebruikt openLive');
  assert.ok(lees('public', 'js', 'tk-host.js').includes("if (document.documentElement.dataset.indeling === 'nieuw') return void window.open(`/live?taak="));
  assert.ok(lees('public', 'js', 'live.js').includes("get('taak')"));
  // Chromebooks: de knoppen voor tijdens de les staan in Live en Schermen, niet nog eens op de instellingenpagina.
  assert.ok(lees('public', 'chromebooks.css').includes('html[data-indeling="nieuw"] body:not(.cb-alleen-schermen) :is(#cb-vast, #cb-bord, #cb-terug, #cb-naar-schermen, .cb-tabs [data-tab="schermen"])'));
  // Zorg vanuit Live: alleen die leerling.
  assert.ok(lees('public', 'js', 'live.js').includes("'/zorg?naam=' + encodeURIComponent(l.naam)"));
  assert.ok(lees('public', 'zorg.html').includes('id="z-alleen"'));
  // De deur Klas zegt wat er echt in staat.
  assert.ok(lees('public', 'host.html').includes('<span>Je klaslijst, niveaus en toetsen mailen.</span>'));
});

test('Spelen: geen rij "Laatst gespeeld" meer, elk spel één keer (Jorn 4 dec)', () => {
  const js = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'arena-kies.js'), 'utf8');
  assert.ok(js.includes('panel.prepend(balk, leeg);') && !js.includes('panel.prepend(balk, recent, leeg);'));
});

test('Klas is één pagina: geen tussenmenu met twee tegels naar /klas (Jorn 4 dec)', () => {
  const lees = (...p) => require('fs').readFileSync(require('path').join(__dirname, '..', ...p), 'utf8');
  assert.ok(lees('public', 'js', 'host.js').includes("if (id === 'klas' && document.documentElement.dataset.indeling === 'nieuw') return void location.replace('/klas');"));
  assert.ok(lees('public', 'js', 'ui.js').includes("id === 'klas' ? '/klas'"));
});

test('Instellingen: alle tabs op één rij (Jorn 4 dec, "Junior past niet meer")', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'style.css'), 'utf8');
  assert.ok(css.includes('#set-tabs { flex-wrap: wrap; overflow: visible; gap: 0; }'));
  assert.ok(css.includes('#set-tabs > button { flex: 1 1 auto; justify-content: center; padding: 10px 7px; font-size: .95rem; white-space: nowrap; }'));
  assert.ok(!css.includes('#set-tabs { display: grid; grid-template-columns: repeat(6, 1fr); }'));
});
