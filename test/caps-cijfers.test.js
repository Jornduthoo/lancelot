// Caps Lock op azerty: de bovenste rij geeft cijfers in elk tekstvak (Jorn 2026-12-10).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ui = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ui.js'), 'utf8');

test('ui.js zet de cijferrij om naar cijfers als Caps Lock aan staat', () => {
  assert.match(ui, /getModifierState\('CapsLock'\)/);
  assert.match(ui, /\^Digit\(\\d\)\$/);
  assert.match(ui, /execCommand\('insertText', false, cijfer\)/);
});

test('wachtwoordvakken en sneltoetsen blijven ongemoeid', () => {
  const stuk = ui.slice(ui.indexOf('function typVak'), ui.indexOf('// ---------- Spatiebalk'));
  assert.ok(!/password/.test(stuk.match(/text\|search[^/]*/)[0]), 'password hoort niet bij de typvakken');
  assert.match(stuk, /e\.ctrlKey \|\| e\.altKey \|\| e\.metaKey \|\| e\.shiftKey/);
});
