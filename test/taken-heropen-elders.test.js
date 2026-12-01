// Heropen (werk verder) of opnieuw beginnen vanop een andere pc dan waar de leerling werkte (fout 1 dec):
// de bureau-pc zet de vraag in het plan, het bord zet de leerling daar weer open. Zijn werk blijft staan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const run = (data, code, pcNaam) => JSON.parse(execFileSync(process.execPath, ['-e', `
  const klas = require('./src/klas'), taken = require('./src/taken'), fs = require('fs'), path = require('path');
  const out = (() => { ${code} })();
  taken.flush();
  process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data, LANCELOT_PC: pcNaam }, encoding: 'utf8' }).split('\n@@').pop());

function pc() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taken-heropen-'));
  fs.mkdirSync(path.join(tmp, 'oefenbladen'));
  fs.copyFileSync(path.join(ROOT, 'oefenbladen', 'voorbeeld-belgie.json'), path.join(tmp, 'oefenbladen', 'blad.json'));
  return tmp;
}
const kopieer = (van, naar, map, naam) => {
  fs.mkdirSync(path.join(naar, 'taken', map), { recursive: true });
  fs.copyFileSync(path.join(van, 'taken', map, naam), path.join(naar, 'taken', map, naam));
};

function klaarOpBord() {
  const bord = pc(), bureau = pc();
  const { id } = run(bord, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Prajit', 'Lotte'] });
    const id = taken.maak({ soort: 'oefenblad', file: 'blad.json', namen: ['Prajit', 'Lotte'] }).id;
    taken.open({ id, naam: 'Prajit' });
    taken.antwoord({ id, naam: 'Prajit', veld: '1.0', waarde: 'Brussel' });
    taken.inleveren({ id, naam: 'Prajit' });
    taken.naarLesmapStand('');
    return { id };
  `, 'BORD');
  kopieer(bord, bureau, 'plan', `${id}.json`);
  kopieer(bord, bureau, 'stand', `${id}@BORD.json`);
  run(bureau, `klas.write({ naam: '6A', leerjaar: 6, namen: ['Prajit', 'Lotte'] }); taken.uitLesmap();`, 'BUREAU');
  return { bord, bureau, id };
}

test('heropen op de bureau-pc: het bord zet Prajit weer open, met zijn antwoorden', () => {
  const { bord, bureau, id } = klaarOpBord();
  const r = run(bureau, `return taken.heropen({ id: '${id}', naam: 'Prajit' });`, 'BUREAU');
  assert.deepStrictEqual(r, { elders: 'BORD' });
  kopieer(bureau, bord, 'plan', `${id}.json`);
  const na = run(bord, `
    const veranderd = taken.uitLesmap();
    const d = taken.detail({ id: '${id}', naam: 'Prajit' });
    return { veranderd, status: d.status, antwoord: d.answers['1.0'] };
  `, 'BORD');
  assert.deepStrictEqual(na, { veranderd: true, status: 'bezig', antwoord: 'Brussel' });
  // Prajit levert opnieuw in: een volgende sync zet hem niet nog eens open.
  const later = run(bord, `
    taken.inleveren({ id: '${id}', naam: 'Prajit' });
    taken.uitLesmap();
    return taken.detail({ id: '${id}', naam: 'Prajit' }).status;
  `, 'BORD');
  assert.strictEqual(later, 'klaar');
});

test('opnieuw beginnen op de bureau-pc: het bord geeft Prajit een leeg blad', () => {
  const { bord, bureau, id } = klaarOpBord();
  run(bureau, `taken.heropen({ id: '${id}', naam: 'Prajit', opnieuw: true });`, 'BUREAU');
  kopieer(bureau, bord, 'plan', `${id}.json`);
  const na = run(bord, `taken.uitLesmap(); const d = taken.detail({ id: '${id}', naam: 'Prajit' }); return { status: d.status, antwoorden: Object.keys(d.answers).length };`, 'BORD');
  assert.deepStrictEqual(na, { status: 'nieuw', antwoorden: 0 });
});

test('het plan van het bord overschrijft de vraag niet (een oud plan zonder heropen komt binnen)', () => {
  const { bord, bureau, id } = klaarOpBord();
  const oud = fs.readFileSync(path.join(bureau, 'taken', 'plan', `${id}.json`));
  run(bureau, `taken.heropen({ id: '${id}', naam: 'Prajit' });`, 'BUREAU');
  fs.writeFileSync(path.join(bureau, 'taken', 'plan', `${id}.json`), oud);
  run(bureau, `taken.uitLesmap();`, 'BUREAU');
  kopieer(bureau, bord, 'plan', `${id}.json`);
  const st = run(bord, `taken.uitLesmap(); return taken.detail({ id: '${id}', naam: 'Prajit' }).status;`, 'BORD');
  assert.strictEqual(st, 'bezig');
});
