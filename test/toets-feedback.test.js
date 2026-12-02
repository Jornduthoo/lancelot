// Feedback van een toets als taak (wens 2 dec): bij_inleveren (standaard via de connector), direct (na elke vraag
// nakijken, daarna ligt het antwoord vast) of later. Ook volledig scherm, op slot en voorlezen meteen bij het geven.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const run = (data, code) => JSON.parse(execFileSync(process.execPath, ['-e', `
  (async () => {
    const klas = require('./src/klas'), taken = require('./src/taken'), connector = require('./src/connector');
    const out = await (async () => { ${code} })();
    taken.flush();
    process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data, LANCELOT_CONNECTOR_POORT: '0' }, encoding: 'utf8' }).split('\n@@').pop());

const TOETS = { title: 'Toets feedback', vragen: [{ type: 'kort', vraag: '12 × 12?', antwoord: '144' }, { type: 'kort', vraag: '3 × 3?', antwoord: '9' }] };

test('connector: feedback bij_inleveren standaard, direct en later; scherm, slot en voorlezen bij het geven', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toets-feedback-'));
  fs.mkdirSync(path.join(tmp, 'proeven'));
  fs.writeFileSync(path.join(tmp, 'proeven', 'toets.json'), JSON.stringify(TOETS));
  const r = run(tmp, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Lotte', 'Mats', 'Noor', 'Ella'] });
    const w = { sleutel: { naam: 'Claude' }, schrijven: true };
    const roep = async (name, args) => {
      const r = await connector.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, w);
      if (r.error) throw new Error(r.error.message);
      return r.result.isError ? { fout: r.result.content[0].text } : r.result.structuredContent;
    };
    const std = await roep('taak_geven', { file: 'toets.json', namen: ['Lotte'] });
    const direct = await roep('taak_geven', { file: 'toets.json', namen: ['Mats'], feedback: 'direct', volledig_scherm: true, op_slot: true, voorlezen: 'aan' });
    const later = await roep('taak_geven', { file: 'toets.json', namen: ['Noor'], feedback: 'later', volledig_scherm: false, voorlezen: 'uit' });
    const fout = await roep('taak_geven', { file: 'toets.json', namen: ['Ella'], op_slot: true, volledig_scherm: false });
    // Direct: nakijken legt het antwoord vast en toont de punten.
    const v = taken.open({ id: direct.taak_id, naam: 'Mats' });
    const q = v.view.pages[0];
    taken.toetsAntwoord({ id: direct.taak_id, naam: 'Mats', vraag: q.id, waarde: q.vraag.includes('12') ? '144' : '9' });
    const nk = taken.toetsNakijken({ id: direct.taak_id, naam: 'Mats', vragen: [q.id] });
    let vast = '';
    try { taken.toetsAntwoord({ id: direct.taak_id, naam: 'Mats', vraag: q.id, waarde: '1' }); } catch (e) { vast = e.message; }
    const v2 = taken.open({ id: direct.taak_id, naam: 'Mats' });
    let nietDirect = '';
    try { taken.toetsNakijken({ id: std.taak_id, naam: 'Lotte', vragen: [q.id] }); } catch (e) { nietDirect = e.message; }
    // Later -> bij inleveren: de punten alsnog tonen; volledig scherm achteraf uit zet ook het slot uit.
    const naLater = await roep('taak_keuzes', { taak_id: later.taak_id, feedback: 'bij_inleveren' });
    const schermUit = await roep('taak_keuzes', { taak_id: direct.taak_id, volledig_scherm: false });
    const plan = JSON.parse(require('fs').readFileSync(require('path').join(taken.PLAN, direct.taak_id + '.json'), 'utf8'));
    return { std: std.keuzes, direct: direct.keuzes, later: later.keuzes, fout: fout.keuzes, nk: nk.nagekeken[q.id], vast, v2: [v2.direct, v2.nagekeken[q.id]], nietDirect, naLater: naLater.keuzes.feedback, schermUit: [schermUit.keuzes.beveiligd, schermUit.keuzes.slot], plan: plan.direct };
  `);
  assert.equal(r.std.feedback, 'bij_inleveren');
  assert.equal(r.std.uitslag, true);
  assert.equal(r.std.direct, false);
  assert.deepStrictEqual([r.direct.feedback, r.direct.beveiligd, r.direct.slot, r.direct.voorlees], ['direct', true, true, 'iedereen']);
  assert.deepStrictEqual([r.later.feedback, r.later.uitslag, r.later.beveiligd, r.later.voorlees], ['later', false, false, 'uit']);
  assert.deepStrictEqual([r.fout.slot, r.fout.beveiligd], [true, true], 'op slot zet volledig scherm mee aan');
  assert.deepStrictEqual(r.nk, [1, 1]);
  assert.match(r.vast, /al nagekeken/);
  assert.deepStrictEqual(r.v2, [true, [1, 1]]);
  assert.match(r.nietDirect, /later/);
  assert.equal(r.naLater, 'bij_inleveren');
  assert.deepStrictEqual(r.schermUit, [false, false]);
  assert.equal(r.plan, true);
});
