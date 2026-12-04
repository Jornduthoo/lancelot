// De handleidingen in Mijn methodes (wens weekplanning ronde 2, 4 dec): bij een les in de planning de juiste pagina
// van de handleiding vinden (lesdoel, lesverloop), om ze te tonen of de les ermee in te vullen.
// Een handleiding = een pdf in De Kronieken met "handleiding" in de naam of in een map "Handleidingen".
// De tekst per pagina wordt één keer gelezen (met pdf.js, dat LANcelot al heeft voor de bordboeken) en bewaard in
// kronieken/_tekst/ (deze pc, niet in Mijn lesmap): de volgende zoekopdracht is meteen klaar. De pdf zelf verandert nooit.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const kronieken = require('./kronieken');

const CACHE = path.join(kronieken.DIR, '_tekst');
const MAX_GROOTTE = 120 * 1024 * 1024;
const MAX_PAGINAS = 600;
const PDFJS = path.join(__dirname, '..', 'public', 'vendor', 'pdfjs');

const isHandleiding = b => b.soort === 'pdf' && /handleiding/i.test(`${b.map || ''}/${b.naam}`);
const sleutel = b => (b.map ? `${b.map}/${b.naam}` : b.naam);
const pad = b => path.join(kronieken.DIR, ...String(b.map || '').split('/').filter(Boolean), b.naam);

function lijst(map) {
  const alle = kronieken.lijst().bestanden.filter(isHandleiding);
  if (!map) return alle;
  const m = String(map).toLowerCase();
  // De handleidingen van die map (of een map erboven of eronder): "Rekenen/Blok 4" vindt "Rekenen/Blok 4/handleiding.pdf".
  const hier = alle.filter(b => { const bm = String(b.map || '').toLowerCase(); return bm && (bm === m || bm.startsWith(`${m}/`) || m.startsWith(`${bm}/`)); });
  return hier.length ? hier : alle;
}

let pdfjs = null;
async function laadPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import(pathToFileURL(path.join(PDFJS, 'pdf.min.mjs')).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(PDFJS, 'pdf.worker.min.mjs')).href;
  return pdfjs;
}

// De tekst van elke pagina: uit de bewaarde kopie, of één keer lezen.
const bezig = new Map();
async function paginas(b) {
  const p = pad(b);
  const st = fs.statSync(p);
  if (st.size > MAX_GROOTTE) throw new Error(`"${b.naam}" is te groot om te doorzoeken.`);
  const id = crypto.createHash('sha1').update(`${sleutel(b)}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 20);
  const cache = path.join(CACHE, `${id}.json`);
  try { return JSON.parse(fs.readFileSync(cache, 'utf8')).paginas; } catch {}
  if (bezig.has(id)) return bezig.get(id);
  const klus = (async () => {
    const lib = await laadPdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(fs.readFileSync(p)), isEvalSupported: false, verbosity: 0 }).promise;
    const uit = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGINAS); n++) {
      const c = await (await doc.getPage(n)).getTextContent();
      uit.push(c.items.map(i => `${i.str}${i.hasEOL ? '\n' : ''}`).join(' ').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim());
    }
    await doc.destroy();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(cache, JSON.stringify({ boek: sleutel(b), paginas: uit }));
    return uit;
  })().finally(() => bezig.delete(id));
  bezig.set(id, klus);
  return klus;
}

const woorden = t => [...new Set(String(t || '').toLowerCase().split(/[^a-z0-9à-ÿ]+/i).filter(w => w.length >= 3))];

// Zoeken: op lesnummer ("Les 12") en/of op woorden. De beste pagina's met hun tekst en een link om te openen.
async function zoek({ zoek: z, map, les, max = 3 } = {}) {
  const boeken = lijst(map);
  if (!boeken.length) return { gevonden: [], handleidingen: [], melding: 'Er staat geen handleiding in Mijn methodes. Zet de pdf in een map (bv. "Rekenen/Blok 4") met "handleiding" in de naam, of in een map "Handleidingen".' };
  const nr = Math.floor(Number(les)) || 0;
  const lesRe = nr ? new RegExp(`\\ble\\s?s\\s*${nr}\\b`, 'i') : null;
  const zw = woorden(z);
  if (!nr && !zw.length) throw new Error('Geef "les" (een lesnummer) of "zoek" (woorden, bv. de titel van de les).');
  const kandidaten = [];
  const fouten = [];
  for (const b of boeken) {
    let p;
    try { p = await paginas(b); } catch (e) { fouten.push(`${b.naam}: ${e.message}`); continue; }
    p.forEach((t, i) => {
      const klein = t.toLowerCase();
      let score = 0;
      if (lesRe && lesRe.test(t)) score += 20 + (lesRe.test(t.slice(0, 200)) ? 20 : 0);
      for (const w of zw) { const n = klein.split(w).length - 1; if (n) score += 3 + Math.min(n, 5); }
      if (score) kandidaten.push({ b, i, score, t });
    });
  }
  kandidaten.sort((a, c) => c.score - a.score || a.i - c.i);
  const gevonden = kandidaten.slice(0, Math.max(1, Math.min(6, Number(max) || 3))).map(k => ({
    boek: sleutel(k.b), naam: k.b.naam, map: k.b.map || '', pagina: k.i + 1,
    tekst: k.t.slice(0, 5000),
    open_op_bord: `/kronieken?${new URLSearchParams({ map: k.b.map || '', naam: k.b.naam, pagina: k.i + 1 })}`,
  }));
  return { gevonden, handleidingen: boeken.map(sleutel), ...(fouten.length ? { niet_gelezen: fouten } : {}) };
}

// Eén pagina (en de volgende), bv. om een lesverloop dat doorloopt verder te lezen.
async function pagina({ boek, pagina: n, aantal = 1 } = {}) {
  const b = kronieken.lijst().bestanden.find(x => x.soort === 'pdf' && sleutel(x) === String(boek || ''));
  if (!b) throw new Error('Die pdf staat niet in Mijn methodes. Kies "boek" uit de handleidingen die "handleiding" geeft.');
  const p = await paginas(b);
  const van = Math.max(1, Math.floor(Number(n)) || 1);
  if (van > p.length) throw new Error(`"${b.naam}" heeft ${p.length} pagina's.`);
  const tot = Math.min(p.length, van + Math.max(1, Math.min(4, Number(aantal) || 1)) - 1);
  const uit = [];
  for (let i = van; i <= tot; i++) uit.push({ pagina: i, tekst: p[i - 1].slice(0, 5000) });
  return { boek: sleutel(b), naam: b.naam, paginas: p.length, inhoud: uit, open_op_bord: `/kronieken?${new URLSearchParams({ map: b.map || '', naam: b.naam, pagina: van })}` };
}

module.exports = { lijst, zoek, pagina, paginas, isHandleiding };
