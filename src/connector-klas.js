// Deel 4 van de connector (wens 26 nov: "de connector moet zowat alles kunnen"): de inhoud die de leerkracht
// klaarzet naast de toetsen en quizzen.
// - Het Runenraadsel: de woorden van de week (gaan mee met Mijn lesmap).
// - Het rijk van Lancelot (de ontdekwereld): eigen weetjes (meerkeuze-raadsels in de Sterrenwacht), eigen woorden
//   (de Woordenwachter) en wie erin mag.
// - Mijn klas: niveau per leerling (ook per vak), zorgnotities, Eer geven, de Leescheck lezen.
// - De Zonnewijzer: de weekplanning lezen en lessen plannen; sinds 4 dec ook een hele dag in één keer (dag_plannen),
//   met onderdelen, links, blokken tussendoor en gekoppelde quizzen/toetsen, en elke vorige versie terug te zetten.
//
// Zelfde afspraken als de rest van de connector: niets verwijderen (toevoegen en wijzigen, nooit wissen), schrijven
// enkel als de leerkracht het toeliet, en elke wijziging komt in het logboek van de connector.
const klas = require('./klas');
const runen = require('./runen');
const ontdek = require('./ontdek');
const notities = require('./notities');
const burchten = require('./burchten');
const lezen = require('./lezen');
const zonnewijzer = require('./zonnewijzer');
const kronieken = require('./kronieken');
const niveaus = require('./niveaus');
const dagplan = require('./dagplan');
const handleidingen = require('./handleidingen');
const quizzes = require('./quizzes');
const oefenbladen = require('./oefenbladen');
const proeven = require('./proeven');
const fs = require('fs');
const path = require('path');

// De spellen waarin een quiz kan starten (zelfde lijst als de knoppen in De Zonnewijzer).
let spelRoutes = null;
const SPELROUTES = () => spelRoutes || (spelRoutes = (() => {
  try { return new Set([...fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'lessen.js'), 'utf8').matchAll(/\['(\/[a-z-]+)', '/g)].map(m => m[1])); } catch { return new Set(['/host']); }
})());

const RUNEN_MAX = 60;

function maak(ctx) {
  const { fout } = ctx;
  const hooks = () => ctx.hooks();
  const S = (description, extra) => ({ type: 'string', description, ...extra });
  const B = description => ({ type: 'boolean', description });
  const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}), additionalProperties: false });
  const NIVEAU = S('page, schildknaap of ridder.', { enum: ['page', 'schildknaap', 'ridder'] });
  const roep = naam => { const f = hooks()[naam]; if (typeof f === 'function') f(); };

  const json = (v, wat) => {
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch { fout(`"${wat}" is geen geldige JSON.`); }
  };

  function leerling(naam) {
    const l = klas.match(naam);
    if (!l) fout(`"${naam}" staat niet op de klaslijst. Vraag de lijst op met de tool "klas".`);
    return l;
  }

  // ---------- Het Runenraadsel ----------

  const runenRegels = 'Elk woord heeft 4 tot 7 letters, zonder spaties, cijfers of koppeltekens (accenten vallen weg). 4 letters = Page, 5 = Schildknaap, 6 of 7 = Ridder. Elke dag kiest LANcelot per niveau een woord: eerst de woorden van de week, daarna de ingebouwde. Geef bij elk woord een korte betekenis (hooguit 15 woorden, zonder het woord zelf) en een voorbeeldzin: Page ziet de betekenis als hulp, en na het raadsel ziet iedereen ze. Hooguit 60 woorden.';

  function runenwoorden() {
    const l = runen.lijstView();
    return {
      aantal: l.woorden.length, max: RUNEN_MAX, doel: l.doel,
      woorden: l.woorden.map(x => ({ woord: x.w, betekenis: x.b || '', zin: x.z || '', niveau: x.niveau, ...(x.gebruikt ? { al_gespeeld: true } : {}) })),
      regels: runenRegels,
    };
  }

  const regel = x => `${x.w}${x.b || x.z ? ` = ${x.b || ''}${x.z ? ` | ${x.z}` : ''}` : ''}`;
  const zonderScheiding = v => String(v == null ? '' : v).replace(/[=|\r\n]/g, ' ').trim();

  function runenBewaren(woorden, doel) {
    const l = runen.lijstView();
    const r = runen.bewaarLijst({ text: woorden.map(regel).join('\n'), doel: doel === undefined ? l.doel : doel });
    roep('naRunen');
    return r;
  }

  function runenwoordenToevoegen({ woorden, doel } = {}) {
    const lijst = json(woorden, 'woorden');
    if (!Array.isArray(lijst) || !lijst.length) fout('Geef "woorden": een lijst zoals [{"woord":"kompas","betekenis":"...","zin":"..."}].');
    const oud = runen.lijstView().woorden.map(x => ({ w: x.w, b: x.b || '', z: x.z || '' }));
    const nieuw = [];
    const overgeslagen = [];
    const aangevuld = [];
    for (const x of lijst) {
      const ruw = typeof x === 'string' ? x : (x && (x.woord || x.w)) || '';
      const w = runen.normaal(ruw);
      const b = zonderScheiding(x && typeof x === 'object' ? x.betekenis || x.b : '').slice(0, 200);
      const z = zonderScheiding(x && typeof x === 'object' ? x.zin || x.z : '').slice(0, 200);
      if (w.length < 4 || w.length > 7 || /[\s\d-]/.test(String(ruw).trim())) { overgeslagen.push({ woord: String(ruw).slice(0, 40), reden: '4 tot 7 letters, zonder spaties, cijfers of koppeltekens' }); continue; }
      const al = oud.find(y => y.w === w) || nieuw.find(y => y.w === w);
      if (al) {
        // Een woord dat er al staat: enkel aanvullen wat nog ontbrak, nooit overschrijven (daarvoor is runenwoord_wijzigen).
        let iets = false;
        if (!al.b && b) { al.b = b; iets = true; }
        if (!al.z && z) { al.z = z; iets = true; }
        if (iets) aangevuld.push(w); else overgeslagen.push({ woord: w, reden: 'staat er al' });
        continue;
      }
      nieuw.push({ w, b, z });
    }
    if (oud.length + nieuw.length > RUNEN_MAX) fout(`Er staan al ${oud.length} woorden; samen met deze ${nieuw.length} is dat meer dan ${RUNEN_MAX}. Woorden weghalen doet de leerkracht zelf in Het Runenraadsel › Woorden van de week.`);
    if (!nieuw.length && !aangevuld.length) return { toegevoegd: 0, overgeslagen, ...runenwoorden() };
    runenBewaren([...oud, ...nieuw], doel === undefined ? undefined : String(doel));
    return { toegevoegd: nieuw.length, nieuw: nieuw.map(x => x.w), aangevuld, overgeslagen, ...runenwoorden() };
  }

  function runenwoordWijzigen({ woord, betekenis, zin, nieuw_woord } = {}) {
    const w = runen.normaal(woord);
    const oud = runen.lijstView().woorden.map(x => ({ w: x.w, b: x.b || '', z: x.z || '' }));
    const x = oud.find(y => y.w === w);
    if (!x) fout(`"${woord}" staat niet bij de woorden van de week (zie "runenwoorden").`);
    if (nieuw_woord !== undefined && nieuw_woord !== '') {
      const n = runen.normaal(nieuw_woord);
      if (n.length < 4 || n.length > 7 || /[\s\d-]/.test(String(nieuw_woord).trim())) fout('Het nieuwe woord moet 4 tot 7 letters hebben, zonder spaties, cijfers of koppeltekens.');
      if (n !== w && oud.some(y => y.w === n)) fout(`"${n}" staat er al.`);
      x.w = n;
    }
    if (betekenis !== undefined) x.b = zonderScheiding(betekenis).slice(0, 200);
    if (zin !== undefined) x.z = zonderScheiding(zin).slice(0, 200);
    runenBewaren(oud);
    return { gewijzigd: { woord: x.w, betekenis: x.b, zin: x.z }, ...runenwoorden() };
  }

  // ---------- Het rijk van Lancelot (de ontdekwereld) ----------

  function ontdekInhoud() {
    const e = ontdek.eigenView();
    return {
      toegang: ontdek.instellingen().toegang,
      toegang_uitleg: 'dicht = niemand, klaar = wie zijn taken af heeft, open = iedereen.',
      leerjaar: e.leerjaar,
      weetjes: e.weetjes.map((x, i) => ({ nr: i + 1, niveau: x.niveau || 'alle', onderwerp: x.o, vraag: x.v, opties: x.a, juist: x.j, weetje: x.w })),
      woorden: e.woorden.map(x => ({ woord: x.w, betekenis: x.b, zin: x.z, niveau: x.niveau || 'alle' })),
      runenwoorden_met_betekenis: e.weekwoorden,
      uitleg: 'Eigen weetjes komen als meerkeuzevraag in De Sterrenwacht (leerlingen krijgen ze vóór de ingebouwde), eigen woorden bij De Woordenwachter, samen met de woorden van de week van het Runenraadsel. Hooguit 300 van elk.',
    };
  }

  function weetjesToevoegen({ weetjes, woorden, leerjaar } = {}) {
    const wj = json(weetjes, 'weetjes');
    const wd = json(woorden, 'woorden');
    if ((!Array.isArray(wj) || !wj.length) && (!Array.isArray(wd) || !wd.length)) fout('Geef "weetjes" en/of "woorden" (zie de tool-uitleg voor de velden).');
    const voor = ontdek.eigenView();
    const r = ontdek.voegToe({ weetjes: Array.isArray(wj) ? wj : [], woorden: Array.isArray(wd) ? wd : [] }, leerjaar ? String(leerjaar) : '');
    const niet = { weetjes: (Array.isArray(wj) ? wj.length : 0) - r.nieuw.weetjes, woorden: (Array.isArray(wd) ? wd.length : 0) - r.nieuw.woorden };
    return {
      toegevoegd: r.nieuw,
      ...(niet.weetjes || niet.woorden ? { niet_toegevoegd: niet, waarom: 'dubbel, onvolledig (vraag, 2 tot 4 verschillende opties, juist als plaats vanaf 0) of er staan er al 300' } : {}),
      totaal: { weetjes: r.weetjes.length, woorden: r.woorden.length },
      voorheen: { weetjes: voor.weetjes.length, woorden: voor.woorden.length },
    };
  }

  function ontdekWijzigen({ soort, nr, woord, wijziging } = {}) {
    const w = json(wijziging, 'wijziging');
    if (!w || typeof w !== 'object' || Array.isArray(w)) fout('Geef "wijziging": de velden die veranderen.');
    const isWoord = soort === 'woord';
    const r = isWoord ? ontdek.wijzigWoord(woord, w) : ontdek.wijzigWeetje(Number(nr) - 1, w);
    if (r.fout === 'geen') fout(isWoord ? `Het woord "${woord}" staat niet bij de eigen woorden (zie "ontdek_inhoud").` : `Weetje ${nr} bestaat niet (er zijn er ${r.aantal}).`);
    if (r.fout === 'kapot') fout(isWoord ? 'Zo klopt het woord niet meer: een woord en een betekenis.' : 'Zo klopt het weetje niet meer: een vraag, 2 tot 4 verschillende opties en "juist" als plaats van het juiste antwoord (vanaf 0).');
    if (r.fout === 'dubbel') fout(isWoord ? 'Dat woord staat er al.' : 'Die vraag staat er al.');
    return { gewijzigd: r.nieuw, uitleg: 'Lees alles terug met "ontdek_inhoud".' };
  }

  function ontdekToegang({ toegang } = {}) {
    const r = ontdek.zetToegang(toegang);
    const h = hooks();
    if (typeof h.naOntdekToegang === 'function') h.naOntdekToegang(r.toegang);
    return { toegang: r.toegang };
  }

  // ---------- Mijn klas ----------

  function leerlingNiveau({ naam, niveau, vak } = {}) {
    const l = leerling(naam);
    const v = String(vak || '').trim();
    let vakId = '';
    if (v) {
      const g = niveaus.alle().find(x => x.id.toLowerCase() === v.toLowerCase() || String(x.naam || '').toLowerCase() === v.toLowerCase()) || { id: niveaus.groep(v) };
      if (!g.id) fout(`Het vak "${vak}" kent LANcelot niet. Vakken: ${niveaus.alle().map(x => x.naam || x.id).join(', ')}.`);
      vakId = g.id;
    }
    if (!['page', 'schildknaap', 'ridder'].includes(niveau)) fout('Geef "niveau": page, schildknaap of ridder.');
    klas.setNiveau(l.id, niveau, vakId);
    roep('naKlas');
    return { naam: l.naam, niveau, ...(vakId ? { vak: vakId } : {}) };
  }

  function zorgNotities({ naam } = {}) {
    const alle = notities.read();
    const lijst = naam ? [leerling(naam)] : klas.read().leerlingen;
    return {
      leerlingen: lijst.map(l => ({ naam: l.naam, notities: (alle[l.id] || []).slice().reverse().map(n => ({ datum: n.t, tekst: n.tekst })) }))
        .filter(x => naam || x.notities.length),
    };
  }

  function zorgNotitie({ naam, tekst } = {}) {
    const l = leerling(naam);
    const lijst = notities.add(l.id, tekst);
    return { naam: l.naam, bewaard: lijst[lijst.length - 1], aantal: lijst.length };
  }

  function eerGeven({ namen, aantal, reden } = {}) {
    if (!Array.isArray(namen) || !namen.length) fout('Geef "namen".');
    const ll = namen.map(leerling);
    const r = burchten.geef({ leerlingen: ll.map(l => l.id), n: aantal, reden });
    roep('naEer');
    return { gegeven: r.gegeven, aan: ll.map(l => l.naam), eer: Number(aantal), reden: String(reden || '').slice(0, 40) };
  }

  // Dezelfde bron als Mijn klas › Lezen op deze pc. Niets ingevuld: een duidelijke fout in plaats van lege cellen.
  function leescheck({ dagen } = {}) {
    const o = lezen.overzicht({ dagen });
    const ingevuld = o.leerlingen.reduce((n, r) => n + r.gedaan, 0);
    // Uit (wens 26 nov, punt 2): dat eerst en duidelijk zeggen, nooit een lege lijst.
    const uit = 'Leescheck staat uit (Mijn klas › Lezen, op de pc waar de connector draait). De leerlingen zien de knop Leescheck dan niet en vullen niets in. Aanzetten: Mijn klas › Lezen › Leescheck aan.';
    if (!o.aan && !ingevuld) return { aan: false, melding: uit };
    if (!ingevuld) {
      const sync = (hooks().gezondheid && hooks().gezondheid().lesmap) || {};
      fout(`Op deze pc (waar de connector draait) staat geen enkele Leescheck in de laatste ${o.dagen.length} schooldagen${o.aan ? '' : ', en de Leescheck staat hier uit'}. `
        + (sync.ingesteld
          ? 'Vullen de leerlingen hem in op een andere pc (bv. het digibord)? Dan komt het hier binnen via Mijn lesmap zodra beide pc\'s bijgewerkt zijn en gesynchroniseerd hebben (tool "sync_starten").'
          : 'Vullen de leerlingen hem in op een andere pc? Stel dan op beide pc\'s Mijn lesmap in (Instellingen › Lesmap), dan komt het hier binnen.'));
    }
    return {
      aan: o.aan, ...(o.aan ? {} : { melding: `${uit} Hieronder wat er eerder ingevuld werd.` }), dagen: o.dagen, vandaag: o.vandaag, telling: o.telling,
      // Enkel de dagen met iets in, zodat het antwoord klein blijft.
      leerlingen: o.leerlingen.map(r => ({ naam: r.naam, ...(r.opLijst ? {} : { niet_op_klaslijst: true }), gedaan: r.gedaan, gemist: r.gemist, opvallend: r.opvallend, boek: r.boek, blz: r.blz, dagen: r.cellen })),
    };
  }

  // ---------- De Zonnewijzer (weekplanning) ----------

  const WEEK = /^\d{4}-W\d{2}$/;
  const DAG = ['', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag'];
  function weekId(week) {
    if (!week) return zonnewijzer.weekVan(new Date());
    if (WEEK.test(week)) return week;
    if (/^\d{4}-\d{2}-\d{2}$/.test(week)) return zonnewijzer.weekVan(new Date(`${week}T12:00:00Z`));
    fout('Geef "week" als JJJJ-Www (bv. 2026-W48) of een dag JJJJ-MM-DD.');
  }

  // ---------- Bordboeken per les (wens 26 nov, punt 4) ----------
  // Een les (map + nummer in Mijn methodes) kan aan pagina's in boeken gekoppeld zijn: een pdf (met pagina) of een online
  // bordboek (met het adres van de juiste pagina). Zo moet een dagplan de link nooit raden.
  const { boekSleutel, linksVan } = dagplan;
  const boekVan = b => ({ boek: boekSleutel(b), naam: b.naam, soort: b.soort === 'online' ? 'online' : b.soort, map: b.map || '', ...(b.soort === 'online' ? { url: b.url } : {}) });
  // Alles van één geplande les: de link die bij de les zelf bewaard werd, en de koppelingen van Mijn methodes.
  function bordboekLinks(les, lijst) {
    const uit = les.bordboek ? [{ naam: les.bordboek.naam, soort: 'online', url: les.bordboek.url, open_op_bord: les.bordboek.url, bij_de_les: true }] : [];
    return [...uit, ...linksVan(lijst, les.map, les.nr)];
  }

  function bordboeken({ map } = {}) {
    const lijst = kronieken.lijst();
    const past = m => !map || m === map || String(m).startsWith(`${map}/`);
    const boeken = lijst.bestanden.filter(b => b.soort !== 'html' && past(b.map)).map(boekVan);
    const lessen = [];
    for (const [m, per] of Object.entries(lijst.lessen)) {
      if (!past(m)) continue;
      for (const nr of Object.keys(per).map(Number).sort((a, b) => a - b)) {
        const links = linksVan(lijst, m, nr);
        if (links.length) lessen.push({ map: m, les: nr, links });
      }
    }
    return { boeken, lessen, uitleg: 'Een link bij één geplande les: "les_plannen" met "bordboek". Een vaste link per les van een methode (Mijn methodes, map + lesnummer): "bordboek_koppelen".' };
  }

  function bordboekKoppelen({ map, les, boek, url, pagina } = {}) {
    const lijst = kronieken.lijst();
    const b = lijst.bestanden.find(x => boekSleutel(x) === String(boek || '') || (x.soort === 'online' && x.id === String(boek || '')));
    if (!b || b.soort === 'html') fout('Dat boek staat niet in Mijn methodes. Kies "boek" uit de tool "bordboeken" (bv. "online:ab12cd34ef56" of "Rekenen/Blok 4/werkschrift.pdf").');
    if (!lijst.mappen.includes(String(map || ''))) fout(`De map "${map}" bestaat niet in Mijn methodes (tool "bordboeken").`);
    if (b.soort === 'online' && url && !/^https?:\/\//i.test(String(url))) fout('"url" is het volledige adres van de pagina, beginnend met https://.');
    try {
      kronieken.koppel({ map, les, boek: boekSleutel(b), pagina, url: b.soort === 'online' ? url : undefined });
    } catch (e) { fout(e.message); }
    roep('naKronieken');
    return { map, les: Number(les), links: linksVan(kronieken.lijst(), map, Math.floor(Number(les))), melding: 'Bewaard bij deze les in Mijn methodes. Een les in De Zonnewijzer met deze map en dit lesnummer toont de knop vanzelf.' };
  }

  // Een les (of onderdeel) voor de weekplanning: de gekoppelde oefeningen nagekeken (bestaat de quiz, de toets...).
  const OEFEN_SOORT = { quiz: 'quiz', toets: 'proef', proef: 'proef', oefenblad: 'oefenblad' };
  const OEFEN_LIJST = { quiz: () => quizzes.list(), proef: () => proeven.list(), oefenblad: () => oefenbladen.list() };
  function oefenUit(lijst, waar) {
    if (lijst == null) return undefined;
    if (!Array.isArray(lijst)) fout(`${waar}: "oefen" is een lijst, bv. [{"soort":"quiz","file":"…","vorm":"toernooi"}].`);
    if (lijst.length > 6) fout(`${waar}: hooguit 6 oefeningen.`);
    return lijst.map((o, i) => {
      const soort = OEFEN_SOORT[String((o && o.soort) || '').toLowerCase()];
      if (!soort) fout(`${waar}, oefening ${i + 1}: "soort" is quiz, toets of oefenblad.`);
      const f = path.basename(String(o.file || ''));
      const item = OEFEN_LIJST[soort]().find(x => x.file === f);
      if (!item) fout(`${waar}, oefening ${i + 1}: "${o.file || ''}" bestaat niet. Kies "file" uit ${soort === 'quiz' ? '"quizzen"' : soort === 'proef' ? '"toetsen"' : '"oefenbladen"'}.`);
      let vorm = String(o.vorm || '').trim().toLowerCase();
      if (soort === 'quiz') {
        if (!vorm || vorm === 'toernooi' || vorm === 'live') vorm = '/host';
        else if (vorm !== 'taak') {
          if (!vorm.startsWith('/')) vorm = `/${vorm}`;
          if (!SPELROUTES().has(vorm)) fout(`${waar}, oefening ${i + 1}: het spel "${o.vorm}" bestaat niet. Gebruik "toernooi", "taak" of een spel zoals ${[...SPELROUTES()].slice(0, 6).join(', ')}.`);
        }
      } else if (soort === 'proef') {
        if (!vorm || vorm === 'toets') vorm = 'afnemen';
        if (!['afnemen', 'print'].includes(vorm)) fout(`${waar}, oefening ${i + 1}: een toets heeft vorm "afnemen" of "print".`);
      } else {
        if (!vorm) vorm = 'live';
        if (!['live', 'print', 'taak'].includes(vorm)) fout(`${waar}, oefening ${i + 1}: een oefenblad heeft vorm "live", "print" of "taak".`);
      }
      return { soort, file: f, titel: item.title || '', vorm };
    });
  }
  // De les zoals de connector ze krijgt: als tekst of object, met nagekeken oefeningen en links (ook in de onderdelen).
  function lesUit(les, waar) {
    const l = json(les, 'les');
    if (!l || typeof l !== 'object' || Array.isArray(l)) fout(`${waar}: geef de les als object, met minstens een titel.`);
    const uit = { ...l };
    const oefen = oefenUit(l.oefen, waar);
    if (oefen) uit.oefen = oefen; else delete uit.oefen;
    if (l.onderdelen != null) {
      if (!Array.isArray(l.onderdelen)) fout(`${waar}: "onderdelen" is een lijst.`);
      if (l.onderdelen.length > 10) fout(`${waar}: hooguit 10 onderdelen.`);
      uit.onderdelen = l.onderdelen.map((o, i) => {
        if (!o || typeof o !== 'object' || Array.isArray(o)) fout(`${waar}, onderdeel ${i + 1}: geef een object met minstens een titel.`);
        const oo = oefenUit(o.oefen, `${waar}, onderdeel ${i + 1}`);
        return oo ? { ...o, oefen: oo } : o;
      });
    }
    for (const x of [uit, ...(uit.onderdelen || [])]) {
      if (x.links != null && !Array.isArray(x.links)) fout(`${waar}: "links" is een lijst, bv. [{"url":"https://…","naam":"Karrewiet"}].`);
      if ((x.links || []).length > 8) fout(`${waar}: hooguit 8 links per les of onderdeel.`);
      for (const k of x.links || []) {
        const url = typeof k === 'string' ? k : k && k.url;
        if (!/^https?:\/\/\S+$/i.test(String(url || '').trim())) fout(`${waar}: elke link is een volledig webadres dat begint met https:// (niet "${url}").`);
      }
    }
    return uit;
  }

  // De dag uit de week: lesuren en blokken tussendoor in volgorde, met de les en de links naar het bordboek.
  function dagVan(w, d, boekLijst) {
    if (w.vrij[d]) return { dag: DAG[d], vrij: w.vrij[d] };
    // Ronde 2: wat op het bord niet goed zichtbaar is (overlap, geen einduur, dubbel met een pauze uit het rooster).
    const controle = zonnewijzer.controle(w, d);
    return {
      dag: DAG[d],
      ...(controle.length ? { controle: controle.map(c => `${c.plek}: ${c.melding}`) } : {}),
      pauzes: zonnewijzer.dagVolgorde(w, d).filter(x => x.soort === 'pauze').map(x => `${x.van}–${x.tot}${x.vak ? ` ${x.vak}` : ''}`),
      lesuren: zonnewijzer.dagVolgorde(w, d).map(x => {
        const les = x.soort === 'les' ? w.lessen[x.plek] : w.tussen[x.plek];
        const links = les ? bordboekLinks(les, boekLijst()) : [];
        if (x.soort === 'pauze') return null;
        const uur = x.soort === 'les' ? { plek: x.plek, van: x.van, tot: x.tot, vak: x.vak }
          : { plek: x.plek, soort: 'tussendoor', ...(x.van ? { van: x.van } : {}), ...(x.tot ? { tot: x.tot } : {}), ...(x.na ? { na: x.na } : {}) };
        return { ...uur, ...(les ? { les } : {}), ...(links.length ? { bordboek_links: links } : {}) };
      }).filter(Boolean),
    };
  }
  const dagControle = (id, d) => { const w = zonnewijzer.week(id); return w.vrij[d] ? [] : zonnewijzer.controle(w, d).map(c => `${c.plek}: ${c.melding}`); };
  // Velden die je bij een bestaande les leeg wil maken (ronde 2, punt 4).
  const WISBAAR = ['titel', 'vak', 'doel', 'criteria', 'doelen', 'notitie', 'links', 'onderdelen', 'oefen', 'bordboek', 'verloop', 'handleiding', 'van', 'tot', 'na', 'map', 'nr'];
  function wis(les, velden) {
    if (velden == null) return les;
    const v = Array.isArray(velden) ? velden : [velden];
    const fout1 = v.find(x => !WISBAAR.includes(x));
    if (fout1) fout(`"${fout1}" kan je niet leegmaken. Wel: ${WISBAAR.join(', ')}.`);
    const uit = { ...les };
    for (const x of v) delete uit[x];
    return uit;
  }

  function weekplanning({ week } = {}) {
    const id = weekId(week);
    const w = zonnewijzer.week(id);
    const rooster = zonnewijzer.roosterVan(w, zonnewijzer.roosters());
    let lijst = null;
    const boekLijst = () => lijst || (lijst = kronieken.lijst());
    const dagen = [1, 2, 3, 4, 5].map(d => dagVan(w, d, boekLijst));
    return { week: id, rooster: rooster.naam, dagen, uitleg: 'Een les hangt aan een plek "dag-lesuur" (1 = maandag, lesuren tellen vanaf 0, pauzes niet). Een blok tussendoor (zonder lesuur, bv. speeltijd of het bezoek van de Sint) heeft plek "dag-tN". Plannen met "les_plannen" (één plek) of "dag_plannen" (een hele dag in één keer).' };
  }

  // Een dag als "dag" (1-5) met een week, of als datum JJJJ-MM-DD (dan volgt de week vanzelf).
  function dagUit(week, dag) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(dag || ''))) {
      const t = new Date(`${dag}T12:00:00Z`);
      const d = t.getUTCDay();
      if (isNaN(t) || d === 0 || d === 6) fout(`${dag} is geen schooldag (maandag tot vrijdag).`);
      return { id: zonnewijzer.weekVan(t), d };
    }
    const d = Number(dag);
    if (!(d >= 1 && d <= 5)) fout('Geef "dag" als 1 (maandag) tot 5 (vrijdag), of als datum JJJJ-MM-DD.');
    return { id: weekId(week), d };
  }
  const zonderLeeg = l => Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined && v !== null && v !== ''));

  function lesPlannen({ week, plek, les, velden_wissen } = {}) {
    const id = weekId(week);
    const l = lesUit(les, 'les');
    let p = String(plek || '').trim();
    if (/^[1-5]-tussendoor$/.test(p)) p = `${p[0]}-t`;
    if (!/^[1-5]-(\d{1,2}|t\d{0,2})$/.test(p)) fout('Geef "plek" als "dag-lesuur", bv. "2-0" voor het eerste lesuur op dinsdag (zie "weekplanning"). Een blok tussendoor: "2-t1", of "2-t" voor een nieuw blok (met "van" of "na" in de les).');
    const tussen = p.includes('-t');
    const w0 = zonnewijzer.week(id);
    const oud = tussen ? w0.tussen[p] : w0.lessen[p];
    if (tussen && p.length > 3 && !oud) fout(`Er staat geen blok tussendoor op "${p}". Een nieuw blok: plek "${p.slice(0, 3)}".`);
    // Er staat al een les: aanvullen en wijzigen wat je meegeeft, de rest (en wat al afgevinkt is) blijft.
    const samen = wis(oud ? { ...oud, ...zonderLeeg(l) } : l, velden_wissen);
    // Ronde 2: een speeltijd of middagpauze die het rooster al heeft, niet nog eens als blok tussendoor.
    const pz = tussen && !l.dubbel_mag && zonnewijzer.pauzeDubbel(w0, Number(p[0]), samen);
    if (pz) fout(`"${samen.titel || samen.vak}" staat al in het rooster als pauze (${pz.van}–${pz.tot}${pz.vak ? ` ${pz.vak}` : ''}). Zet het niet dubbel; is het echt iets anders, geef dan "dubbel_mag": true in de les.`);
    zonnewijzer.bewaarVersie(id);
    let w;
    try { w = zonnewijzer.zetLes({ week: id, slot: p, les: samen }); } catch (e) { fout(e.message); }
    const klaar = tussen ? w.plek : p;
    const nu = tussen ? w.tussen[klaar] : w.lessen[klaar];
    if (!nu) fout('Die les is leeg: geef minstens een titel, doel, succescriteria, notitie, link of onderdeel.');
    roep('naPlanning');
    const controle = dagControle(id, Number(p[0]));
    return { week: id, plek: klaar, ...(tussen ? { tussendoor: true } : {}), ...(oud ? { bijgewerkt: true } : { nieuw: true }), les: nu, ...(controle.length ? { controle } : {}) };
  }

  function dagPlannen({ week, dag, lessen, vervang } = {}) {
    const { id, d } = dagUit(week, dag);
    const lijst = json(lessen, 'lessen');
    if (!Array.isArray(lijst) || !lijst.length) fout('Geef "lessen": een lijst met per les een "plek" (lesuur, bv. "3-0") en de les; zonder plek wordt het een blok tussendoor.');
    const klaar = lijst.map((x, i) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) fout(`Les ${i + 1}: geef een object.`);
      const { plek, tussendoor, ...les } = x;
      return { ...lesUit(les, `Les ${i + 1}`), ...(plek != null ? { plek } : {}), ...(tussendoor != null ? { tussendoor } : {}) };
    });
    const versie = zonnewijzer.bewaarVersie(id);
    let r;
    try { r = zonnewijzer.zetDag({ week: id, dag: d, lessen: klaar, vervang: !!vervang }); } catch (e) { fout(e.message); }
    roep('naPlanning');
    let boeken = null;
    return {
      week: id, ...dagVan(r.weekData, d, () => boeken || (boeken = kronieken.lijst())), gezet: r.gezet,
      ...(vervang ? { vervangen: true } : {}),
      melding: versie ? `Bewaard. De vorige versie van deze week heet "${versie}": terugzetten met "dag_terugzetten".` : 'Bewaard.',
    };
  }

  function dagVersies({ week, dag } = {}) {
    const { id, d } = dagUit(week, dag);
    const kort = w => (w.vrij[d] ? [] : zonnewijzer.dagVolgorde(w, d)).filter(x => x.soort !== 'pauze').map(x => {
      const l = x.soort === 'les' ? w.lessen[x.plek] : w.tussen[x.plek];
      return l ? `${x.plek} ${l.titel || l.vak || x.vak || ''}`.trim() : null;
    }).filter(Boolean);
    const lijst = zonnewijzer.versies(id).slice(0, 30).map(v => ({ versie: v.versie, ...(v.weekData.vrij[d] ? { vrij: v.weekData.vrij[d] } : {}), lessen: kort(v.weekData) }));
    return { week: id, dag: DAG[d], nu: kort(zonnewijzer.week(id)), versies: lijst, uitleg: 'Nieuwste eerst. Een versie is de week zoals ze was vóór een wijziging via de connector. Terugzetten met "dag_terugzetten".' };
  }

  // Een les of blok weghalen (ronde 2, punt 4). Een lesuur blijft staan (enkel de les gaat eraf); een blok
  // tussendoor gaat helemaal weg. De vorige versie van de week blijft bewaard: terugzetten met "dag_terugzetten".
  function lesWeghalen({ week, plek } = {}) {
    const id = weekId(week);
    const p = String(plek || '').trim();
    if (!/^[1-5]-(\d{1,2}|t\d{1,2})$/.test(p)) fout('Geef "plek" zoals in "weekplanning": een lesuur ("2-0") of een blok tussendoor ("2-t1").');
    const w0 = zonnewijzer.week(id);
    const tussen = p.includes('-t');
    const oud = tussen ? w0.tussen[p] : w0.lessen[p];
    if (!oud) fout(`Op "${p}" staat niets in week ${id}.`);
    const versie = zonnewijzer.bewaarVersie(id);
    zonnewijzer.zetLes({ week: id, slot: p, les: null });
    roep('naPlanning');
    return { week: id, plek: p, weggehaald: oud.titel || oud.vak || p, ...(tussen ? { tussendoor: true } : {}), melding: `Weggehaald. De vorige versie van deze week heet "${versie}": terugzetten met "dag_terugzetten".` };
  }

  // De lesuren van één dag aanpassen (ronde 2, punt 2): enkel deze week, het vaste rooster blijft.
  function lesurenAanpassen({ week, dag, wijzigingen, nieuw } = {}) {
    const { id, d } = dagUit(week, dag);
    const wz = wijzigingen == null ? [] : json(wijzigingen, 'wijzigingen');
    const nw = nieuw == null ? [] : json(nieuw, 'nieuw');
    if (!Array.isArray(wz) || !Array.isArray(nw) || (!wz.length && !nw.length)) fout('Geef "wijzigingen" (bv. [{"plek":"3-2","tot":"10:40"}] of [{"plek":"3-3","weg":true}]) en/of "nieuw" (bv. [{"van":"13:15","tot":"14:05","vak":"Zwemmen"}]).');
    const versie = zonnewijzer.bewaarVersie(id);
    let r;
    try { r = zonnewijzer.pasUrenAan({ week: id, dag: d, wijzigingen: wz, nieuw: nw }); } catch (e) { fout(e.message); }
    roep('naPlanning');
    let boeken = null;
    return {
      week: id, ...dagVan(r.weekData, d, () => boeken || (boeken = kronieken.lijst())),
      ...(r.weggehaald.length ? { les_van_weggelaten_lesuur: r.weggehaald } : {}),
      melding: `Enkel deze dag is aangepast, je vaste rooster blijft. ${versie ? `De vorige versie heet "${versie}" (terugzetten met "dag_terugzetten").` : ''}${r.weggehaald.length ? ' Een weggelaten lesuur had een les: die staat in "les_van_weggelaten_lesuur", zet ze opnieuw met "les_plannen" als ze moet blijven.' : ''}`.trim(),
    };
  }

  // De handleiding bij een les zoeken (ronde 2, punt 8): op lesnummer, titel of woorden, of op een plek in de planning.
  async function handleiding({ week, plek, map, les, zoek, boek, pagina, aantal } = {}) {
    if (boek) { try { return await handleidingen.pagina({ boek, pagina, aantal }); } catch (e) { fout(e.message); } }
    let m = map;
    let nr = les;
    let z = zoek;
    if (plek) {
      const w = zonnewijzer.week(weekId(week));
      const l = String(plek).includes('-t') ? w.tussen[plek] : w.lessen[plek];
      if (!l) fout(`Op "${plek}" staat geen les.`);
      m = m || l.map;
      nr = nr || l.nr;
      z = z || [l.titel, l.vak].filter(Boolean).join(' ');
    }
    let r;
    try { r = await handleidingen.zoek({ zoek: z, map: m, les: nr }); } catch (e) { fout(e.message); }
    return { ...r, uitleg: 'Lees de tekst en vul de les aan met "les_plannen": "doel", "criteria", "verloop" (stappen met minuten) en "handleiding": {"boek": "...", "pagina": N} zodat er een knop naar de juiste pagina komt. Verder lezen: "handleiding" met "boek" en "pagina" (en "aantal"). Schrijf in eigen woorden, neem geen lange stukken letterlijk over.' };
  }

  function dagTerugzetten({ week, dag, versie } = {}) {
    const { id, d } = dagUit(week, dag);
    if (!versie) fout('Geef "versie" (zie "dag_versies").');
    let r;
    try { r = zonnewijzer.dagTerug({ week: id, dag: d, versie }); } catch (e) { fout(e.message); }
    roep('naPlanning');
    let boeken = null;
    return { week: id, ...dagVan(r.weekData, d, () => boeken || (boeken = kronieken.lijst())), teruggezet: String(versie), melding: r.versie_van_daarnet ? `Teruggezet. Wat er daarnet stond, is bewaard als versie "${r.versie_van_daarnet}".` : 'Teruggezet.' };
  }

  // ---------- De tools ----------

  const RUNENWOORDEN = { type: ['array', 'string'], items: { type: 'object' }, description: '[{"woord":"kompas","betekenis":"een toestel dat het noorden aanwijst","zin":"Met een kompas vind je de weg."}]' };
  const WEETJES = { type: ['array', 'string'], items: { type: 'object' }, description: 'Meerkeuze-weetjes: [{"niveau":"page","onderwerp":"Dieren","vraag":"Hoeveel harten heeft een octopus?","opties":["1","2","3"],"juist":2,"weetje":"Een octopus heeft drie harten en blauw bloed."}]. Page 3 keuzes, schildknaap en ridder 4; "juist" telt vanaf 0. Feitelijk juist, Belgisch-Nederlands.' };
  const OD_WOORDEN = { type: ['array', 'string'], items: { type: 'object' }, description: 'Woorden voor De Woordenwachter: [{"niveau":"page","woord":"oogst","betekenis":"...","zin":"..."}].' };
  const LES = { type: ['object', 'string'], description: '{"vak":"Rekenen","titel":"Breuken vergelijken","nr":12,"doel":"Ik kan ...","criteria":["Ik ...","Ik ..."],"notitie":"...","doelen":["1.5.GL6.3"],"bordboek":{"url":"https://…","naam":"Bingel · Talent 6 blz. 39"},"links":[{"url":"https://…","naam":"Quizlet"}],"oefen":[{"soort":"quiz","file":"…","vorm":"toernooi"}],"onderdelen":[{"titel":"Karrewiet","minuten":10,"notitie":"...","links":[{"url":"https://…","naam":"Aflevering"}],"oefen":[]}]}. "bordboek" = de juiste link naar het bordboek voor deze les. "links" = gewone links (hooguit 8): een website, filmpje, Quizlet, Google Classroom. "oefen" = een LANcelot-quiz, toets of oefenblad aan de les hangen (hooguit 6; "file" uit "quizzen", "toetsen" of "oefenbladen"; vorm bij een quiz: "toernooi" (standaard), "taak" of een spel zoals "/duel"; bij een toets: "afnemen" (standaard) of "print"; bij een oefenblad: "live" (standaard), "print" of "taak"). "onderdelen" = meerdere stukken op één plek (hooguit 10), elk met eigen titel, notitie, links en oefeningen. "verloop" = het lesverloop: genummerde stappen [{"titel":"Instap","minuten":10,"tekst":"..."}] (hooguit 15). "handleiding" = {"boek":"Rekenen/Blok 4/handleiding.pdf","pagina":30}: een knop naar die pagina van de handleiding (zie tool "handleiding"). "bordboek" mag ook "pagina" hebben (komt op de knop). Een notitie houdt haar regels: gebruik regelafbrekingen, lijstjes met "- " en een lege regel tussen stappen. Een blok dat een pauze uit het rooster herhaalt (speeltijd, middag) wordt geweigerd, behalve met "dubbel_mag": true. Webadressen in een notitie worden op het bord ook knoppen. Een blok tussendoor krijgt daarnaast "van" en "tot" (bv. "10:10") of "na" (een lesuur, bv. "3-2"). Met "map" + "nr" van een les in Mijn methodes komen ook de vaste koppelingen van die les mee (tool "bordboeken"). Bij een plek waar al een les staat, veranderen alleen de velden die je meegeeft.' };
  const naam = r => ({ naam: r.naam });

  return [
    { name: 'runenwoorden', title: 'Woorden van het Runenraadsel', description: 'De woorden van de week van Het Runenraadsel (woordraadspel: elke dag een geheim woord per niveau): woord, betekenis, voorbeeldzin, niveau, al gespeeld, het doel, en de regels. Kijk hier eerst, zodat je niets dubbel zet.', inputSchema: obj({}), fn: runenwoorden },
    { name: 'ontdek_inhoud', title: 'Weetjes en woorden in Het rijk van Lancelot', description: 'De eigen inhoud van de ontdekwereld Het rijk van Lancelot: de weetjes (meerkeuze-raadsels in De Sterrenwacht, met nr), de woorden van De Woordenwachter, en wie erin mag (dicht, klaar, open).', inputSchema: obj({}), fn: ontdekInhoud },
    { name: 'zorg_notities', title: 'Zorgnotities', description: 'De notities voor de zorg (Mijn klas › Zorg): van één leerling, of zonder naam van iedereen die er heeft. Nieuwste eerst.', inputSchema: obj({ naam: S('Naam zoals op de klaslijst (leeg = iedereen).') }), fn: zorgNotities },
    { name: 'leescheck', title: 'Leescheck', description: 'De Leescheck (Mijn klas › Lezen): per leerling de voorbije schooldagen (boek, bladzijde, antwoord) en wat opvalt (niets ingevuld, geen nieuwe bladzijden, rare sprong, kort of hetzelfde antwoord). Zelfde bron als Mijn klas › Lezen; wat op een andere pc ingevuld werd, komt via Mijn lesmap. Staat hij uit: aan=false en de melding "Leescheck staat uit". Niets gevonden = een fout met de uitleg waarom.', inputSchema: obj({ dagen: { type: 'integer', enum: [5, 10, 20, 40], description: 'Hoeveel schooldagen (standaard 10).' } }), fn: leescheck },
    { name: 'weekplanning', title: 'Weekplanning (Zonnewijzer)', description: 'De weekplanning in De Zonnewijzer: per dag de lesuren uit het rooster (van, tot, vak) en de blokken tussendoor (soort "tussendoor", plek "dag-tN") in volgorde, met hun plek en de geplande les (titel, doel, succescriteria, notitie, links, onderdelen, gekoppelde oefeningen) en "bordboek_links": de bewaarde links naar het bordboek van die les (gebruik die, raad nooit zelf een link). Standaard deze week.', inputSchema: obj({ week: S('JJJJ-Www (bv. 2026-W48) of een dag JJJJ-MM-DD; leeg = deze week.') }), fn: weekplanning },

    { name: 'bordboeken', title: 'Bordboeken per les', description: 'De boeken in Mijn methodes (pdf\'s en online bordboeken zoals Bingel, met "boek"-sleutel) en per les (map + lesnummer) de bewaarde links naar de juiste pagina. Kijk hier voor je in een dagplan of dagpresentatie naar een bordboek linkt.', inputSchema: obj({ map: S('Optioneel: alleen deze map en haar submappen, bv. "Rekenen/Blok 4".') }), fn: bordboeken },
    { name: 'bordboek_koppelen', schrijft: true, title: 'Bordboek koppelen aan een les', description: 'Per les van een methode (map + lesnummer in Mijn methodes) de juiste link naar het bordboek bewaren: bij een online bordboek het adres van de juiste pagina, bij een pdf het paginanummer. Staat er voor dat boek al een link bij die les, dan wordt die vervangen; andere boeken blijven. Gaat mee met Mijn lesmap.', inputSchema: obj({ map: S('De map van de les in Mijn methodes, bv. "Rekenen/Blok 4" (tool "bordboeken").'), les: { type: 'integer', minimum: 1, maximum: 999, description: 'Lesnummer.' }, boek: S('Sleutel van het boek uit "bordboeken", bv. "online:ab12cd34ef56" of "Rekenen/Blok 4/werkschrift.pdf".'), url: S('Online bordboek: het volledige adres van de juiste pagina of les (leeg = het boek zelf). Kopieer het adres uit de adresbalk terwijl die pagina open staat.'), pagina: { type: 'integer', minimum: 1, description: 'Het paginanummer (pdf: daar opent hij; online: komt op de knop, bv. "p. 39").' } }, ['map', 'les', 'boek']), fn: bordboekKoppelen, log: (a, r) => ({ map: r.map, les: r.les }) },

    { name: 'runenwoorden_toevoegen', schrijft: true, title: 'Runenwoorden toevoegen', description: `Woorden bij de woorden van de week van Het Runenraadsel zetten. Wat er al staat blijft; een woord dat er al staat wordt enkel aangevuld (betekenis of zin die ontbrak). ${runenRegels} Gaat mee met Mijn lesmap.`, inputSchema: obj({ woorden: RUNENWOORDEN, doel: S('Optioneel: de code van het leerplandoel (bv. 1.5.GL6.3).') }, ['woorden']), fn: runenwoordenToevoegen, log: (a, r) => ({ n: r.toegevoegd }) },
    { name: 'runenwoord_wijzigen', schrijft: true, title: 'Runenwoord wijzigen', description: 'Eén woord van de week van Het Runenraadsel aanpassen: betekenis, voorbeeldzin of het woord zelf (bv. een tikfout).', inputSchema: obj({ woord: S('Het woord zoals het nu staat.'), betekenis: S('Nieuwe betekenis.'), zin: S('Nieuwe voorbeeldzin.'), nieuw_woord: S('Optioneel: het verbeterde woord.') }, ['woord']), fn: runenwoordWijzigen, log: (a, r) => ({ woord: r.gewijzigd.woord }) },
    { name: 'weetjes_toevoegen', schrijft: true, title: 'Weetjes en woorden toevoegen', description: 'Eigen weetjes (meerkeuze-raadsels voor De Sterrenwacht) en/of woorden (voor De Woordenwachter) toevoegen aan Het rijk van Lancelot. Wat er al staat blijft; dubbels vallen weg. Goed mengsel: ongeveer evenveel per niveau.', inputSchema: obj({ weetjes: WEETJES, woorden: OD_WOORDEN, leerjaar: S('Optioneel: voor welk leerjaar (bv. 6).') }), fn: weetjesToevoegen, log: (a, r) => ({ weetjes: r.toegevoegd.weetjes, woorden: r.toegevoegd.woorden }) },
    { name: 'ontdek_wijzigen', schrijft: true, title: 'Weetje of woord wijzigen', description: 'Eén weetje (op nr, zie "ontdek_inhoud") of één woord van De Woordenwachter aanpassen. Geef in "wijziging" enkel wat verandert: bij een weetje niveau, onderwerp, vraag, opties, juist, weetje; bij een woord niveau, woord, betekenis, zin.', inputSchema: obj({ soort: S('weetje of woord.', { enum: ['weetje', 'woord'] }), nr: { type: 'integer', minimum: 1, description: 'Bij een weetje: het nr.' }, woord: S('Bij een woord: het woord zoals het nu staat.'), wijziging: { type: ['object', 'string'], description: 'Bv. {"vraag":"...","juist":1}.' } }, ['soort', 'wijziging']), fn: ontdekWijzigen, log: a => ({ soort: a.soort, nr: a.nr, woord: a.woord }) },
    { name: 'ontdek_toegang', schrijft: true, title: 'Wie mag in Het rijk van Lancelot', description: 'Zet de ontdekwereld dicht, open voor wie zijn taken af heeft (klaar), of open voor iedereen.', inputSchema: obj({ toegang: S('dicht, klaar of open.', { enum: ['dicht', 'klaar', 'open'] }) }, ['toegang']), fn: ontdekToegang, log: (a, r) => ({ toegang: r.toegang }) },
    { name: 'leerling_niveau', schrijft: true, title: 'Niveau van een leerling', description: 'Het niveau van een leerling zetten (Page, Schildknaap, Ridder), in het algemeen of voor één vak (zie "klas" voor de vakken per leerling). Geldt voor nieuwe taken, quizzen en oefenbladen.', inputSchema: obj({ naam: S('Naam zoals op de klaslijst.'), niveau: NIVEAU, vak: S('Optioneel: het vak (bv. Wiskunde). Leeg = algemeen niveau.') }, ['naam', 'niveau']), fn: leerlingNiveau, log: (a, r) => ({ ...naam(r), niveau: r.niveau, vak: r.vak }) },
    { name: 'zorg_notitie', schrijft: true, title: 'Zorgnotitie toevoegen', description: 'Een notitie bij een leerling zetten in Mijn klas › Zorg (een observatie, afspraak of opvolging). Blijft op deze pc. Enkel wat de leerkracht vraagt.', inputSchema: obj({ naam: S('Naam zoals op de klaslijst.'), tekst: S('De notitie (hooguit 1000 tekens).') }, ['naam', 'tekst']), fn: zorgNotitie, log: (a, r) => naam(r) },
    { name: 'eer_geven', schrijft: true, title: 'Eer geven', description: 'Leerlingen Eer geven (het beloningssysteem: met Eer bouwen ze hun burcht op het Klaseiland), met een korte reden.', inputSchema: obj({ namen: { type: 'array', items: { type: 'string' }, description: 'Namen zoals op de klaslijst.' }, aantal: { type: 'integer', minimum: 1, maximum: 50, description: 'Hoeveel Eer per leerling.' }, reden: S('Korte reden (hooguit 40 tekens), bv. "Goed samengewerkt".') }, ['namen', 'aantal']), fn: eerGeven, log: (a, r) => ({ n: r.gegeven, eer: r.eer }) },
    { name: 'les_plannen', schrijft: true, title: 'Les plannen (Zonnewijzer)', description: 'Een les zetten op één plek in de weekplanning van De Zonnewijzer (zie "weekplanning" voor de plekken): een lesuur ("2-0") of een blok tussendoor ("2-t1"; "2-t" = een nieuw blok, met "van"/"tot" of "na" in de les). Staat er al een les, dan veranderen enkel de velden die je meegeeft; niets wordt gewist. Een hele dag in één keer: "dag_plannen".', inputSchema: obj({ week: S('JJJJ-Www of een dag JJJJ-MM-DD; leeg = deze week.'), plek: S('"dag-lesuur", bv. "2-0", of een blok tussendoor "2-t1" / "2-t" (nieuw).'), les: LES, velden_wissen: { type: 'array', items: { type: 'string' }, description: 'Optioneel: velden van de les die leeg moeten, bv. ["notitie","links"].' } }, ['plek', 'les']), fn: lesPlannen, log: (a, r) => ({ week: r.week, plek: r.plek, titel: r.les.titel }) },
    { name: 'les_weghalen', schrijft: true, title: 'Les of blok weghalen (Zonnewijzer)', description: 'Een les van een plek in de weekplanning halen: bij een lesuur ("2-0") gaat enkel de les eraf (het lesuur blijft), een blok tussendoor ("2-t1") gaat helemaal weg. De vorige versie van de week blijft bewaard: terugzetten met "dag_terugzetten". Eén veld leegmaken (bv. de notitie) gaat met "les_plannen" en "velden_wissen".', inputSchema: obj({ week: S('JJJJ-Www of een dag JJJJ-MM-DD; leeg = deze week.'), plek: S('"2-0" (lesuur) of "2-t1" (blok tussendoor), zie "weekplanning".') }, ['plek']), fn: lesWeghalen, log: (a, r) => ({ week: r.week, plek: r.plek, titel: r.weggehaald }) },
    { name: 'lesuren_aanpassen', schrijft: true, title: 'Lesuren van één dag aanpassen (Zonnewijzer)', description: 'De lesuren en pauzes van één dag aanpassen, enkel voor die datum (het vaste rooster blijft): een lesuur inkorten of verschuiven ("van"/"tot"), een ander vak, of weglaten ("weg": true, bv. bij een uitstap of zwembeurt), en lesuren toevoegen ("nieuw"). Een pauze vind je met "pauze": haar beginuur. De lessen schuiven mee met hun lesuur (de plekken kunnen daardoor veranderen: kijk naar het antwoord). Uren mogen niet overlappen. De vorige versie blijft bewaard ("dag_terugzetten").', inputSchema: obj({ dag: S('De datum JJJJ-MM-DD, of 1 (maandag) tot 5 (vrijdag) samen met "week".'), week: S('Optioneel bij dag 1-5: JJJJ-Www; leeg = deze week.'), wijzigingen: { type: ['array', 'string'], items: { type: 'object' }, description: '[{"plek":"3-2","tot":"10:40"},{"plek":"3-3","weg":true},{"pauze":"10:10","van":"10:40","tot":"10:55"}]' }, nieuw: { type: ['array', 'string'], items: { type: 'object' }, description: '[{"van":"10:55","tot":"12:05","vak":"Zwemmen"}] (soort "pauze" voor een pauze).' } }, ['dag']), fn: lesurenAanpassen, log: (a, r) => ({ week: r.week, dag: r.dag }) },
    { name: 'handleiding', title: 'Handleiding bij een les', description: 'De handleiding van een les opzoeken in Mijn methodes (pdf\'s met "handleiding" in de naam of map): op een plek in de planning ("plek"), op map + lesnummer, of op woorden ("zoek"). Geeft de beste pagina\'s met hun tekst (lesdoel, lesverloop) en een link om de pagina op het bord te openen. Verder lezen met "boek" + "pagina". De eerste keer lezen kan even duren.', inputSchema: obj({ week: S('Bij "plek": JJJJ-Www of een dag JJJJ-MM-DD; leeg = deze week.'), plek: S('Optioneel: een plek uit "weekplanning", bv. "3-1": dan zoekt hij met de map, het lesnummer en de titel van die les.'), map: S('Optioneel: de map in Mijn methodes, bv. "Rekenen/Blok 4".'), les: { type: 'integer', minimum: 1, maximum: 999, description: 'Optioneel: het lesnummer.' }, zoek: S('Optioneel: woorden, bv. de titel van de les.'), boek: S('Om verder te lezen: de "boek" uit een vorig antwoord.'), pagina: { type: 'integer', minimum: 1, description: 'Met "boek": de pagina.' }, aantal: { type: 'integer', minimum: 1, maximum: 4, description: 'Met "boek": hoeveel pagina\'s (standaard 1).' } }), fn: handleiding },
    { name: 'dag_plannen', schrijft: true, title: 'Dag plannen (Zonnewijzer)', description: 'Een lijst lessen voor één hele dag in één keer in de weekplanning zetten. Elk item is een les (zelfde velden als bij "les_plannen") met een "plek": een lesuur van die dag ("3-0", "3-1"…, zie "weekplanning") of een bestaand blok tussendoor ("3-t1"). Zonder plek wordt het een nieuw blok tussendoor: geef dan "van" en "tot" (bv. "10:10"), of "na" (bv. "3-1" = meteen na dat lesuur). Standaard wordt aangevuld: wat al op een plek staat, verandert alleen in de velden die je meegeeft. Met "vervang": true wordt eerst alles van die dag weggehaald. De vorige versie blijft altijd bewaard: terugzetten met "dag_terugzetten". Alles of niets: bij een fout wordt niets bewaard.', inputSchema: obj({ dag: S('De datum JJJJ-MM-DD (bv. 2026-12-07), of 1 (maandag) tot 5 (vrijdag) samen met "week".'), week: S('Optioneel bij dag 1-5: JJJJ-Www; leeg = deze week.'), lessen: { type: ['array', 'string'], items: { type: 'object' }, description: '[{"plek":"1-0","vak":"Onthaal","titel":"Ochtendblok","onderdelen":[{"titel":"Karrewiet","links":[{"url":"https://…","naam":"Aflevering"}]},{"titel":"Quiz","oefen":[{"soort":"quiz","file":"…","vorm":"toernooi"}]}]},{"titel":"Speeltijd","van":"10:10","tot":"10:25"},{"titel":"Toets breuken","na":"1-1","oefen":[{"soort":"toets","file":"…"}]}]' }, vervang: B('true = eerst alles van die dag weghalen (de vorige versie blijft bewaard). Standaard false = aanvullen.') }, ['dag', 'lessen']), fn: dagPlannen, log: (a, r) => ({ week: r.week, dag: r.dag, n: r.gezet.length, vervang: !!r.vervangen }) },
    { name: 'dag_versies', title: 'Vorige versies van een dag (Zonnewijzer)', description: 'De vorige versies van een dag in de weekplanning (nieuwste eerst): telkens de week zoals ze was vóór een wijziging via de connector, met per versie de lessen van die dag. Om terug te zetten met "dag_terugzetten".', inputSchema: obj({ dag: S('De datum JJJJ-MM-DD, of 1 (maandag) tot 5 (vrijdag) samen met "week".'), week: S('Optioneel bij dag 1-5: JJJJ-Www; leeg = deze week.') }, ['dag']), fn: dagVersies },
    { name: 'dag_terugzetten', schrijft: true, title: 'Dag terugzetten (Zonnewijzer)', description: 'Eén dag van de weekplanning terugzetten zoals hij in een vorige versie stond (zie "dag_versies"): de lessen, blokken tussendoor, eigen uren en vrije dag van die dag. Wat er nu staat, wordt eerst zelf een versie, dus ook dit kan weer terug. De andere dagen blijven zoals ze zijn.', inputSchema: obj({ dag: S('De datum JJJJ-MM-DD, of 1 (maandag) tot 5 (vrijdag) samen met "week".'), week: S('Optioneel bij dag 1-5: JJJJ-Www; leeg = deze week.'), versie: S('De versie uit "dag_versies".') }, ['dag', 'versie']), fn: dagTerugzetten, log: (a, r) => ({ week: r.week, dag: r.dag, versie: r.teruggezet }) },
  ];
}

module.exports = { maak };
