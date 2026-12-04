// Nieuwe indeling (Jorn 4 dec): vier deuren Voorbereiden, Les, Opvolgen, Klas. Zoals vroeger blijft altijd mogelijk.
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

test('de server zet de indeling in elke pagina, standaard nieuw, en Zoals vroeger kan altijd', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(server, /settings\.read\(\)\.indeling === 'oud' \? 'oud' : 'nieuw'/);
  assert.match(server, /dataset\.indeling=/);
  assert.match(server, /socket\.on\('indeling-zet'/);
  const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
  assert.match(css, /html\[data-indeling="nieuw"\] \.realms \.realm\.oud-blok/);
});
