// De dag uit de weekplanning (De Zonnewijzer), met per les de knoppen: voor het blok Vandaag op het startscherm
// (wens 4 dec: "zodat een aparte dagpresentatie niet meer nodig is") en voor de connector.
// Een knop = de link naar het bordboek, de vaste koppelingen van Mijn methodes, gewone links, gekoppelde
// oefeningen (quiz, oefenblad, toets) en de webadressen die in de notitie staan.
const zonnewijzer = require('./zonnewijzer');
const kronieken = require('./kronieken');

// ---------- Bordboeken per les (Mijn methodes: map + lesnummer) ----------
const boekSleutel = b => (b.soort === 'online' ? `online:${b.id}` : b.map ? `${b.map}/${b.naam}` : b.naam);
function linksVan(lijst, map, nr) {
  if (!map || !nr) return [];
  const boeken = new Map(lijst.bestanden.map(b => [boekSleutel(b), b]));
  return ((lijst.lessen[map] || {})[nr] || []).filter(l => boeken.has(l.boek)).map(l => {
    const b = boeken.get(l.boek);
    return b.soort === 'online'
      ? { naam: b.naam, soort: 'online', boek: l.boek, url: l.url || b.url, ...(l.pagina ? { pagina: l.pagina } : {}), open_op_bord: b.inbed === false ? l.url || b.url : `/kronieken?${new URLSearchParams({ online: b.id, url: l.url || '' })}` }
      : { naam: b.naam, soort: b.soort, boek: l.boek, pagina: l.pagina || 1, open_op_bord: `/kronieken?${new URLSearchParams({ map: b.map, naam: b.naam, pagina: l.pagina || 1 })}` };
  });
}

// Webadressen in een notitie (zonder het leesteken erachter).
function urlsIn(t) {
  return [...String(t || '').matchAll(/https?:\/\/[^\s<>"']+/gi)].map(m => m[0].replace(/[.,;:!?)\]]+$/, ''));
}

// Zelfde adressen als de knoppen in De Zonnewijzer (public/js/lessen.js, Lessen.link.oefen).
function oefenLink(o, les) {
  const f = encodeURIComponent(o.file);
  const v = o.vorm;
  if (v === 'taak') return `/taken?soort=${o.soort}&file=${f}${les ? `&week=${encodeURIComponent(les.week)}&slot=${encodeURIComponent(les.slot)}` : ''}`;
  if (o.soort === 'quiz') return `${/^\/[a-z-]+$/.test(v) ? v : '/host'}?quiz=${f}`;
  if (o.soort === 'proef') return v === 'print' ? `/proef-print?file=${f}` : `/proef?afnemen=${f}`;
  return v === 'print' ? `/oefenblad-print?file=${f}` : `/oefenblad?live=${f}`;
}
// De handleiding (een pdf in Mijn methodes) openen op de juiste pagina.
function handleidingLink(h) {
  const i = h.boek.lastIndexOf('/');
  return `/kronieken?${new URLSearchParams({ map: i < 0 ? '' : h.boek.slice(0, i), naam: h.boek.slice(i + 1), pagina: h.pagina || 1 })}`;
}
const OEFEN = { quiz: '⚔', oefenblad: '📝', proef: '📜' };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// De knoppen van een les of een onderdeel. extern = opent in het venster van de bordboeken (een andere site).
function knoppenVan(l, boeken, plek) {
  const uit = [];
  const zet = (tekst, href, extern) => { if (href && !uit.some(k => k.href === href)) uit.push({ tekst, href, ...(extern ? { extern: true } : {}) }); };
  if (l.bordboek) zet(`🌐 ${l.bordboek.naam || 'Bordboek'}${l.bordboek.pagina ? ` · p. ${l.bordboek.pagina}` : ''}`, l.bordboek.url, true);
  if (l.map && l.nr) for (const b of linksVan(boeken(), l.map, l.nr)) zet(b.soort === 'online' ? `🌐 ${b.naam}${b.pagina ? ` · p. ${b.pagina}` : ''}` : `📖 ${b.naam.replace(/\.[^.]+$/, '')} · p. ${b.pagina}`, b.open_op_bord, !b.open_op_bord.startsWith('/'));
  if (l.handleiding) zet(`📘 Handleiding · p. ${l.handleiding.pagina}`, handleidingLink(l.handleiding), false);
  for (const x of l.links || []) zet(`🔗 ${x.naam}`, x.url, true);
  for (const o of l.oefen || []) zet(`${OEFEN[o.soort] || '▶'} ${o.titel || o.file}`, oefenLink(o, plek), false);
  for (const u of urlsIn(l.notitie)) zet(`🔗 ${host(u)}`, u, true);
  return uit;
}

// De dag van vandaag (of van "nu"): null in het weekend, op een vrije dag of als er niets gepland staat.
function dag(nu = new Date()) {
  const d = nu.getDay();
  if (d === 0 || d === 6) return null;
  const id = zonnewijzer.weekVan(new Date(Date.UTC(nu.getFullYear(), nu.getMonth(), nu.getDate(), 12)));
  const w = zonnewijzer.week(id);
  const volgorde = zonnewijzer.dagVolgorde(w, d);
  // Wat niet goed zichtbaar is (overlap, geen einduur, dubbel met een pauze): een ⚠ bij dat blok.
  const let_op = new Map();
  for (const c of zonnewijzer.controle(w, d)) let_op.set(c.plek, [...(let_op.get(c.plek) || []), c.melding]);
  let lijst = null;
  const boeken = () => lijst || (lijst = kronieken.lijst());
  const items = [];
  for (const x of volgorde) {
    if (x.soort === 'pauze') continue;
    const les = x.soort === 'les' ? w.lessen[x.plek] : w.tussen[x.plek];
    const plek = { week: id, slot: x.plek };
    items.push({
      plek: x.plek, soort: x.soort, van: x.van || '', tot: x.tot || '', vak: (les && les.vak) || x.vak || '',
      titel: (les && les.titel) || '',
      knoppen: les ? knoppenVan(les, boeken, plek) : [],
      onderdelen: les && les.onderdelen ? les.onderdelen.map(o => ({ titel: o.titel, ...(o.minuten ? { minuten: o.minuten } : {}), knoppen: knoppenVan(o, boeken, plek) })) : [],
      gepland: !!les,
      ...(let_op.has(x.plek) ? { let_op: let_op.get(x.plek) } : {}),
    });
  }
  if (!items.some(x => x.gepland)) return null;
  return { week: id, dag: d, items };
}

module.exports = { handleidingLink, dag, knoppenVan, linksVan, boekSleutel, urlsIn, oefenLink };
