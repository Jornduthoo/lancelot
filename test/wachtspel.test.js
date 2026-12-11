// Muurloper (public/js/wachtspel.js): het wachtspelletje in elke wachtzaal van de leerlingen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(ROOT, 'public/js/wachtspel.js'), 'utf8');

test('de leerlingenpagina laadt Muurloper', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<script src="\/js\/wachtspel\.js"><\/script>/);
});

test('elk beeld van Muurloper bestaat als webp', () => {
  const lijst = JSON.parse(js.match(/const BEELDEN = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const n of lijst) assert.ok(fs.existsSync(path.join(ROOT, 'public/img/muurloper', n + '.webp')), `${n}.webp ontbreekt`);
});

test('Muurloper stopt zodra de wachtzaal verdwijnt en noemt geen ander spel', () => {
  assert.match(js, /MutationObserver\(\(\) => \{ if \(verborgen\(lobby\)\) stop\(\); \}\)/);
  assert.match(js, /if \(spel && verborgen\(spel\.lobby\)\) stop\(\);/);
  assert.doesNotMatch(js, /dino|chrome/i);
});
