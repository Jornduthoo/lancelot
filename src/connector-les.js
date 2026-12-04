// Deel 5 van de connector (nieuwe indeling, Jorn 4 dec): Les. Wat er nu in de klas gebeurt, zoals Les › Live het toont.
// - les_nu: wie vraagt hulp, wie zit lang op één vraag of op slot, wie is klaar, wie zit buiten LANcelot of elders.
// - leerling_elders: een leerling zit vandaag elders (Chromebook niet op slot, niet op zwart) of weer bij mij.
// - sites_geven: sites toelaten terwijl LANcelot vastzit (één lijst voor de klas), en ze eventueel meteen openen.
//
// Zelfde afspraken als de rest van de connector: niets verwijderen, schrijven enkel als de leerkracht het toeliet,
// en elke wijziging komt in het logboek van de connector. Alleen gegevens van nu: niets wordt hier bewaard.
const klas = require('./klas');
const taken = require('./taken');
const hulp = require('./hulp');
const chromebooks = require('./chromebooks');

const GRENS = 5; // minuten op één vraag: "lang vast" (zelfde grens als Live)
const key = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
const minSinds = (iso, nu) => iso ? Math.max(0, Math.floor((nu - Date.parse(iso)) / 60000)) : null;

function maak(ctx) {
  const { fout } = ctx;
  const hooks = () => ctx.hooks();
  const S = (description, extra) => ({ type: 'string', description, ...extra });
  const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}), additionalProperties: false });
  const NAMEN = { type: 'array', items: { type: 'string' }, description: 'Namen zoals op de klaslijst.' };

  // De Chromebooks: wat server.js aan de socket hangt (zelfde acties als de knoppen op Live en Chromebooks).
  function cb() {
    const f = hooks().chromebooks;
    const d = typeof f === 'function' ? f() : null;
    if (!d) fout('De Chromebooks zijn op deze pc niet beschikbaar.');
    return d;
  }
  function leerling(naam) {
    const l = klas.match(naam);
    if (!l) fout(`"${naam}" staat niet op de klaslijst. Vraag de lijst op met de tool "klas".`);
    return l;
  }

  // Per leerling hoe ver, zoals de kaartjes van Live (public/js/live.js).
  function standVan(t, l, nu) {
    const toets = t.soort === 'proef';
    const stil = minSinds(l.actief, nu) || 0;
    const min = l.status !== 'bezig' ? null : toets ? minSinds(l.posSinds, nu) : l.actief ? stil : null;
    const vast = min !== null && min >= GRENS && (!toets || stil >= 1);
    const vraag = l.status !== 'bezig' ? undefined : toets ? l.pos + 1 : Math.min(l.gedaan + 1, l.totaal || l.gedaan + 1);
    return {
      naam: l.naam, status: l.opSlot ? 'op_slot' : l.status === 'nieuw' ? 'nog_niet_begonnen' : l.status,
      ...(vraag ? { vraag } : {}), ...(min !== null ? { minuten_op_vraag: min } : {}), ...(vast ? { lang_vast: true } : {}),
      gedaan: l.gedaan, totaal: l.totaal, ...(l.afwezig ? { afwezig: true } : {}), ...(l.elders ? { werkt_op: l.elders } : {}),
    };
  }

  function lesNu({ taak } = {}) {
    const nu = Date.now();
    const open = taken.lijst().filter(t => !t.dicht && !t.vanaf && (!taak || t.id === taak || key(t.titel) === key(taak)));
    if (taak && !open.length) fout(`Geen open taak "${taak}". Vraag de taken op met de tool "taken".`);
    const ci = chromebooks.instellingen();
    const toestellen = chromebooks.toestellen();
    const elders = new Set(ci.elders.map(key));
    for (const t of toestellen) if (t.nietHier && t.naam) elders.add(key(t.naam));
    const buiten = toestellen.filter(t => t.actief && t.actief.soort === 'web' && !t.nietHier)
      .map(t => ({ naam: t.naam || t.email.split('@')[0], site: t.actief.host, titel: t.actief.titel || '' }));
    return {
      tijd: new Date(nu).toISOString(),
      hulp: hulp.lijst().map(h => ({ plaats: h.plaats, naam: h.naam, ...(h.waar ? { waar: h.waar } : {}), wacht_minuten: minSinds(h.sinds, nu) })),
      taken: open.map(t => {
        const ll = (t.leerlingen || []).filter(l => !l.niet).map(l => standVan(t, l, nu));
        const tel = s => ll.filter(l => l.status === s).length;
        return {
          id: t.id, titel: t.titel, soort: t.soort, bezig: tel('bezig'), klaar: tel('klaar'), nog_niet_begonnen: tel('nog_niet_begonnen'), op_slot: tel('op_slot'),
          lang_vast: ll.filter(l => l.lang_vast).map(l => l.naam), leerlingen: ll,
        };
      }),
      chromebooks: {
        verbonden: toestellen.length, vastgezet: !!ci.vast, buiten_lancelot: buiten,
        in_toets: toestellen.filter(t => t.toets).map(t => t.naam || t.email.split('@')[0]),
        toegelaten_sites: ci.sites, vrijgesteld: ci.vrij,
      },
      elders: klas.names().filter(n => elders.has(key(n))),
      uitleg: `Zelfde als Les › Live. lang_vast = minstens ${GRENS} minuten op dezelfde vraag (toets) of zo lang niets gedaan (quiz, oefenblad). op_slot = verliet een toets met "Op slot bij verlaten" (weer openen: tool "taak_heropenen" of 🔓 op Live). Hulp staat alleen in het geheugen.`,
    };
  }

  function leerlingElders({ namen, elders } = {}) {
    if (!Array.isArray(namen) || !namen.length) fout('Geef "namen": wie zit er vandaag elders (of weer bij jou)?');
    if (typeof elders !== 'boolean') fout('Geef "elders": true (zit elders) of false (weer bij mij).');
    const d = cb();
    const gedaan = [];
    for (const n of namen) { const l = leerling(n); d.zet({ elders: { naam: l.naam, aan: elders } }); gedaan.push(l.naam); }
    return { namen: gedaan, elders, nu_elders: chromebooks.instellingen().elders, uitleg: 'Wie elders zit: Chromebook niet op slot, niet op zwart en niet terug naar LANcelot. Morgen staat iedereen weer bij jou.' };
  }

  function sitesGeven({ sites, namen, openen } = {}) {
    const lijst = Array.isArray(sites) ? sites : typeof sites === 'string' ? [sites] : [];
    if (!lijst.length) fout('Geef "sites", bv. ["bingel.be"].');
    let nieuw;
    try { nieuw = chromebooks.sitesUit(lijst); } catch (e) { fout(e.message); }
    const d = cb();
    const oud = chromebooks.instellingen().sites;
    const r = d.zet({ sites: [...new Set([...oud, ...nieuw])] });
    const geopend = [];
    const niet = [];
    if (openen || (Array.isArray(namen) && namen.length)) {
      const url = String(lijst[0]).trim();
      if (Array.isArray(namen) && namen.length) {
        const toestellen = chromebooks.toestellen();
        for (const n of namen) {
          const l = leerling(n);
          const t = toestellen.find(x => x.naam && key(x.naam) === key(l.naam));
          if (!t) { niet.push(l.naam); continue; }
          d.open({ url, sid: t.sid });
          geopend.push(l.naam);
        }
      } else { d.open({ url }); geopend.push('iedereen bij mij'); }
    }
    return {
      toegelaten_sites: r.sites, toegevoegd: nieuw.filter(s => !oud.includes(s)),
      ...(geopend.length ? { geopend_bij: geopend } : {}), ...(niet.length ? { geen_chromebook: niet } : {}),
      uitleg: 'Deze sites mogen open terwijl LANcelot vastzit (Chromebooks › Toegelaten). Eén lijst voor de hele klas.',
    };
  }

  return [
    { name: 'les_nu', title: 'Les nu (Live)', description: 'Wat er nu in de klas gebeurt, zoals Les › Live: wie hulp vraagt (in volgorde), per open taak wie bezig is (op welke vraag, hoe lang), wie lang vastzit, op slot staat of klaar is, welke Chromebooks buiten LANcelot zitten (site en titel), wie in een toets zit en wie vandaag elders zit.', inputSchema: obj({ taak: S('Optioneel: alleen deze taak (id of titel).') }), fn: lesNu },
    { name: 'leerling_elders', schrijft: true, title: 'Leerling zit elders', description: 'Leerlingen die vandaag bij een andere leerkracht zitten (elders = true): hun Chromebook gaat niet op slot, niet op zwart en niet terug naar LANcelot. Met elders = false zitten ze weer bij jou. Morgen staat iedereen vanzelf weer bij jou.', inputSchema: obj({ namen: NAMEN, elders: { type: 'boolean', description: 'true = zit elders, false = weer bij mij.' } }, ['namen', 'elders']), fn: leerlingElders, log: (a, r) => ({ n: r.namen.length, elders: r.elders }) },
    { name: 'sites_geven', schrijft: true, title: 'Sites geven', description: 'Sites toelaten terwijl LANcelot vastzit (bv. bingel.be), in één lijst voor de hele klas; wat er al stond blijft. Met "namen" gaat de eerste site meteen open op de Chromebooks van die leerlingen; met "openen" = true bij iedereen die bij jou zit.', inputSchema: obj({ sites: { type: ['array', 'string'], items: { type: 'string' }, description: 'Sites of adressen, bv. ["bingel.be", "https://www.wikipedia.org/wiki/Zon"].' }, namen: NAMEN, openen: { type: 'boolean', description: 'De eerste site meteen openen bij iedereen die bij jou zit.' } }, ['sites']), fn: sitesGeven, log: (a, r) => ({ sites: r.toegevoegd.length, geopend: (r.geopend_bij || []).length }) },
  ];
}

module.exports = { maak };
