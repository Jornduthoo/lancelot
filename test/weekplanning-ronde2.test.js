// De weekplanning via de connector, ronde 2 (4 dec): lange notities met regels, het lesverloop, lesuren van één dag
// aanpassen, overlap zichtbaar met een waarschuwing, een les of blok weghalen, controle na het plannen, pauzes uit het
// rooster niet dubbel, een paginanummer bij een online bordboek, en de handleiding bij een les opzoeken.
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

// Een kleine pdf met één regel tekst per pagina (Helvetica), om de handleiding te doorzoeken.
function maakPdf(paginas) {
  const obj = [];
  const kids = paginas.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  obj.push('<< /Type /Catalog /Pages 2 0 R >>');
  obj.push(`<< /Type /Pages /Kids [${kids}] /Count ${paginas.length} >>`);
  obj.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (const t of paginas) {
    const stroom = `BT /F1 12 Tf 50 750 Td (${t.replace(/[()\\]/g, '')}) Tj ET`;
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${obj.length + 2} 0 R >>`);
    obj.push(`<< /Length ${stroom.length} >>\nstream\n${stroom}\nendstream`);
  }
  let uit = '%PDF-1.4\n';
  const plek = [];
  obj.forEach((o, i) => { plek.push(uit.length); uit += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = uit.length;
  uit += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${plek.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  uit += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(uit, 'latin1');
}

test('weekplanning ronde 2: verloop, lesuren aanpassen, controle, weghalen, pauzes, bordboek-pagina, handleiding', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'weekplanning-r2-'));
  fs.mkdirSync(path.join(tmp, 'kronieken', 'Rekenen', 'Blok 4'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'kronieken', 'Rekenen', 'Blok 4', 'handleiding.pdf'), maakPdf(['Inhoud van het blok', 'Les 11 Kommagetallen afronden', 'Les 12 Breuken vergelijken. Lesdoel: de leerlingen vergelijken breuken.', 'Les 12 vervolg: inoefenen en differentiatie']));
  const res = run(tmp, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Lotte'] });
    tools.init({ naPlanning: () => {} });
    const roep = async (name, args, schrijven = true) => {
      const r = await connector.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { sleutel: { naam: 'Claude' }, schrijven });
      if (r.error) throw new Error(r.error.message);
      return { fout: r.result.isError, data: r.result.isError ? r.result.content[0].text : r.result.structuredContent };
    };
    const out = {};
    const W = '2026-W50';
    // 1. Notitie met regels en een lesverloop.
    out.lp = (await roep('les_plannen', { week: W, plek: '1-0', les: { vak: 'Rekenen', titel: 'Breuken', map: 'Rekenen/Blok 4', nr: 12,
      notitie: 'Stap 1: instap\\n- blokjes\\n- bord\\n\\nStap 2: uitleg', verloop: [{ titel: 'Instap', minuten: 10, tekst: 'Kring' }, { titel: 'Inoefenen', minuten: 25 }, 'Afsluiten'] } })).data;
    // 6. Een speeltijd die het rooster al heeft: geweigerd. Met dubbel_mag wel.
    out.pz = await roep('les_plannen', { week: W, plek: '1-t', les: { titel: 'Speeltijd', van: '10:10', tot: '10:25' } });
    out.pzDag = await roep('dag_plannen', { dag: 1, week: W, lessen: [{ titel: 'Middagpauze', van: '12:05', tot: '13:15' }] });
    // 3 en 5. Een blok dat overlapt met een lesuur en een blok zonder einduur: blijven staan, met controle.
    out.ov = (await roep('les_plannen', { week: W, plek: '1-t', les: { titel: 'Zwembeurt', van: '10:40', tot: '11:30' } })).data;
    out.zt = (await roep('les_plannen', { week: W, plek: '1-t', les: { titel: 'Sint', van: '14:00' } })).data;
    out.wp = (await roep('weekplanning', { week: W })).data.dagen[0];
    out.vandaag = dagplan.dag(new Date(2026, 11, 7, 9, 0));
    // 4. Een veld leegmaken en een blok weghalen (vorige versie blijft).
    out.wis = (await roep('les_plannen', { week: W, plek: '1-0', les: {}, velden_wissen: ['notitie'] })).data;
    out.wisF = await roep('les_plannen', { week: W, plek: '1-0', les: {}, velden_wissen: ['bestaatniet'] });
    out.weg = (await roep('les_weghalen', { week: W, plek: out.zt.plek })).data;
    out.wegLes = (await roep('les_plannen', { week: W, plek: '1-3', les: { titel: 'Dictee' } })).data;
    out.weg2 = (await roep('les_weghalen', { week: W, plek: '1-3' })).data;
    out.wegF = await roep('les_weghalen', { week: W, plek: '1-5' });
    out.naWeg = zonnewijzer.week(W);
    // 2. Lesuren van één dag: lesuur 1 inkorten, lesuur 2 weglaten (met een les erop), een blok na lesuur 3 volgt mee.
    await roep('les_plannen', { week: W, plek: '1-2', les: { titel: 'WO uitstap' } });
    await roep('les_plannen', { week: W, plek: '1-t', les: { titel: 'Toets', na: '1-3' } });
    out.lu = (await roep('lesuren_aanpassen', { dag: '2026-12-07', wijzigingen: [{ plek: '1-1', tot: '09:50' }, { plek: '1-2', weg: true }, { pauze: '10:10', van: '09:50', tot: '10:05' }], nieuw: [{ van: '10:05', tot: '10:25', vak: 'Lezen' }] })).data;
    out.luWeek = zonnewijzer.week(W);
    out.luF = await roep('lesuren_aanpassen', { dag: '2026-12-07', nieuw: [{ van: '08:00', tot: '08:45', vak: 'Te vroeg' }] });
    out.luF2 = await roep('lesuren_aanpassen', { dag: '2026-12-07', wijzigingen: [{ plek: '1-9', weg: true }] });
    // 7. Een online bordboek met een paginanummer.
    const kronieken = require('./src/kronieken');
    kronieken.nieuweMap('Rekenen/Blok 4');
    const { id } = kronieken.voegLinkToe({ map: 'Rekenen', naam: 'Bingel Rekensprong', url: 'https://bordboeken.bingel.be/rekensprong' });
    out.bk = (await roep('bordboek_koppelen', { map: 'Rekenen/Blok 4', les: 12, boek: 'online:' + id, url: 'https://bordboeken.bingel.be/rekensprong#p39', pagina: 39 })).data;
    out.bb = (await roep('les_plannen', { week: W, plek: '1-0', les: { bordboek: { url: 'https://bingel.be/x', naam: 'Talent', pagina: 41 } } })).data;
    // 8. De handleiding: op een plek in de planning (map + lesnummer), en verder lezen.
    out.hl = (await roep('handleiding', { week: W, plek: '1-0' })).data;
    out.hlZoek = (await roep('handleiding', { zoek: 'kommagetallen afronden' })).data;
    out.hlVerder = (await roep('handleiding', { boek: 'Rekenen/Blok 4/handleiding.pdf', pagina: 3, aantal: 2 })).data;
    out.hlF = await roep('handleiding', {});
    out.hlZet = (await roep('les_plannen', { week: W, plek: '1-0', les: { handleiding: { boek: 'Rekenen/Blok 4/handleiding.pdf', pagina: 3 } } })).data;
    out.knoppen = dagplan.dag(new Date(2026, 11, 7, 9, 0)).items[0].knoppen;
    out.log = connector.logboek(60).map(r => r.actie);
    return out;
  `);
  // 1
  assert.equal(res.lp.les.notitie, 'Stap 1: instap\n- blokjes\n- bord\n\nStap 2: uitleg');
  assert.deepEqual(res.lp.les.verloop, [{ titel: 'Instap', minuten: 10, tekst: 'Kring' }, { titel: 'Inoefenen', minuten: 25 }, { titel: 'Afsluiten' }]);
  // 6
  assert.equal(res.pz.fout, true);
  assert.match(res.pz.data, /staat al in het rooster als pauze \(10:10–10:25\)/);
  assert.equal(res.pzDag.fout, true);
  // 3 en 5
  assert.equal(res.ov.tussendoor, true);
  assert.ok(res.ov.controle.some(c => /Zwembeurt.*overlapt met lesuur 1-2/.test(c)), res.ov.controle.join(' | '));
  assert.ok(res.zt.controle.some(c => /Sint.*geen einduur/.test(c)));
  assert.ok(res.wp.controle.length >= 2);
  assert.deepEqual(res.wp.pauzes, ['10:10–10:25', '12:05–13:15', '14:55–15:10']);
  assert.ok(res.wp.lesuren.some(u => u.les && u.les.titel === 'Zwembeurt'));
  const zwem = res.vandaag.items.find(x => x.titel === 'Zwembeurt');
  assert.ok(zwem && zwem.let_op.length, 'het overlappende blok blijft zichtbaar met een waarschuwing');
  // 4
  assert.equal(res.wis.les.notitie, '');
  assert.equal(res.wis.les.titel, 'Breuken');
  assert.equal(res.wisF.fout, true);
  assert.equal(res.weg.tussendoor, true);
  assert.equal(res.weg.weggehaald, 'Sint');
  assert.match(res.weg.melding, /dag_terugzetten/);
  assert.equal(res.weg2.weggehaald, 'Dictee');
  assert.equal(res.wegF.fout, true);
  assert.equal(res.naWeg.lessen['1-3'], undefined);
  assert.equal(Object.values(res.naWeg.tussen).some(t => t.titel === 'Sint'), false);
  // 2
  assert.equal(res.lu.les_van_weggelaten_lesuur[0].les.titel, 'WO uitstap');
  const uren = res.luWeek.dagen[1];
  assert.deepEqual(uren.slice(0, 5).map(u => `${u.van}-${u.tot} ${u.soort}`), ['08:30-09:20 les', '09:20-09:50 les', '09:50-10:05 pauze', '10:05-10:25 les', '11:15-12:05 les']);
  // De toets "na" het oude lesuur 3 (11:15) volgt mee: dat is nu lesuur 3 (het nieuwe Lezen-uur is 2).
  const toets = Object.values(res.luWeek.tussen).find(t => t.titel === 'Toets');
  assert.equal(toets.na, '1-3');
  assert.equal(res.luWeek.lessen['1-0'].titel, 'Breuken');
  assert.equal(res.luF.fout, true);
  assert.match(res.luF.data, /overlappen/);
  assert.equal(res.luF2.fout, true);
  assert.match(res.luF2.data, /bestaat niet/);
  // 7
  assert.equal(res.bk.links[0].pagina, 39);
  assert.equal(res.bb.les.bordboek.pagina, 41);
  // 8
  assert.equal(res.hl.gevonden[0].pagina, 3);
  assert.equal(res.hl.gevonden[0].boek, 'Rekenen/Blok 4/handleiding.pdf');
  assert.match(res.hl.gevonden[0].tekst, /Lesdoel/);
  assert.match(res.hl.gevonden[0].open_op_bord, /pagina=3/);
  assert.equal(res.hlZoek.gevonden[0].pagina, 2);
  assert.deepEqual(res.hlVerder.inhoud.map(x => x.pagina), [3, 4]);
  assert.equal(res.hlF.fout, true);
  assert.deepEqual(res.hlZet.les.handleiding, { boek: 'Rekenen/Blok 4/handleiding.pdf', pagina: 3 });
  assert.ok(res.knoppen.some(k => k.tekst === '📘 Handleiding · p. 3' && /pagina=3/.test(k.href)));
  assert.ok(res.knoppen.some(k => k.tekst === '🌐 Talent · p. 41'));
  assert.ok(res.knoppen.some(k => k.tekst === '🌐 Bingel Rekensprong · p. 39'));
  for (const t of ['les_weghalen', 'lesuren_aanpassen']) assert.ok(res.log.includes(t), t);
});
