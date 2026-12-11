// Lichte skins (Aluminium, Zonnig, Vanilla): goud als letterkleur is onleesbaar op wit of geel papier.
// Elke regel in de lespagina's die letters goud kleurt, moet in de lijst "Goud als letterkleur in de lichte skins"
// (of de oudere leesbaarheidsregel van #785) onderaan style.css staan. Jorn 11 dec: "gele letters moeilijk leesbaar".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', 'public');
const STIJL = fs.readFileSync(path.join(PUB, 'style.css'), 'utf8');
// Lespagina's: geen spelvelden (die hebben hun eigen donkere speelveld) en geen klastool-voorwerpen (eigen vlakke stijl).
const PAGINAS = ['taken.css', 'zonnewijzer.css', 'zorg.css', 'zegelrol.css', 'lezen.css', 'kronieken.css', 'opvolgen.css', 'overzicht.css',
  'runen.css', 'wk-indeling.css', 'proef.css', 'chromebooks.css', 'inbeeld.css', 'kringgesprek.css', 'huisdier.css', 'burcht.css'];
const GOUD = /(?:^|[;{\s])color:\s*[^;}]*(?:var\(--gold\b|rgb\(var\(--k-goud\)|#ff[cde][0-9a-f]{3}\b|#ffd[0-9a-f]\b)/i;

function gouden(css) {
  const uit = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  const schoon = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = re.exec(schoon))) {
    const sel = m[1].trim().replace(/\s+/g, ' ');
    if (/^@|^(from|to|\d+%)/.test(sel) || /data-skin/.test(sel)) continue;
    if (GOUD.test(m[2])) for (const s of sel.split(/,\s*/)) uit.push(s.trim());
  }
  return uit;
}

function lijstOnderaan() {
  const i = STIJL.indexOf('Leesbaarheid in de skins');
  assert.ok(i > 0, 'leesbaarheidsblok ontbreekt in style.css');
  return STIJL.slice(i).replace(/\s+/g, ' ');
}

test('elke gouden letterkleur in de lespagina\'s heeft een donkere tint in de lichte skins', () => {
  const lijst = lijstOnderaan();
  const mist = [];
  for (const f of PAGINAS) for (const s of gouden(fs.readFileSync(path.join(PUB, f), 'utf8'))) if (!lijst.includes(s)) mist.push(`${f}: ${s}`);
  assert.deepStrictEqual(mist, [], 'Zet deze selectors in de lijst "Goud als letterkleur in de lichte skins" onderaan style.css');
});

test('mappen en resultaten: gouden mapnamen zijn leesbaar in de lichte skins', () => {
  const lijst = lijstOnderaan();
  for (const s of ['.lib-chip strong', '.lib-node.on .lib-open', '.lib-path .crumb.on', '.tk-tabjes button.on', '.zw-uur.nu .zw-tijd', '.zg-teller.oranje b'])
    assert.ok(lijst.includes(s), `${s} ontbreekt`);
  assert.match(STIJL, /html\[data-skin="vanilla"\] \{ --s-goud-tekst: #8a5200; \}/);
});
