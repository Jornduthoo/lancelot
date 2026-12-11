// Leerlingen kiezen zelf hun thema (src/leerling-thema.js): bewaard op naam op de pc, elk thema heeft zijn beelden en stijl.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.LANCELOT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lancelot-lthema-'));
const lt = require('../src/leerling-thema');
const PUB = path.join(__dirname, '..', 'public');

test('een thema wordt op naam bewaard, ook na hoofdletters of spaties', () => {
  assert.equal(lt.get('Mila'), '');
  assert.ok(lt.set('Mila', 'pixel'));
  assert.equal(lt.get(' mila '), 'pixel');
  assert.ok(!lt.set('Mila', 'pixel'), 'niets veranderd');
  assert.ok(!lt.set('Mila', 'bestaat-niet'));
  assert.equal(lt.get('Mila'), 'pixel');
  assert.ok(lt.set('Mila', ''), 'terug naar het bord');
  assert.equal(lt.get('Mila'), '');
  assert.ok(!lt.set('', 'pixel'), 'zonder naam niets');
});

test('het bestand staat bij de gegevens van de klas (back-up, verhuis)', () => {
  lt.set('Noor', 'ruimte');
  const f = path.join(process.env.LANCELOT_DATA, 'leerling-themas.json');
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).noor, 'ruimte');
  assert.ok(require('../src/gegevens').ITEMS.includes('leerling-themas.json'));
});

test('elk thema heeft achtergrond, mascotte, kaart, stijl en een plaats in de kiezer', () => {
  const css = fs.readFileSync(path.join(PUB, 'leerling-thema.css'), 'utf8');
  const js = fs.readFileSync(path.join(PUB, 'js', 'leerling-thema.js'), 'utf8');
  for (const t of lt.THEMAS) {
    for (const f of ['achter.webp', 'mascotte.webp', 'kaart.webp']) assert.ok(fs.existsSync(path.join(PUB, 'leerling-themas', t, f)), `${t}/${f}`);
    assert.ok(css.includes(`html[data-lthema="${t}"] {`), `${t}: kleuren in leerling-thema.css`);
    assert.ok(js.includes(`id: '${t}'`), `${t}: in de kiezer`);
  }
});

test('het bord krijgt nooit een leerlingthema: enkel pagina\'s voor leerlingen', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /if \(!isLeerkracht\(req\) && [^\n]*leerlingVersie\(p[,)]/);
});

// Jorn 10 dec: met skin Vanilla laadde een leerling met een eigen thema zich eindeloos opnieuw, want het thema haalt
// data-skin weg en ui.js zag dan 'klassiek' als skin. De skin van het bord blijft daarom in data-bordskin.
test('eigen thema laat het leerlingscherm niet eindeloos herladen', () => {
  const fs = require('fs');
  const path = require('path');
  const lees = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(lees('server.js'), /h\.dataset\.bordskin=h\.dataset\.skin\|\|'';delete h\.dataset\.skin/);
  assert.match(lees('public/js/leerling-thema.js'), /html\.dataset\.bordskin = skin/);
  assert.match(lees('public/js/ui.js'), /socket\.on\('skin', id => \{ if \(id && id !== bordSkin\(\)\)/);
});

// Jorn 11 dec (foto Neonkust met skin Vanilla op het bord): de getekende beelden van de bord-skin vloekten met het thema.
// Een leerling met een eigen thema (cookie lthema=1) krijgt de klassieke beelden, met ?lt=1 zodat de browser niets mengt.
test('eigen thema krijgt de klassieke beelden, niet die van de bord-skin', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /if \(eigenThema\(req\)\) return next\(\);\n\s*let rel;\n\s*try \{ rel = '\/img'/);
  assert.match(server, /function eigenThema\(req\) \{\n\s*return [^\n]*lthema=1[^\n]*!isLeerkracht\(req\)/);
  assert.match(server, /lt=1"`\);/);
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'leerling-thema.js'), 'utf8');
  assert.match(js, /cookie\(t\);\n\s*zet\(t\);/);
});

test("thema's verdienen: seizoensthema open voor iedereen, andere vanaf genoeg Eer", () => {
  const dec = new Date(2026, 11, 11);
  assert.equal(lt.seizoen(dec), 'winter');
  assert.equal(lt.seizoen(new Date(2027, 2, 1)), 'lente');
  assert.equal(lt.seizoen(new Date(2027, 6, 1)), 'zomer');
  assert.equal(lt.seizoen(new Date(2027, 9, 1)), 'herfst');
  assert.equal(lt.vanaf('winter', 0, dec), 0);
  assert.equal(lt.vanaf('drakenvulkaan', 0, dec), 0);
  assert.ok(lt.vanaf('zomer', 0, dec) > 0);
  assert.equal(lt.vanaf('zomer', 10000, dec), 0);
  const s = lt.slot(0, dec);
  assert.ok(!('winter' in s) && 'neonkust' in s && 'sterrensaga' in s);
  for (const t of Object.keys(lt.VERDIENEN)) assert.ok(lt.THEMAS.includes(t), t);
});
