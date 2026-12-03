// Chromebooks met de LANcelot-extensie (src/chromebooks.js): wie is wie, op het bord, geschiedenis, vastzetten.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const run = (data, code) => JSON.parse(execFileSync(process.execPath, ['-e', `
  const klas = require('./src/klas'), cb = require('./src/chromebooks');
  const out = (() => { ${code} })();
  process.stdout.write('\\n@@' + JSON.stringify(out === undefined ? null : out));
`], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: data }, encoding: 'utf8' }).split('\n@@').pop());

test('een Chromebook koppelt zich vanzelf, op het bord alleen wie elders zit en alleen als tonen aanstaat', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Emma Peeters', 'Mats', 'Noor'] });
    const tab = (id, soort, host, actief) => ({ id, soort, host, titel: host + ' titel', actief });
    // Emma: geraden uit het account. Mats: zit op die Chromebook met zijn naam in LANcelot.
    cb.meld('s1', { email: 'emma.peeters@school.be', tabs: [tab(1, 'web', 'youtube.com', true), tab(2, 'lancelot', '', false)] }, '::ffff:10.0.0.5', () => '');
    cb.meld('s2', { email: 'm.x@school.be', tabs: [tab(5, 'lancelot', '', true)] }, '10.0.0.6', ip => ip === '10.0.0.6' ? 'Mats' : '');
    const lijst = cb.toestellen().map(t => [t.naam, t.gekoppeld, t.elders, t.ip]);
    const uit = cb.bord();
    cb.zet({ tonen: true });
    const aan = cb.bord();
    cb.koppel('emma.peeters@school.be', 'emma peeters');
    const fout = f => { try { f(); return null; } catch (e) { return e.message; } };
    return { lijst, uit, aan, emma: cb.naamVan('EMMA.peeters@school.be'), vreemd: fout(() => cb.koppel('x@school.be', 'Iemand')) };
  `);
  assert.deepStrictEqual(r.lijst, [['Emma Peeters', false, true, '10.0.0.5'], ['Mats', true, false, '10.0.0.6']]);
  assert.deepStrictEqual(r.uit, []);
  assert.deepStrictEqual(r.aan.map(b => [b.naam, b.actief, b.sites]), [['Emma Peeters', 'youtube.com', ['youtube.com']]]);
  assert.deepStrictEqual(r.emma, { naam: 'Emma Peeters', gekoppeld: true, auto: false });
  assert.match(r.vreemd, /niet op de klaslijst/);
});

test('de surfgeschiedenis: één bezoek per site, LANcelot apart, uit = niets bijhouden', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
    cb.koppel('noor@school.be', 'Noor');
    const m = (host, soort = 'web') => cb.meld('s', { email: 'noor@school.be', tabs: [{ id: 1, soort, host, titel: host, actief: true }] }, '', () => '');
    m('youtube.com'); m('youtube.com'); m('', 'lancelot'); m('bingel.be');
    cb.weg('s');
    cb.schrijfNu();
    const d = cb.dag();
    const een = cb.geschiedenis(d).bezoeken.map(b => [b.naam, b.host]);
    const filter = cb.geschiedenis(d, 'noor').bezoeken.length;
    const ander = cb.geschiedenis(d, 'mats').bezoeken.length;
    cb.zet({ geschiedenis: false });
    m('spel.io');
    cb.schrijfNu();
    const uit = cb.geschiedenis(d).bezoeken.length;
    const bestand = require('fs').existsSync(require('path').join(process.env.LANCELOT_DATA, 'chromebooks', 'geschiedenis', d + '.json'));
    cb.wisGeschiedenis();
    return { een, filter, ander, uit, bestand, dagen: cb.dagen() };
  `);
  assert.deepStrictEqual(r.een, [['Noor', 'youtube.com'], ['Noor', 'LANcelot'], ['Noor', 'bingel.be']]);
  assert.strictEqual(r.filter, 3);
  assert.strictEqual(r.ander, 0);
  assert.strictEqual(r.uit, 3);
  assert.strictEqual(r.bestand, true);
  assert.deepStrictEqual(r.dagen, []);
});

test('oude dagen gaan weg, de leerkracht wordt nooit gevolgd, vastzetten laat gestuurde links toe', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const dir = path.join(A, 'chromebooks', 'geschiedenis');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '2020-01-06.json'), '{}');
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
    const weg = cb.opruimen();
    const fout = f => { try { f(); return null; } catch (e) { return e.message; } };
    const slecht = fout(() => cb.zet({ leerkrachten: 'geen-adres' }));
    cb.zet({ leerkrachten: 'Jorn@School.be, ' });
    const lk = cb.meld('s9', { email: 'jorn@school.be', tabs: [{ id: 1, soort: 'web', host: 'x.be', actief: true }] });
    cb.zet({ vast: true });
    cb.staToe(cb.link('www.bingel.be/les').hostname);
    const vast = cb.stand({ aan: true, tekst: 'Kijk' });
    cb.zet({ vast: false });
    return { weg, slecht, lk, toestellen: cb.toestellen().length, vast, los: cb.stand().toegestaan, links: ['javascript:alert(1)', 'bingel', 'https://ok.be/x'].map(u => !!cb.link(u)) };
  `);
  assert.strictEqual(r.weg, 1);
  assert.match(r.slecht, /geen e-mailadres/);
  assert.deepStrictEqual(r.lk, { leerkracht: true });
  assert.strictEqual(r.toestellen, 0);
  assert.deepStrictEqual(r.vast, { vast: true, toegestaan: ['bingel.be'], pauze: { aan: true, tekst: 'Kijk' }, scherm: false, stijl: { slot: 'a', bord: 'a' }, slotZin: '' });
  assert.deepStrictEqual(r.los, []);
  assert.deepStrictEqual(r.links, [false, false, true]);
});

test('de extensie: geldige manifest, alle talen hebben dezelfde teksten, de server bouwt er een zip van', () => {
  const map = path.join(ROOT, 'src', 'chromebook-extensie');
  const m = JSON.parse(fs.readFileSync(path.join(map, 'manifest.json'), 'utf8'));
  assert.strictEqual(m.manifest_version, 3);
  assert.ok(m.storage && m.storage.managed_schema, 'het adres komt uit Google Admin');
  for (const f of [m.background.service_worker, m.action.default_popup, m.storage.managed_schema, ...Object.values(m.icons)]) assert.ok(fs.existsSync(path.join(map, f)), f);
  const nl = Object.keys(JSON.parse(fs.readFileSync(path.join(map, '_locales/nl/messages.json'), 'utf8'))).sort();
  for (const t of ['en', 'fr', 'es', 'de']) assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(map, `_locales/${t}/messages.json`), 'utf8'))).sort(), nl, t);
  // Elke data-t in de pagina's bestaat.
  for (const f of fs.readdirSync(map).filter(x => x.endsWith('.html'))) for (const [, k] of fs.readFileSync(path.join(map, f), 'utf8').matchAll(/data-t(?:-ph)?="([^"]+)"/g)) assert.ok(nl.includes(k), `${f}: ${k}`);
  const server = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(server, /\/chromebooks\/extensie\.zip/);
  assert.match(server, /socket\.io\.min\.js/);
});

test('van overal bedienen: een code van het bord geeft één sleutel, foute codes en loskoppelen sluiten af', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    const fout = f => { try { f(); return null; } catch (e) { return e.message; } };
    const geen = fout(() => cb.afstandKoppel('ABC123'));
    const { code } = cb.nieuweAfstandCode();
    const mis = fout(() => cb.afstandKoppel('ZZZZZZ'));
    const sleutel = cb.afstandKoppel(code.slice(0, 3).toLowerCase() + ' ' + code.slice(3), 'jorn@school.be');
    const tweeKeer = fout(() => cb.afstandKoppel(code));
    const geldig = [cb.afstandGeldig(sleutel), cb.afstandGeldig('x'.repeat(43)), cb.afstandGeldig('')];
    const view = cb.afstandView();
    // Vijf foute pogingen: de code vervalt.
    const c2 = cb.nieuweAfstandCode().code;
    for (let i = 0; i < 5; i++) fout(() => cb.afstandKoppel('ZZZZZZ'));
    const na5 = fout(() => cb.afstandKoppel(c2));
    const bestand = require('fs').readFileSync(require('path').join(process.env.LANCELOT_DATA, 'chromebooks', 'afstand.json'), 'utf8');
    cb.afstandIntrekken();
    return { geen, mis, tweeKeer, geldig, view, na5, sleutelInBestand: bestand.includes(sleutel), lang: sleutel.length, daarna: cb.afstandGeldig(sleutel) };
  `);
  assert.match(r.geen, /klopt niet/);
  assert.match(r.mis, /klopt niet/);
  assert.match(r.tweeKeer, /klopt niet/);
  assert.deepStrictEqual(r.geldig, [true, false, false]);
  assert.deepStrictEqual(r.view, { gekoppeld: 1, code: null });
  assert.match(r.na5, /klopt niet/);
  assert.strictEqual(r.sleutelInBestand, false, 'alleen een hash op schijf');
  assert.ok(r.lang >= 40);
  assert.strictEqual(r.daarna, false);
});

test('van overal bedienen: de routes vragen een sleutel en geven geen e-mailadressen', async () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  process.env.LANCELOT_DATA = A;
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}src${path.sep}`)) delete require.cache[k];
  const express = require('express');
  const http = require('http');
  const klas = require('../src/klas');
  const cb = require('../src/chromebooks');
  klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
  const app = express();
  const verstuurd = [];
  const kanaal = { emit: (...a) => verstuurd.push(a), except: () => kanaal, to: () => kanaal, on: () => {}, sockets: new Map([['s1', { id: 's1', data: { leerkracht: false }, emit: (...a) => verstuurd.push(a) }]]) };
  const io = { of: () => kanaal, to: () => kanaal };
  let p = { aan: false, tekst: '' };
  const pauze = { stand: () => p, zet: (aan, tekst) => (p = { aan, tekst }), opWijziging: () => {} };
  cb.start({ io, pauze, naamOpIp: () => '', adres: () => 'http://10.0.0.1:3000', afstandAdres: () => 'https://klas.voorbeeld.be', app, express });
  cb.koppel('noor@school.be', 'Noor');
  cb.meld('s1', { email: 'noor@school.be', tabs: [{ id: 1, soort: 'web', host: 'spel.io', titel: 'Spel', actief: true }] });
  const server = http.createServer(app).listen(0);
  const basis = `http://127.0.0.1:${server.address().port}`;
  try {
    const haal = (pad, { sleutel, body } = {}) => fetch(basis + pad, { method: body ? 'POST' : 'GET', headers: { ...(sleutel ? { Authorization: `Bearer ${sleutel}` } : {}), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
      .then(async r => ({ status: r.status, j: await r.json() }));
    assert.strictEqual((await haal('/cb-afstand/stand')).status, 401);
    const { code } = cb.nieuweAfstandCode();
    const k = await haal('/cb-afstand/koppel', { body: { code } });
    assert.strictEqual(k.j.adres, 'https://klas.voorbeeld.be');
    const s = await haal('/cb-afstand/stand', { sleutel: k.j.sleutel });
    assert.strictEqual(s.status, 200);
    assert.deepStrictEqual(s.j.toestellen.map(t => [t.naam, t.host, t.elders]), [['Noor', 'spel.io', true]]);
    assert.ok(!JSON.stringify(s.j).includes('@'), 'geen e-mailadressen');
    const v = await haal('/cb-afstand/doe', { sleutel: k.j.sleutel, body: { actie: 'zet', vast: true, leerkrachten: 'x@y.be' } });
    assert.strictEqual(v.j.instellingen.vast, true);
    assert.deepStrictEqual(cb.instellingen().leerkrachten, [], 'alleen tonen en vast');
    const kb = await haal('/cb-afstand/doe', { sleutel: k.j.sleutel, body: { actie: 'pauze', aan: true } });
    // Kijk naar het bord: alleen de Chromebooks, de pauzeknop van LANcelot (en dus het bord) blijft uit.
    assert.strictEqual(kb.j.pauze.aan, true);
    assert.strictEqual(p.aan, false);
    assert.ok(verstuurd.some(a => a[0] === 'stand' && a[1].pauze.aan === true));
    await haal('/cb-afstand/doe', { sleutel: k.j.sleutel, body: { actie: 'terug' } });
    assert.ok(verstuurd.some(a => a[0] === 'terug'));
    assert.strictEqual((await haal('/cb-afstand/doe', { sleutel: k.j.sleutel, body: { actie: 'wis' } })).status, 400);
    cb.afstandIntrekken();
    assert.strictEqual((await haal('/cb-afstand/stand', { sleutel: k.j.sleutel })).status, 401);
  } finally {
    server.close();
    cb.schrijfNu();
  }
});

test('wie elders zit, wordt niet vastgezet; toegelaten sites mogen open terwijl LANcelot vastzit', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor', 'Mats'] });
    cb.koppel('noor@school.be', 'Noor'); cb.koppel('mats@school.be', 'Mats');
    const fout = f => { try { f(); return null; } catch (e) { return e.message; } };
    cb.zet({ vast: true, sites: 'https://www.Bingel.be/les, wikipedia.org' });
    const slecht = fout(() => cb.zet({ sites: 'niets' }));
    cb.zet({ elders: { naam: 'noor', aan: true } });
    const p = { aan: true, tekst: 'Kijk' };
    const noor = cb.stand(p, 'noor@school.be'), mats = cb.stand(p, 'mats@school.be');
    const lijst = (cb.meld('a', { email: 'noor@school.be', tabs: [] }), cb.toestellen().map(t => [t.naam, t.nietHier]));
    cb.zet({ elders: { naam: 'Noor', aan: false } });
    const terug = cb.stand(p, 'noor@school.be').vast;
    const vreemd = fout(() => cb.zet({ elders: { naam: 'Iemand', aan: true } }));
    return { noor, mats, slecht, lijst, terug, vreemd, elders: cb.instellingen().elders };
  `);
  assert.deepStrictEqual(r.noor, { vast: false, toegestaan: [], pauze: { aan: false, tekst: '' }, scherm: false });
  assert.deepStrictEqual(r.mats, { vast: true, toegestaan: ['bingel.be', 'wikipedia.org'], pauze: { aan: true, tekst: 'Kijk' }, scherm: false, stijl: { slot: 'a', bord: 'a' }, slotZin: '' });
  assert.match(r.slecht, /geen site/);
  assert.deepStrictEqual(r.lijst, [['Noor', true]]);
  assert.strictEqual(r.terug, true);
  assert.match(r.vreemd, /klaslijst/);
  assert.deepStrictEqual(r.elders, []);
});

test('schermen: wie in een toets zit, een beeld alleen als de leerkracht kijkt, mijn scherm sturen naar wie bij mij zit', async () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const uit = execFileSync(process.execPath, ['-e', `
    const http = require('http'), { Server } = require('socket.io'), { io: client } = require('socket.io-client');
    const klas = require('./src/klas'), cb = require('./src/chromebooks');
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor', 'Mats'] });
    const srv = http.createServer(), io = new Server(srv);
    const pauze = { stand: () => ({ aan: false, tekst: '' }), opWijziging: () => {}, zet: () => {} };
    const s = cb.start({ io, pauze, naamOpIp: () => '', adres: () => '' });
    io.on('connection', sock => { sock.join('host'); s.leerkracht(sock); });
    const wacht = ms => new Promise(r => setTimeout(r, ms));
    srv.listen(0, async () => {
      const url = 'http://127.0.0.1:' + srv.address().port;
      const r = {};
      const toets = cb.inToets({ soort: 'lancelot', pad: '/toets' }) && cb.inToets({ soort: 'lancelot', titel: 'LANcelot · Toets' }) && !cb.inToets({ soort: 'lancelot', pad: '/proef' }) && !cb.inToets({ soort: 'web', pad: '/toets' }) && cb.inToets({ soort: 'lancelot', pad: '/', titel: 'LANcelot · Test' }) && !cb.inToets({ soort: 'lancelot', pad: '/', titel: 'LANcelot · Mijn taken' })
        && /document\.title = 'LANcelot · Toets'/.test(require('fs').readFileSync('public/js/tk-player.js', 'utf8'));
      r.toets = toets;
      const noor = client(url + '/cb'), mats = client(url + '/cb'), lk = client(url);
      const kijk = { noor: [], mats: [] }, stand = { noor: [], mats: [] };
      noor.on('kijk', k => kijk.noor.push(k.stap)); mats.on('kijk', k => kijk.mats.push(k.stap));
      noor.on('stand', x => stand.noor.push(x.scherm)); mats.on('stand', x => stand.mats.push(x.scherm));
      const beelden = [];
      lk.on('cb-beeld', b => beelden.push([b.sid === noor.id ? 'noor' : 'mats', b.beeld ? b.beeld.byteLength : 0, b.fout, b.groot]));
      await wacht(300);
      cb.koppel('noor@s.be', 'Noor'); cb.koppel('mats@s.be', 'Mats');
      noor.emit('meld', { email: 'noor@s.be', tabs: [{ id: 1, soort: 'lancelot', pad: '/toets', titel: 'x', actief: true }] });
      mats.emit('meld', { email: 'mats@s.be', tabs: [] });
      await wacht(300);
      noor.emit('beeld', Buffer.from('vroeg'));
      await wacht(200);
      r.voorKijken = beelden.length;
      r.lijstToets = cb.toestellen().map(t => [t.naam, t.toets]);
      const ack = (ev, d) => new Promise(res => lk.emit(ev, d, res));
      await ack('cb-kijk', { aan: true, groot: noor.id });
      await wacht(200);
      noor.emit('beeld', Buffer.alloc(1000)); mats.emit('beeld', { fout: 'intern' });
      await wacht(200);
      r.beelden = beelden.slice();
      await ack('cb-zet', { elders: { naam: 'Mats', aan: true } });
      await ack('cb-scherm', { aan: true });
      lk.emit('cb-scherm-beeld', Buffer.alloc(500));
      await wacht(200);
      const kijker = client(url + '/scherm');
      const gekregen = await new Promise(res => kijker.on('beeld', b => res(b.byteLength)));
      r.kijker = gekregen;
      await ack('cb-scherm', { aan: false });
      await ack('cb-kijk', { aan: false });
      await wacht(300);
      r.kijk = kijk; r.stand = stand;
      process.stdout.write('\\n@@' + JSON.stringify(r));
      process.exit(0);
    });
  `], { cwd: ROOT, env: { ...process.env, LANCELOT_DATA: A }, encoding: 'utf8', timeout: 20000 });
  const r = JSON.parse(uit.split('\n@@').pop());
  assert.strictEqual(r.toets, true);
  assert.strictEqual(r.voorKijken, 0, 'geen beeld zolang niemand kijkt');
  assert.deepStrictEqual(r.lijstToets.sort(), [['Mats', false], ['Noor', true]]);
  assert.deepStrictEqual(r.beelden.sort(), [['mats', 0, 'intern', false], ['noor', 1000, '', true]]);
  assert.strictEqual(r.kijker, 500);
  // Noor: groot (1 s), dan uit. Mats: klein, dan uit zodra hij elders zit.
  assert.deepStrictEqual(r.kijk.noor, [1000, 0]);
  assert.deepStrictEqual(r.kijk.mats, [3000, 0]);
  // Mijn scherm sturen: aan en weer uit voor Noor; Mats zit elders en krijgt het niet.
  assert.ok(r.stand.noor.includes(true) && r.stand.noor.at(-1) === false);
  assert.ok(!r.stand.mats.includes(true));
});

test('zoeken in de surfgeschiedenis: op site en titel, over alle dagen, per leerling', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const dir = path.join(A, 'chromebooks', 'geschiedenis');
  fs.mkdirSync(dir, { recursive: true });
  const t = d => new Date(d + 'T10:00').getTime();
  const vandaag = new Date(); const d1 = `${vandaag.getFullYear()}-${String(vandaag.getMonth() + 1).padStart(2, '0')}-${String(vandaag.getDate()).padStart(2, '0')}`;
  const gister = new Date(Date.now() - 864e5); const d0 = `${gister.getFullYear()}-${String(gister.getMonth() + 1).padStart(2, '0')}-${String(gister.getDate()).padStart(2, '0')}`;
  fs.writeFileSync(path.join(dir, d0 + '.json'), JSON.stringify({ 'noor@s.be': [{ van: t(d0), tot: t(d0), host: 'youtube.com', titel: 'Minecraft', naam: 'Noor' }] }));
  fs.writeFileSync(path.join(dir, d1 + '.json'), JSON.stringify({ 'mats@s.be': [{ van: t(d1), tot: t(d1), host: 'bingel.be', titel: 'Oefenen', naam: 'Mats' }, { van: t(d1) + 1, tot: t(d1) + 1, host: 'www.google.com', titel: 'youtube - Zoeken', naam: 'Mats' }] }));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor', 'Mats'] });
    return { yt: cb.zoek('https://www.YouTube').bezoeken.map(b => [b.naam, b.host]), noor: cb.zoek('youtube', 'Noor').bezoeken.length, kort: cb.zoek('y').bezoeken.length, niets: cb.zoek('tiktok').bezoeken.length };
  `);
  assert.deepStrictEqual(r.yt, [['Mats', 'www.google.com'], ['Noor', 'youtube.com']]);
  assert.strictEqual(r.noor, 1);
  assert.strictEqual(r.kort, 0);
  assert.strictEqual(r.niets, 0);
});

test('nooit op slot: Chrome zonder schoolaccount, de pc van LANcelot en een bureau-pc', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
    const lk = ip => ip === '192.168.1.109';
    return [
      cb.meld('a', { email: '', tabs: [] }, '10.0.0.5').leerkracht,
      cb.meld('b', { email: 'noor@s.be', tabs: [] }, '::ffff:192.168.1.109', () => '', lk).leerkracht,
      cb.meld('c', { email: 'noor@s.be', tabs: [] }, '10.0.0.6', () => '', lk).leerkracht,
      cb.toestellen().length,
    ];
  `);
  assert.deepStrictEqual(r, [true, true, false, 1]);
});

test('een Chrome met een bedieningssleutel is van de leerkracht', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
    return [cb.meld('a', { email: 'jorn@s.be', bediening: true, tabs: [] }, '10.0.0.9').leerkracht, cb.meld('b', { email: 'noor@s.be', bediening: 'ja', tabs: [] }, '10.0.0.5').leerkracht];
  `);
  assert.deepStrictEqual(r, [true, false]);
});

test('wat de leerling ziet bij vastzetten en kijk naar het bord: zes keuzes, eigen zin', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor'] });
    cb.zet({ vast: true, slotScherm: 'd', bordScherm: 'f', slotZin: 'Werk aan je taak' });
    cb.zet({ slotScherm: 'x' });
    const s = cb.stand({ aan: true, tekst: 'Lees blz. 12' }, 'noor@s.be');
    return { stijl: s.stijl, zin: s.slotZin, i: cb.instellingen().slotScherm };
  `);
  assert.deepStrictEqual(r, { stijl: { slot: 'd', bord: 'f' }, zin: 'Werk aan je taak', i: 'd' });
});

test('vrijgesteld van vastzetten: die Chromebook gaat niet op slot, de rest wel, en het blijft staan', () => {
  const A = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-'));
  const r = run(A, `
    klas.write({ naam: '6A', leerjaar: 6, namen: ['Noor', 'Mats'] });
    cb.koppel('noor@s.be', 'Noor'); cb.koppel('mats@s.be', 'Mats');
    cb.zet({ vast: true, vrij: { naam: 'noor', aan: true } });
    const noor = cb.stand({ aan: true, tekst: 'x' }, 'noor@s.be'), mats = cb.stand({ aan: false }, 'mats@s.be');
    let fout = ''; try { cb.zet({ vrij: { naam: 'Zoë', aan: true } }); } catch (e) { fout = e.message; }
    const voor = cb.instellingen().vrij.slice();
    cb.zet({ vrij: { naam: 'Noor', aan: false } });
    return { noor: [noor.vast, noor.toegestaan.length, noor.pauze.aan], mats: mats.vast, voor, na: cb.instellingen().vrij, fout: !!fout, weer: cb.stand({}, 'noor@s.be').vast };
  `);
  assert.deepStrictEqual(r, { noor: [false, 0, true], mats: true, voor: ['Noor'], na: [], fout: true, weer: true });
});
