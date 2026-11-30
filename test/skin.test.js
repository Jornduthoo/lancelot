// Skins (Instellingen > Uiterlijk): een skin vervangt beelden met dezelfde naam; wat de skin niet heeft, blijft klassiek.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.LANCELOT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lancelot-skin-'));
const skin = require('../src/skin');
const PUB = path.join(__dirname, '..', 'public');

test('standaard klassiek: geen enkel beeld wordt vervangen', () => {
  assert.equal(skin.nu(), 'klassiek');
  assert.equal(skin.bestand('/img/startscherm.webp'), null);
});

test('Neonburcht vervangt zijn eigen beelden en laat de rest klassiek', () => {
  assert.ok(skin.zet('neonburcht'));
  assert.equal(skin.bestand('/img/startscherm.webp'), path.join(PUB, 'skins', 'neonburcht', 'img', 'startscherm.webp'));
  assert.equal(skin.bestand("/img/perkament.webp"), null, "wat de skin niet heeft, blijft klassiek");
  assert.equal(skin.bestand('/js/ui.js'), null);
  assert.ok(!skin.zet('bestaat-niet'));
  assert.ok(skin.zet('klassiek'));
  assert.equal(skin.bestand('/img/startscherm.webp'), null);
});

test('elk skinbeeld heeft een klassiek beeld met dezelfde naam', () => {
  for (const id of skin.SKINS.filter(s => s !== 'klassiek')) {
    for (const rel of skin.beeldenVan(id)) assert.ok(fs.existsSync(path.join(PUB, rel)), `${id}: ${rel} bestaat niet in public/img`);
  }
});
