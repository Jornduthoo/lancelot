'use strict';
// Bord en bureau-pc gelijk (1 dec): pagina's, klikken en keuzes lopen mee tussen de gekoppelde leerkrachtenschermen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lees = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('ui.js: privé pagina\'s komen nooit vanzelf op het bord', () => {
  const ui = lees('public/js/ui.js');
  const m = /const SP_PRIVE = (\/.*\/);/.exec(ui);
  assert.ok(m, 'SP_PRIVE bestaat');
  const re = eval(m[1]); // eslint-disable-line no-eval
  for (const p of ['/zorg', '/zorg-fiche', '/opvolgen', '/klas', '/zegelrol', '/postduif', '/chromebooks', '/proef-print']) assert.ok(re.test(p), p);
  for (const p of ['/host', '/toren', '/proef', '/taken', '/wapenkamer', '/kronieken']) assert.ok(!re.test(p), p);
});

test('ui.js: het naspelende scherm stuurt acties niet opnieuw, opvragen mag', () => {
  const ui = lees('public/js/ui.js');
  const re = eval(/const SP_LEES = (\/.*\/);/.exec(ui)[1]); // eslint-disable-line no-eval
  for (const e of ['tk-detail', 'pf-afnames', 'klas-get', 'namen-lijst', 'vandaag']) assert.ok(re.test(e), e);
  for (const e of ['tw-start', 'tw-load', 'pf-generate', 'tk-maak', 'next', 'stop', 'save', 'pauze-zet', 'pf-save']) assert.ok(!re.test(e), e);
  assert.ok(ui.includes('spEmit(socket)') && ui.includes('gelijkLopen(socket)'));
});

test('server: alleen naar leerkrachtenschermen op een ander toestel, en uit te zetten', () => {
  const s = lees('server.js');
  assert.ok(s.includes("s.data.toestel !== socket.data.toestel"));
  assert.ok(s.includes("socket.on('sp-zet'"));
  assert.ok(lees('public/host.html').includes('id="sc-gelijk"'));
});

test('Terug en 📡 Live lopen ook mee', () => {
  const ui = lees('public/js/ui.js');
  const re = eval(/const SP_LEES = (\/.*\/);/.exec(ui)[1]); // eslint-disable-line no-eval
  assert.ok(re.test('tk-live'), 'het Live-kader mag zijn leerlingen opvragen');
  assert.ok(!/a\.target === '_blank' \|\| !\/\^#\//.test(ui), 'links (zoals 📡 Live ▶) lopen mee als klik');
  assert.ok(ui.includes("'lancelot-van'"), 'ook met Terug (history.back) weet de pagina dat ze binnen LANcelot geopend werd');
  assert.ok(lees('server.js').includes("socket.on('sp-waar'"));
});

test('meer dan één pc koppelen: elke naam blijft herkenbaar', () => {
  const os = require('os');
  process.env.LANCELOT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'schermen-'));
  const schermen = require('../src/schermen');
  const namen = [];
  for (let i = 0; i < 3; i++) {
    const { code } = schermen.nieuweCode();
    namen.push(schermen.koppel(code, i < 2 ? 'Bureau-pc' : 'Laptop', '1.2.3.' + i).scherm.naam);
  }
  assert.deepStrictEqual(namen, ['Bureau-pc', 'Bureau-pc 2', 'Laptop']);
  assert.strictEqual(schermen.lijst().length, 3);
  assert.ok(!lees('server.js').includes("Een koppelcode maak je op het digibord zelf."), 'ook een gekoppelde pc mag een code tonen');
});

test('browser-terug (ook uit het browsergeheugen) en terug binnen de pagina lopen mee', () => {
  const ui = lees('public/js/ui.js');
  assert.ok(ui.includes("addEventListener('pageshow'") && ui.includes('meldHier(false)'));
  assert.ok(ui.includes("addEventListener('popstate', () => meldHier(true))"));
  assert.ok(lees('server.js').includes('hash: !!(d && d.hash)'));
});

test('scrollen loopt mee, in verhouding en gesmoord', () => {
  const ui = lees('public/js/ui.js');
  assert.ok(ui.includes("soort: 'scroll'") && ui.includes("d.soort === 'scroll'"));
  assert.ok(ui.includes('sp.scrollTot'), 'meeschuiven stuurt zelf niets terug');
  assert.ok(/echt\.st\(\(\) => \{\s*scrolWacht\.delete/.test(ui), 'hooguit vijf keer per seconde');
});

test('de Chromebooks-pagina (ook Alle schermen) gaat nooit mee naar het andere scherm', () => {
  const ui = lees('public/js/ui.js');
  const re = eval(/const SP_PRIVE = (\/.*\/);/.exec(ui)[1]); // eslint-disable-line no-eval
  assert.ok(re.test('/chromebooks'));
  assert.ok(ui.includes('spPriveLink(a)'), 'een link naar Chromebooks loopt niet mee als klik');
  assert.ok(ui.includes('|| spPriveLink(el)) return;'), 'en het andere scherm volgt zo een klik ook nooit');
});
