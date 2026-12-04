// De weekplanning via de connector (wens 4 dec): meerdere onderdelen op één plek, meerdere links per les,
// blokken tussendoor, een hele dag in één keer (en terugzetten), een quiz of toets aan een les hangen,
// en het blok Vandaag dat de dag met knoppen toont. Oude lessen en weken blijven precies zoals ze waren.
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
    const zonnewijzer = require('./src/zonnewijzer'), dagplan = require('./src/dagplan');
    const out = await (async () => { ${code} })();
    process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data, LANCELOT_CONNECTOR_POORT: '0' }, encoding: 'utf8' }).split('\n@@').pop());

test('een hele dag plannen met onderdelen, links, tussendoor, quiz en toets, en terugzetten', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'weekplanning-dag-'));
  // Een oude week zoals ze vóór 4 dec bewaard werd: moet onveranderd gelezen worden.
  fs.mkdirSync(path.join(tmp, 'zonnewijzer'), { recursive: true });
  const oud = { week: '2026-W50', rooster: '', lessen: { '1-0': { vak: 'Rekenen', titel: 'Breuken', map: '', nr: 0, doelen: [], doel: 'Ik vergelijk', criteria: ['Ik kan'], af: [0], notitie: 'Zie https://example.org/blad.', oefen: [] } }, dagen: {}, vrij: {} };
  fs.writeFileSync(path.join(tmp, 'zonnewijzer', 'week-2026-W50.json'), JSON.stringify(oud));
  const res = run(tmp, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Lotte', 'Bram'] });
    tools.init({ naPlanning: () => {} });
    const roep = async (name, args, schrijven = true) => {
      const r = await connector.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { sleutel: { naam: 'Claude' }, schrijven });
      if (r.error) throw new Error(r.error.message);
      return { fout: r.result.isError, data: r.result.isError ? r.result.content[0].text : r.result.structuredContent };
    };
    const quizzes = require('./src/quizzes'), proeven = require('./src/proeven');
    const quiz = quizzes.save({ title: 'Woordenschat week 49', questions: [{ question: 'Wat is een kompas?', answers: ['iets', 'niets'], correct: 0 }] });
    const toets = proeven.save({ title: 'Toets breuken', vragen: [{ type: 'kort', vraag: '1/2 + 1/4 = ?', antwoord: '3/4', punten: 1 }] }, null);
    const out = { quiz, toets };
    out.oudWeek = zonnewijzer.week('2026-W50').lessen['1-0'];
    out.oudVandaag = (await roep('weekplanning', { week: '2026-W50' })).data.dagen[0].lesuren[0];
    // Maandag 7 december 2026: een kort ochtendblok met vier onderdelen, speeltijd en een toets meteen na lesuur 1.
    out.dp = await roep('dag_plannen', { dag: '2026-12-07', lessen: [
      { plek: '1-0', vak: 'Onthaal', titel: 'Ochtendblok', onderdelen: [
        { titel: 'Karrewiet', minuten: 10, links: [{ url: 'https://www.vrt.be/vrtnu/a-z/karrewiet/', naam: 'Aflevering' }, 'https://www.karrewiet.be'] },
        { titel: 'Quiz', oefen: [{ soort: 'quiz', file: quiz, vorm: 'toernooi' }] },
        { titel: 'Woordenschat', notitie: 'Lijst op https://quizlet.com/abc.' },
      ] },
      { plek: '1-1', vak: 'Rekenen', titel: 'Breuken', links: [{ url: 'https://classroom.google.com/c/1', naam: 'Classroom' }], oefen: [{ soort: 'quiz', file: quiz, vorm: 'duel' }] },
      { titel: 'Speeltijd', van: '10:10', tot: '10:25', dubbel_mag: true },
      { titel: 'Toets breuken', na: '1-1', oefen: [{ soort: 'toets', file: toets }] },
    ] });
    out.wp = (await roep('weekplanning', { week: '2026-W50' })).data.dagen[0];
    // Fouten: niets wordt bewaard (alles of niets).
    out.f1 = await roep('dag_plannen', { dag: '2026-12-07', lessen: [{ plek: '1-0', titel: 'Kapot' }, { plek: '1-1', oefen: [{ soort: 'quiz', file: 'bestaat-niet.json' }] }] });
    out.f2 = await roep('dag_plannen', { dag: '2026-12-07', lessen: [{ plek: '1-40', titel: 'Te laat' }] });
    out.f3 = await roep('dag_plannen', { dag: '2026-12-05', lessen: [{ plek: '6-0', titel: 'Zaterdag' }] });
    out.f4 = await roep('dag_plannen', { dag: 1, week: '2026-W50', lessen: [{ plek: '1-0', links: ['javascript:alert(1)'] }] });
    out.f5 = await roep('dag_plannen', { dag: 1, week: '2026-W50', lessen: [{ plek: '1-0', oefen: [{ soort: 'quiz', file: quiz, vorm: 'bestaatniet' }] }] });
    out.naFout = zonnewijzer.week('2026-W50').lessen['1-0'].titel;
    out.lezen = await roep('dag_plannen', { dag: 1, week: '2026-W50', lessen: [{ plek: '1-0', titel: 'x' }] }, false);
    // Aanvullen: enkel de notitie verandert, de onderdelen blijven.
    out.aan = (await roep('dag_plannen', { dag: 1, week: '2026-W50', lessen: [{ plek: '1-0', notitie: 'Vergeet de krant niet' }] })).data;
    // Eén blok tussendoor via les_plannen, en een bestaand blok aanvullen.
    out.lpT = (await roep('les_plannen', { week: '2026-W50', plek: '1-t', les: { titel: 'Bezoek van de Sint', van: '13:15', tot: '13:45' } })).data;
    out.lpT2 = (await roep('les_plannen', { week: '2026-W50', plek: out.lpT.plek, les: { notitie: 'Mijter klaarleggen' } })).data;
    out.lpTf = await roep('les_plannen', { week: '2026-W50', plek: '1-t9', les: { titel: 'Bestaat niet' } });
    // Vandaag op het startscherm (maandag 7 dec, 9 uur).
    out.vandaag = dagplan.dag(new Date(2026, 11, 7, 9, 0));
    out.weekend = dagplan.dag(new Date(2026, 11, 6, 9, 0));
    out.leegDag = dagplan.dag(new Date(2026, 11, 8, 9, 0));
    // Vervangen: alles van die dag weg, enkel de nieuwe les blijft. Dan terugzetten.
    out.verv = (await roep('dag_plannen', { dag: '2026-12-07', vervang: true, lessen: [{ plek: '1-0', titel: 'Alleen dit' }] })).data;
    out.versies = (await roep('dag_versies', { dag: '2026-12-07' })).data;
    const vorige = out.versies.versies[0].versie;
    out.terug = (await roep('dag_terugzetten', { dag: '2026-12-07', versie: vorige })).data;
    out.naTerug = zonnewijzer.week('2026-W50');
    out.versies2 = (await roep('dag_versies', { dag: 1, week: '2026-W50' })).data;
    out.terugF = await roep('dag_terugzetten', { dag: 1, week: '2026-W50', versie: 'bestaat-niet' });
    // De editor op het scherm stuurt de les zonder te weten wat onderdelen zijn: ze gaan niet verloren als hij ze meestuurt.
    const l = out.naTerug.lessen['1-0'];
    out.editor = zonnewijzer.zetLes({ week: '2026-W50', slot: '1-0', les: { ...l, titel: 'Ochtendblok!' } }).lessen['1-0'];
    // Een les slepen naar een ander uur (zetDagen) laat de blokken tussendoor staan.
    out.slepen = zonnewijzer.zetDagen({ week: '2026-W50', dagen: { 1: { uren: [{ van: '08:30', tot: '09:20', soort: 'les', vak: 'Onthaal' }], lessen: { 0: out.editor } } } });
    out.log = connector.logboek(40).map(r => r.actie);
    return out;
  `);
  // Oude week: gelezen zoals ze was, zonder nieuwe velden.
  assert.deepEqual(Object.keys(res.oudWeek).sort(), ['af', 'criteria', 'doel', 'doelen', 'map', 'notitie', 'nr', 'oefen', 'titel', 'vak'].sort());
  assert.equal(res.oudVandaag.les.titel, 'Breuken');
  assert.equal(res.oudVandaag.soort, undefined);

  assert.equal(res.dp.fout, false, res.dp.data);
  const dp = res.dp.data;
  assert.equal(dp.week, '2026-W50');
  assert.deepEqual(dp.gezet, ['1-0', '1-1', '1-t1', '1-t2']);
  assert.match(dp.melding, /terugzetten met "dag_terugzetten"/);
  const uren = res.wp.lesuren;
  // Volgorde: lesuur 0, lesuur 1, de toets meteen erna, dan de speeltijd op zijn tijd, dan de rest.
  assert.deepEqual(uren.slice(0, 4).map(u => u.plek), ['1-0', '1-1', '1-t2', '1-t1']);
  assert.equal(uren[2].soort, 'tussendoor');
  assert.equal(uren[2].na, '1-1');
  assert.equal(uren[3].van, '10:10');
  const ochtend = uren[0].les;
  assert.equal(ochtend.onderdelen.length, 3);
  assert.deepEqual(ochtend.onderdelen[0].links, [{ url: 'https://www.vrt.be/vrtnu/a-z/karrewiet/', naam: 'Aflevering' }, { url: 'https://www.karrewiet.be/', naam: 'karrewiet.be' }]);
  assert.equal(ochtend.onderdelen[0].minuten, 10);
  assert.deepEqual(ochtend.onderdelen[1].oefen, [{ soort: 'quiz', file: res.quiz, titel: 'Woordenschat week 49', vorm: '/host' }]);
  assert.equal(uren[1].les.oefen[0].vorm, '/duel');
  assert.deepEqual(uren[1].les.links, [{ url: 'https://classroom.google.com/c/1', naam: 'Classroom' }]);
  assert.deepEqual(uren[2].les.oefen, [{ soort: 'proef', file: res.toets, titel: 'Toets breuken', vorm: 'afnemen' }]);

  for (const f of ['f1', 'f2', 'f3', 'f4', 'f5']) assert.equal(res[f].fout, true, f);
  assert.match(res.f1.data, /bestaat niet/);
  assert.match(res.f2.data, /bestaat niet op die dag/);
  assert.match(res.f3.data, /geen schooldag/);
  assert.match(res.f4.data, /https:\/\//);
  assert.match(res.f5.data, /spel "bestaatniet" bestaat niet/);
  assert.equal(res.naFout, 'Ochtendblok');
  assert.equal(res.lezen.fout, true);

  const aan = res.aan.lesuren.find(u => u.plek === '1-0').les;
  assert.equal(aan.notitie, 'Vergeet de krant niet');
  assert.equal(aan.onderdelen.length, 3);
  assert.equal(aan.titel, 'Ochtendblok');

  assert.equal(res.lpT.tussendoor, true, JSON.stringify(res.lpT));
  assert.equal(res.lpT.plek, '1-t3');
  assert.equal(res.lpT.les.van, '13:15');
  assert.equal(res.lpT2.bijgewerkt, true);
  assert.equal(res.lpT2.les.titel, 'Bezoek van de Sint');
  assert.equal(res.lpT2.les.notitie, 'Mijter klaarleggen');
  assert.equal(res.lpTf.fout, true);

  // Vandaag: de dag met knoppen, ook de links uit de notitie en de oefeningen.
  const v = res.vandaag;
  assert.equal(v.week, '2026-W50');
  assert.equal(v.dag, 1);
  const eerste = v.items[0];
  assert.equal(eerste.titel, 'Ochtendblok');
  assert.equal(eerste.onderdelen.length, 3);
  assert.deepEqual(eerste.onderdelen[0].knoppen.map(k => k.href), ['https://www.vrt.be/vrtnu/a-z/karrewiet/', 'https://www.karrewiet.be/']);
  assert.ok(eerste.onderdelen[0].knoppen.every(k => k.extern));
  assert.equal(eerste.onderdelen[1].knoppen[0].href, `/host?quiz=${encodeURIComponent(res.quiz)}`);
  assert.equal(eerste.onderdelen[2].knoppen[0].href, 'https://quizlet.com/abc');
  const toetsItem = v.items.find(x => x.titel === 'Toets breuken');
  assert.equal(toetsItem.soort, 'tussendoor');
  assert.equal(toetsItem.knoppen[0].href, `/proef?afnemen=${encodeURIComponent(res.toets)}`);
  assert.equal(v.items.find(x => x.plek === '1-1').knoppen.map(k => k.href).join(' '), `https://classroom.google.com/c/1 /duel?quiz=${encodeURIComponent(res.quiz)}`);
  assert.equal(res.weekend, null);
  assert.equal(res.leegDag, null);

  // Vervangen en terugzetten.
  assert.equal(res.verv.vervangen, true);
  assert.deepEqual(res.verv.lesuren.filter(u => u.les).map(u => u.les.titel), ['Alleen dit']);
  assert.ok(res.versies.versies.length >= 3);
  assert.deepEqual(res.versies.nu, ['1-0 Alleen dit']);
  assert.ok(res.versies.versies[0].lessen.includes('1-t3 Bezoek van de Sint'));
  assert.match(res.terug.melding, /bewaard als versie/);
  assert.equal(res.naTerug.lessen['1-0'].titel, 'Ochtendblok');
  assert.equal(Object.keys(res.naTerug.tussen).length, 3);
  assert.equal(res.versies2.versies[0].lessen[0], '1-0 Alleen dit');
  assert.equal(res.terugF.fout, true);

  assert.equal(res.editor.titel, 'Ochtendblok!');
  assert.equal(res.editor.onderdelen.length, 3);
  assert.equal(Object.keys(res.slepen.tussen).length, 3);
  assert.equal(res.slepen.lessen['1-0'].onderdelen.length, 3);

  for (const t of ['dag_plannen', 'les_plannen', 'dag_terugzetten']) assert.ok(res.log.includes(t), t);
});
