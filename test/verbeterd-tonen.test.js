// Jorn 2026-12-15: de leerling ziet meteen na het inleveren zijn verbeterde toets (als de leerkracht de punten toont).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const run = (data, code) => JSON.parse(execFileSync(process.execPath, ['-e', `
  const klas = require('./src/klas'), taken = require('./src/taken'), proeven = require('./src/proeven');
  const doe = (t, naam, a, b, c) => { taken.open({ id: t.id, naam }); taken.toetsAntwoord({ id: t.id, naam, vraag: '0', waarde: a }); taken.toetsAntwoord({ id: t.id, naam, vraag: '1', waarde: b }); taken.toetsAntwoord({ id: t.id, naam, vraag: '2', waarde: c }); };
  const out = (() => { ${code} })();
  taken.flush();
  process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data }, encoding: 'utf8' }).split('\n@@').pop());

function map() {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-'));
  fs.mkdirSync(path.join(A, 'proeven'));
  fs.writeFileSync(path.join(A, 'proeven', 'toets.json'), JSON.stringify({ title: 'Toets', vragen: [
    { type: 'kort', vraag: '2+2?', antwoord: '4', punten: 2 },
    { type: 'kort', vraag: '3+3?', antwoord: '6', punten: 2 },
    { type: 'open', vraag: 'Leg uit.', model: 'Omdat het zo is.', punten: 3 },
  ] }));
  return A;
}
const KLAS = `klas.write({ naam: '6A', leerjaar: 6, namen: ['Lotte', 'Mats'] });`;

test('na het inleveren: het verbeterde blad met sleutel en punten, open vraag op ?, daarna de punten van de leerkracht', () => {
  const A = map();
  const r = run(A, `${KLAS}
    const t = taken.maak({ soort: 'proef', file: 'toets.json', namen: ['Lotte', 'Mats'], vragenVast: true, uitslag: true });
    doe(t, 'Lotte', '4', '5', 'Daarom.');
    const bezig = taken.open({ id: t.id, naam: 'Lotte' }).verbeterd;
    taken.inleveren({ id: t.id, naam: 'Lotte' });
    const na = taken.open({ id: t.id, naam: 'Lotte' }).verbeterd;
    const a = proeven.afnames().find(x => x.taak === t.id) || proeven.afnames()[0];
    proeven.cijfer({ file: a.file, naam: 'Lotte', id: '2', punten: 2 });
    const later = taken.open({ id: t.id, naam: 'Lotte' }).verbeterd;
    const mats = taken.open({ id: t.id, naam: 'Mats' }).verbeterd;
    return { bezig, na, later: later.punten, laterStand: later.stand, mats };
  `);
  assert.strictEqual(r.bezig, undefined);
  assert.deepStrictEqual(r.na.punten, { 0: [2, 2], 1: [0, 2], 2: [null, 3] });
  assert.deepStrictEqual(r.na.stand, { punten: 2, max: 7, open: 1 });
  assert.strictEqual(r.na.sleutel['1'], '6');
  assert.strictEqual(r.na.answers['1'], '5');
  assert.strictEqual(r.na.view.pages.length, 3);
  assert.deepStrictEqual(r.later['2'], [2, 3]);
  assert.deepStrictEqual(r.laterStand, { punten: 4, max: 7, open: 0 });
  assert.ok(!r.mats); // Mats leverde nog niet in
});

test('punten tonen uit: geen verbeterd blad; zet de leerkracht het achteraf aan, dan ziet de leerling het wel', () => {
  const A = map();
  const r = run(A, `${KLAS}
    const t = taken.maak({ soort: 'proef', file: 'toets.json', namen: ['Lotte'], vragenVast: true, uitslag: false });
    doe(t, 'Lotte', '4', '6', 'x');
    taken.inleveren({ id: t.id, naam: 'Lotte' });
    const uit = taken.open({ id: t.id, naam: 'Lotte' });
    taken.zetKeuzes({ id: t.id, uitslag: true });
    const aan = taken.open({ id: t.id, naam: 'Lotte' }).verbeterd;
    return { uit: [uit.verbeterd, uit.uitslag], aan: aan && aan.stand };
  `);
  assert.deepStrictEqual(r.uit, [null, null]);
  assert.deepStrictEqual(r.aan, { punten: 4, max: 7, open: 1 });
});
