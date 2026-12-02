// Wat de leerling ziet als LANcelot vastzit (vast.html) of bij "Kijk naar het bord" (bord.html). De leerkracht kiest
// in Namen › Chromebooks (Jorn 2 dec): A zoals altijd, B het andere logo, C zwart, D hackerconsole, E de burcht,
// F een eigen zin. A is de gewone pagina; de andere bouwen we hier.
const st = k => chrome.i18n.getMessage(k);
const STIJLEN = ['a', 'b', 'c', 'd', 'e', 'f'];
const origineel = document.body.innerHTML;
const origKlasse = document.body.className;

async function naarLancelot() {
  let s = '';
  try { s = (await chrome.storage.managed.get('server')).server || ''; } catch {}
  if (!s) s = (await chrome.storage.local.get('server')).server || '';
  if (!s) return;
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  const u = new URL(s);
  if (!u.port && u.protocol === 'http:') u.port = '3000';
  location.href = u.origin + '/';
}
function el(tag, cls, tekst) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (tekst != null) e.textContent = tekst;
  return e;
}
function knop(slot) {
  if (!slot) return null;
  const b = el('button', 'groot', st('vastKnop'));
  b.addEventListener('click', naarLancelot);
  return b;
}
// Zet het gekozen scherm. soort: 'slot' of 'bord'. Geeft false terug als het de gewone pagina (A) is.
function toonStijl(soort, stijl, tekst) {
  stijl = STIJLEN.includes(stijl) ? stijl : 'a';
  const slot = soort === 'slot';
  if (stijl === 'a') {
    if (document.body.dataset.stijl && document.body.dataset.stijl !== 'a') { document.body.innerHTML = origineel; document.body.className = origKlasse; document.body.dataset.stijl = 'a'; return 'herladen'; }
    document.body.dataset.stijl = 'a';
    return false;
  }
  if (document.body.dataset.stijl === stijl && document.body.dataset.tekst === (tekst || '')) return true;
  document.body.dataset.stijl = stijl;
  document.body.dataset.tekst = tekst || '';
  document.body.className = 'stijl stijl-' + stijl;
  const w = el('div', 'stijl-inhoud');
  if (stijl === 'b') {
    const s = el('img', 'stijl-schild'); s.src = 'icons/schild.webp'; s.alt = '';
    const m = el('img', 'stijl-woord'); m.src = 'icons/woordmerk.webp'; m.alt = 'LANcelot';
    w.append(s, m, el('p', 'zin', slot ? `🔒 ${st('sBKop')}. ${st('sBZin')}` : `👀 ${tekst || st('bordKop')}`));
  } else if (stijl === 'c') {
    w.append(el('p', 'stijl-klein', slot ? '🔒 LANcelot' : `👀 ${tekst || ''}`.trim()));
  } else if (stijl === 'd') {
    const r = l => el('div', '', l);
    w.append(r('LANCELOT-OS · ' + st('sD1') + ' ........ OK'), r('> ' + st('sD2') + ' ........ ' + (slot ? 'ON' : 'LOCK')));
    w.append(el('div', 'stijl-rood', slot ? '⛔ ' + st('sDKop') : '👀 ' + st('dBordKop')));
    if (tekst && !slot) w.append(r('> ' + tekst));
    w.append(r('> ' + (slot ? st('sD3') : st('bordKop'))));
    if (slot) { const c = r('> ' + st('sD4')); c.className = 'cursor'; w.append(c); }
  } else if (stijl === 'e') {
    w.append(el('h1', '', st('sEKop')), el('p', 'zin', slot ? st('sEZin') : (tekst || st('bordKop'))));
    const b = knop(slot);
    if (b) w.append(b);
  } else if (stijl === 'f') {
    w.append(el('div', 'stijl-zin', tekst || (slot ? st('fStandaard') : st('bordKop'))), el('small', '', (slot ? '🔒 ' : '👀 ') + st('fVan')));
  }
  document.body.replaceChildren(w);
  return true;
}
// Enter = terug naar LANcelot (op het slotscherm).
document.addEventListener('keydown', e => { if (e.key === 'Enter' && document.body.dataset.soort === 'slot') naarLancelot(); });
