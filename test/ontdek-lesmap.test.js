// Het rijk van Lancelot en Mijn lesmap (Jorn 2026-12-07: "en syncen die weetjes?"): de eigen weetjes en woorden gaan mee
// naar je andere pc's. Twee pc's voegden toe: alles samen. Wat de leerkracht wiste, gaat ook weg op de andere pc.
// De stand van de leerlingen (kristallen, ontdekkersboek) blijft op de pc waar ze spelen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const weetje = (v, extra = {}) => ({ onderwerp: 'Ruimte', vraag: v, opties: ['ja', 'nee', 'soms'], juist: 0, weetje: 'Echt waar.', niveau: 'page', ...extra });

test('Het rijk: weetjes en woorden samenvoegen, wissen gaat mee', () => {
  process.env.LANCELOT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ontdek-samen-'));
  const ontdek = require('../src/ontdek');
  const a = { weetjes: [{ o: 'x', v: 'Vraag A?', a: ['1', '2'], j: 0, w: '', t: 10 }], woorden: [{ w: 'burcht', b: 'kasteel', t: 5 }], weg: {} };
  const b = { weetjes: [{ o: 'x', v: 'Vraag B?', a: ['1', '2'], j: 1, w: '', t: 20 }, { o: 'x', v: 'Vraag A?', a: ['1', '2'], j: 1, w: 'nieuwer', t: 30 }], woorden: [], weg: { 'w:burcht': 6 } };
  const s = JSON.parse(ontdek.lesmapSamen(JSON.stringify(a), JSON.stringify(b)));
  ontdek.lesmapGeldig(s);
  assert.deepStrictEqual(s.weetjes.map(x => x.v), ['Vraag A?', 'Vraag B?']);
  assert.strictEqual(s.weetjes[0].w, 'nieuwer', 'per weetje wint de laatste wijziging');
  assert.deepStrictEqual(s.woorden, [], 'gewist op de andere pc');
  // Opnieuw toegevoegd na het wissen: dat is nieuwer, dus het blijft.
  const s2 = JSON.parse(ontdek.lesmapSamen(JSON.stringify({ ...a, woorden: [{ w: 'burcht', b: 'kasteel', t: 9 }] }), JSON.stringify(b)));
  assert.deepStrictEqual(s2.woorden.map(x => x.w), ['burcht']);
  assert.throws(() => ontdek.lesmapGeldig({ weetjes: 'kapot' }));
  assert.throws(() => ontdek.lesmapGeldig({ weetjes: [{ v: 1 }] }));
});

test('Mijn lesmap: weetjes van thuis (of de connector) staan op het digibord, en wissen gaat mee', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ontdek-lesmap-'));
  const bord = path.join(tmp, 'bord'), thuis = path.join(tmp, 'thuis'), map = path.join(tmp, 'lesmap');
  fs.mkdirSync(map);
  const sync = (data, code) => JSON.parse(execFileSync(process.execPath, ['-e', `
    const lesmap = require('./src/lesmap'), settings = require('./src/settings'), ontdek = require('./src/ontdek');
    settings.write({ lesmap: ${JSON.stringify(map)} });
    lesmap.init([{ kind: 'ontdek', dir: ontdek.LESMAP_DIR, perKlas: true, remote: 'rijk-van-lancelot', validate: ontdek.lesmapGeldig, merge: ontdek.lesmapSamen, altijdSamen: true }]);
    (async () => {
      ${code}
      ontdek.naarLesmap();
      const c = await lesmap.sync();
      const binnen = c.includes('ontdek') && ontdek.uitLesmap();
      process.stdout.write('\\n@@' + JSON.stringify({ eigen: ontdek.eigenView(), binnen, view: lesmap.view() }));
    })();
  `], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data }, encoding: 'utf8' }).split('\n@@').pop());
  const w = JSON.stringify;

  // Op het digibord: een leerling speelde al (die stand gaat niet mee), en een eigen weetje.
  const b1 = sync(bord, `ontdek.voegToe({ weetjes: [${w(weetje('Is de maan een planeet?'))}] });`);
  assert.strictEqual(b1.view.error, '');
  assert.deepStrictEqual(fs.readdirSync(path.join(map, 'rijk-van-lancelot')), ['eigen.json'], 'alleen de eigen inhoud in de lesmap');

  // Thuis (of via de connector): het weetje van het bord staat er, en thuis komen er een weetje en een woord bij.
  const t1 = sync(thuis, `ontdek.voegToe({ weetjes: [${w(weetje('Hoeveel poten heeft een spin?'))}], woorden: [{ woord: 'komeet', betekenis: 'een ijsbal in de ruimte' }] });`);
  assert.deepStrictEqual(t1.eigen.weetjes.map(x => x.v), ['Hoeveel poten heeft een spin?', 'Is de maan een planeet?']);

  // Terug op het bord: alles samen.
  const b2 = sync(bord, '');
  assert.ok(b2.binnen);
  assert.deepStrictEqual(b2.eigen.weetjes.map(x => x.v).sort(), ['Hoeveel poten heeft een spin?', 'Is de maan een planeet?']);
  assert.deepStrictEqual(b2.eigen.woorden.map(x => x.w), ['komeet']);

  // Op het bord gewist: thuis ook weg (en het komt niet terug).
  const i = b2.eigen.weetjes.findIndex(x => x.v === 'Is de maan een planeet?');
  sync(bord, `ontdek.wisWeetje(${i}); ontdek.zetWoorden('');`);
  const t2 = sync(thuis, '');
  assert.deepStrictEqual(t2.eigen.weetjes.map(x => x.v), ['Hoeveel poten heeft een spin?']);
  assert.deepStrictEqual(t2.eigen.woorden, []);
  const b3 = sync(bord, '');
  assert.deepStrictEqual(b3.eigen.weetjes.map(x => x.v), ['Hoeveel poten heeft een spin?']);

  // Een kapot bestand in de lesmap komt niet binnen.
  fs.writeFileSync(path.join(map, 'rijk-van-lancelot', 'eigen.json'), '{"weetjes":"kapot"}');
  const b4 = sync(bord, '');
  assert.deepStrictEqual(b4.eigen.weetjes.map(x => x.v), ['Hoeveel poten heeft een spin?']);
  fs.rmSync(tmp, { recursive: true, force: true });
});
