'use strict';
// De connector, deel 5 (nieuwe indeling, 4 dec): les_nu (zoals Les › Live), leerling_elders en sites_geven.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const run = (data, code) => JSON.parse(execFileSync(process.execPath, ['-e', `
  (async () => {
    const klas = require('./src/klas'), connector = require('./src/connector'), tools = require('./src/connector-tools');
    const chromebooks = require('./src/chromebooks'), hulp = require('./src/hulp'), taken = require('./src/taken');
    const out = await (async () => { ${code} })();
    process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data, LANCELOT_CONNECTOR_POORT: '0' }, encoding: 'utf8' }).split('\n@@').pop());

test('les_nu, leerling_elders en sites_geven via de connector', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'connector-les-'));
  fs.mkdirSync(path.join(tmp, 'quizzes'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'quizzes', 'q.json'), JSON.stringify({ title: 'Breuken', questions: [{ question: '1/2 + 1/2?', answers: ['1', '2'], correct: 0, time: 20 }, { question: '2 + 2?', answers: ['4', '5'], correct: 0, time: 20 }] }));
  const res = run(tmp, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Lotte', 'Abdullah', 'Evania'] });
    const geopend = [];
    // De Chromebook-acties zoals server.js ze doorgeeft (hier zonder echte Chromebooks).
    tools.init({ chromebooks: () => ({ zet: w => chromebooks.zet(w), open: w => { geopend.push(w); return { ok: true }; } }) });
    const roep = async (name, args, schrijven = true) => {
      const r = await connector.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { sleutel: { naam: 'Claude' }, schrijven });
      if (r.error) throw new Error(r.error.message);
      return { fout: r.result.isError, data: r.result.isError ? r.result.content[0].text : r.result.structuredContent };
    };
    const out = {};
    taken.maak({ soort: 'quiz', file: 'q.json', namen: ['Lotte', 'Abdullah'] });
    hulp.vraag({ naam: 'abdullah', waar: 'vraag 2' });
    out.nu = (await roep('les_nu', {})).data;
    out.lezen = await roep('leerling_elders', { namen: ['Evania'], elders: true }, false);
    out.el = (await roep('leerling_elders', { namen: ['evania'], elders: true })).data;
    out.elf = await roep('leerling_elders', { namen: ['Niemand'], elders: true });
    out.nu2 = (await roep('les_nu', {})).data;
    out.st = (await roep('sites_geven', { sites: ['https://www.bingel.be/x', 'wikipedia.org'], namen: ['Lotte'] })).data;
    out.st2 = (await roep('sites_geven', { sites: 'bingel.be' })).data;
    out.stf = await roep('sites_geven', { sites: ['geen site'] });
    out.geopend = geopend;
    out.terug = (await roep('leerling_elders', { namen: ['Evania'], elders: false })).data;
    const r = await connector.rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, { sleutel: { naam: 'Claude' }, schrijven: false });
    out.lijst = r.result.tools.filter(t => ['les_nu', 'leerling_elders', 'sites_geven'].includes(t.name)).map(t => [t.name, t.annotations.readOnlyHint]);
    return out;
  `);
  assert.deepStrictEqual(res.nu.hulp.map(h => [h.plaats, h.naam, h.waar]), [[1, 'Abdullah', 'vraag 2']]);
  assert.strictEqual(res.nu.taken.length, 1);
  assert.strictEqual(res.nu.taken[0].titel, 'Breuken');
  assert.strictEqual(res.nu.taken[0].nog_niet_begonnen, 2);
  assert.deepStrictEqual(res.nu.elders, []);
  assert.strictEqual(res.nu.chromebooks.verbonden, 0);
  assert.ok(res.lezen.fout, 'alleen lezen blokkeert schrijven');
  assert.deepStrictEqual(res.el.namen, ['Evania']);
  assert.ok(res.elf.fout && /klaslijst/.test(res.elf.data));
  assert.deepStrictEqual(res.nu2.elders, ['Evania']);
  assert.deepStrictEqual(res.st.toegelaten_sites, ['bingel.be', 'wikipedia.org']);
  assert.deepStrictEqual(res.st.geen_chromebook, ['Lotte'], 'geen Chromebook verbonden: gezegd, niet stil');
  assert.deepStrictEqual(res.st2.toegevoegd, [], 'wat er al stond blijft, niets dubbel');
  assert.ok(res.stf.fout);
  assert.deepStrictEqual(res.geopend, []);
  assert.deepStrictEqual(res.terug.nu_elders, []);
  assert.deepStrictEqual(res.lijst, [['les_nu', true], ['leerling_elders', false], ['sites_geven', false]]);
});
