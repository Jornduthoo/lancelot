// Beelden van een spel pas laden als dat spel echt begint (leerlingenscherm).
// De leerlingenpagina laadt de code van alle spellen; elk spel vroeg meteen al zijn beelden (samen ~10 MB, 330 stuks)
// aan, ook al speelt de leerling er geen enkel. Nu houdt deze kleine wachter die beelden vast:
// - Een beeld dat een spelscript bij het laden aanvraagt (new Image + src), gaat in het "pakje" van dat spel.
// - Het pakje sluit bij het einde van het *-player.js-script van dat spel; de socket-berichten die dat script
//   opvangt, horen bij het pakje.
// - Komt zo'n bericht binnen (het spel loopt), dan laden de beelden van dat pakje alsnog.
// De tekencode van elk spel wacht al op img.onload, dus een beeld dat later komt is geen probleem.
// Laad dit script na player.js (socket) en vóór de eerste spelscripts.
(() => {
  if (typeof socket === 'undefined' || !socket || typeof HTMLImageElement === 'undefined') return;
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (!d || !d.set) return;

  const pakjes = [];          // { beelden: [[img, url]], berichten: Set, los: false }
  let huidig = null;          // het pakje dat nu gevuld wordt
  const scriptNaam = () => {
    const s = document.currentScript;
    return s && s.src ? s.src.replace(/[?#].*$/, '').split('/').pop() : '';
  };
  const nieuw = () => (huidig = { beelden: [], berichten: new Set(), los: false });
  const losLaten = p => {
    if (!p || p.los) return;
    p.los = true;
    for (const [img, url] of p.beelden) d.set.call(img, url);
    p.beelden.length = 0;
  };

  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true, enumerable: d.enumerable, get: d.get,
    set(u) {
      // Alleen tijdens het laden van een spelscript, alleen beelden uit /img/.
      const naam = scriptNaam();
      if (naam && typeof u === 'string' && u.startsWith('/img/')) {
        if (!huidig) nieuw();
        huidig.beelden.push([this, u]);
        return;
      }
      d.set.call(this, u);
    },
  });

  // Welke berichten vangt elk spel op? Die van zijn eigen scripts (bij het laden).
  const on = socket.on.bind(socket);
  socket.on = (ev, fn) => {
    const naam = scriptNaam();
    if (naam && typeof ev === 'string' && !/^(connect|disconnect|connect_error)$/.test(ev)) {
      if (!huidig) nieuw();
      huidig.berichten.add(ev);
    }
    return on(ev, fn);
  };

  // Na elk *-player.js-script sluit het pakje van dat spel.
  const sluit = () => {
    if (huidig && (huidig.beelden.length || huidig.berichten.size)) {
      // Een pakje zonder eigen berichten weten we niet te koppelen: dan laden we het meteen, zoals vroeger.
      if (!huidig.berichten.size) losLaten(huidig);
      else pakjes.push(huidig);
    }
    huidig = null;
  };
  document.addEventListener('load', e => {
    const s = e.target;
    if (s && s.tagName === 'SCRIPT' && /-player\.js(\?|$)/.test(s.src || '')) sluit();
  }, true);
  // Scripts zonder eigen spel na het laatste spel: hun beelden gewoon laden.
  document.addEventListener('DOMContentLoaded', () => {
    if (huidig) { losLaten(huidig); huidig = null; }
    // Vanaf nu werkt src weer gewoon (beelden die later gevraagd worden, zijn nodig).
    Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set: d.set });
  });

  // Bij het verbinden stuurt de server van elk spel zijn stand ({ active: false, phase: 'idle' }): dat telt niet.
  const rust = a => a && typeof a === 'object' && (a.active === false || a.phase === 'idle');
  socket.onAny((ev, a) => {
    if (rust(a)) return;
    for (const p of pakjes) if (!p.los && p.berichten.has(ev)) losLaten(p);
  });
  // Voor wie wil testen: window.BeeldUitstel.wachtend() = aantal beelden dat nog wacht.
  window.BeeldUitstel = { wachtend: () => pakjes.reduce((n, p) => n + p.beelden.length, 0), allesLaden: () => pakjes.forEach(losLaten) };
})();
