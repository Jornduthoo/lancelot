// Wegwijzers in Het rijk van Lancelot (Jorn 2026-12-07: "ik vind mijn weg niet, moet duidelijker zijn waar je naartoe kan").
// Drie hulpjes, zonder extra beelden:
// 1. Naambordjes boven elke plek in de wereld (raadsels, het labo, het luchtschip ...), zodat je ziet wat waar is.
// 2. Wegwijzers aan de rand van het scherm: een pijl naar elke uitgang en elk voertuig dat niet op het scherm staat. Tik = erheen.
// 3. De knop 🗺 Kaart: waar ben je, wat is je volgende doel, welke eilanden zijn er en hoe raak je er. "Wijs de weg" loopt erheen.
// Gebruikt od, odScherm, odLoopNaar, odToast en odCanvas uit od-player.js.
const OdWegwijzer = (() => {
  const W = OdWereld;
  // De volgorde van de eilanden, zoals je ze ontdekt.
  const EILANDEN = ['woud', 'ruine', 'labo', 'draken', 'sterren', 'vuur', 'ijs', 'koraal', 'koraallab', 'wolk', 'weerlab', 'mijn', 'maan', 'cyber', 'station'];
  const ICOON = { woud: '🌲', ruine: '🏛', labo: '🧪', draken: '🐉', sterren: '✨', vuur: '🌋', ijs: '❄️', koraal: '🐠', koraallab: '🧪', wolk: '☁️', weerlab: '🌡', mijn: '⛏', maan: '🌙', cyber: '🌆', station: '🛰' };
  // Hoe je met elk voertuig reist (het woord op het bordje).
  const VOERTUIG = { brug: 'Brug', kroonburcht: 'Gouden Burcht', luchtschip: 'Luchtschip', sterrenpoort: 'Sterrenpoort', drakenzadel: 'Drakenzadel', ijsraket: 'IJsraket', duikboot: 'Duikboot', luchtballon: 'Luchtballon', mijnlift: 'Mijnlift', maanraket: 'Maanraket', hyperloop: 'Hyperloop', shuttle: 'Shuttle' };

  // Waar staat elk bouwwerk (op welke kaart), en welk binnengebied hoort bij welke kaart?
  const BOUW_OP = {};
  const BINNEN_VAN = {};
  for (const id of Object.keys(W.KAARTEN)) {
    const k = W.kaart(id);
    for (const p of W.plekken(k)) if (p.bouw) BOUW_OP[p.bouw] = id === 'woud' && k.ruine(p.x) ? 'ruine' : id;
    if (k.binnenkaart) BINNEN_VAN[k.binnenkaart] = id;
  }
  // Welk bouwwerk opent een eiland? (het omgekeerde van W.REIS)
  const OPENT = Object.fromEntries(Object.entries(W.REIS).map(([b, k]) => [k, b]));

  const naamVan = id => (id === 'ruine' ? 'De Neonruïnes' : W.KAARTEN[id].naam);
  const klein = naam => naam.replace(/^(De|Het) /, m => m.toLowerCase());
  const gebouwd = b => !!od.stand && od.stand.gebouwd.includes(b);
  // Welk bouwwerk heb je nodig om op dit eiland te raken (de brug voor de ruïnes, het luchtschip voor de Drakenkust ...).
  function sleutel(id) {
    if (id === 'ruine') return 'brug';
    if (BINNEN_VAN[id]) return sleutel(BINNEN_VAN[id]);
    return OPENT[id] || null;
  }
  // Waar je vandaan vertrekt naar dit eiland.
  function vertrek(id) {
    if (id === 'ruine') return 'woud';
    if (BINNEN_VAN[id]) return BINNEN_VAN[id];
    return BOUW_OP[OPENT[id]] || 'woud';
  }
  const open = id => { const s = sleutel(id); return !s || gebouwd(s); };
  // Op welk eiland sta je nu (de ruïnes zijn het oostelijke deel van het woud)?
  const hier = () => (od.kaartId === 'woud' && od.kaart.ruine(od.ik.x) ? 'ruine' : od.kaartId);

  // ---------- 1. Naambordjes ----------

  // De tekst op het bordje van een plek (of null: geen bordje).
  function bordje(p) {
    const s = od.stand;
    if (!s) return null;
    if (p.bouw === 'brug') return gebouwd('brug') ? null : `🌉 Brug bouwen · ${s.bouw.brug.kost} 💎`;
    if (p.bouw === 'kroonburcht') return gebouwd('kroonburcht') ? '🏰 De Gouden Burcht' : `🏰 Gouden Burcht · ${s.bouw.kroonburcht.kost} 💎`;
    if (p.bouw) {
      const naar = W.REIS[p.bouw];
      if (gebouwd(p.bouw)) return `${ICOON[naar] || '➜'} Naar ${klein(naamVan(naar))}`;
      return `${VOERTUIG[p.bouw] || p.bouw} bouwen · ${s.bouw[p.bouw].kost} 💎`;
    }
    const st = s.stations[p.id];
    return st ? st.naam : null;
  }

  function pil(g, tekst, x, y, kleur) {
    const T = od.T;
    const fs = Math.max(11, Math.round(T * 0.19));
    g.font = `600 ${fs}px sans-serif`;
    const b = g.measureText(tekst).width + fs * 1.1;
    const h = fs * 1.6;
    g.fillStyle = 'rgba(8,14,28,.78)';
    g.strokeStyle = kleur;
    g.lineWidth = 1.5;
    g.beginPath();
    if (g.roundRect) g.roundRect(x - b / 2, y - h / 2, b, h, h / 2);
    else g.rect(x - b / 2, y - h / 2, b, h);
    g.fill();
    g.stroke();
    g.fillStyle = '#f2f6ff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(tekst, x, y + 1);
  }

  // Getekend in odTeken, in de coördinaten van de kaart. x0..y1 = wat er op het scherm staat.
  function bordjes(g, x0, x1, y0, y1) {
    const T = od.T;
    const ik = od.ik;
    for (const p of od.plekken) {
      const tekst = bordje(p);
      if (!tekst) continue;
      const [sx, sy] = odScherm(p.x, p.y);
      if (sx < x0 || sx > x1 || sy < y0 || sy > y1) continue;
      // Dichtbij: een fellere rand, zodat je ziet waar je naast staat.
      const dicht = Math.abs(p.x - ik.x) + Math.abs(p.y - ik.y) <= 1;
      pil(g, tekst, sx, sy - T * 1.3 - T * 0.42, dicht ? '#ffc94a' : p.bouw ? 'rgba(255,201,74,.55)' : 'rgba(76,201,255,.55)');
    }
    // Deuren en teleporters: het bordje boven de deur van het labo, onder de uitgangen.
    for (const d of od.deuren) {
      const [sx, sy] = odScherm(d.x, d.y);
      if (sx < x0 || sx > x1 || sy < y0 || sy > y1) continue;
      if (d.c === 'D') pil(g, deurTekst(d), sx, sy - T * 1.55, 'rgba(76,201,255,.55)');
      else pil(g, deurTekst(d), sx, sy + T * 0.45, 'rgba(46,230,166,.8)');
    }
  }
  function deurTekst(d) {
    if (d.c === 'D') return `${ICOON[od.kaart.binnenkaart] || '🚪'} ${naamVan(od.kaart.binnenkaart || 'labo')}`;
    if (d.c === 'q') return '🚪 Naar buiten';
    return `↩ Terug naar ${klein(naamVan(od.kaart.terug.kaart))}`;
  }

  // ---------- 2. Wegwijzers aan de rand ----------

  // De uitgangen en voertuigen op deze kaart: daar wil je naartoe als je verder wil.
  function wegen() {
    const out = [];
    for (const p of od.plekken) {
      if (!p.bouw || p.bouw === 'brug') continue;
      out.push({ x: p.x, y: p.y, tekst: bordje(p), id: p.bouw });
    }
    if (!gebouwd('brug') && od.kaartId === 'woud') {
      const b = od.plekken.find(p => p.bouw === 'brug');
      if (b) out.push({ x: b.x, y: b.y, tekst: bordje(b), id: 'brug' });
    }
    for (const d of od.deuren) out.push({ x: d.x, y: d.y, tekst: deurTekst(d), id: d.c });
    // Zonder brug kan je niet naar de ruïnes: daar dan ook geen wegwijzer naartoe.
    if (od.kaartId === 'woud' && !gebouwd('brug')) return out.filter(w => w.id === 'brug' || !od.kaart.ruine(w.x));
    return out;
  }

  let laag = null;
  const knoppen = new Map();
  function maakLaag() {
    laag = document.createElement('div');
    laag.className = 'od-wijzers';
    laag.setAttribute('aria-label', 'Wegwijzers');
    $('od-game').appendChild(laag);
  }

  let vorige = 0;
  let kaartVan = '';
  // Elke 120 ms: welke wegen staan buiten beeld, en waar komt hun pijl aan de rand?
  function wijzers(t, ox, oy) {
    if (!laag) maakLaag();
    if (t - vorige < 120) return;
    vorige = t;
    if (kaartVan !== od.kaartId) {
      kaartVan = od.kaartId;
      for (const k of knoppen.values()) k.remove();
      knoppen.clear();
    }
    const dpr = od.dpr || 1;
    const W2 = odCanvas.width / dpr;
    const H2 = odCanvas.height / dpr;
    // Vrij houden: bovenaan de titelbalk, onderaan de pijltjes en de hint.
    const rand = { l: 14, r: W2 - 14, b: 76, o: H2 - 70 };
    const zien = new Set();
    const lijst = wegen();
    for (const w of lijst) {
      const [sx, sy] = odScherm(w.x, w.y);
      const x = (sx + ox) / dpr;
      const y = (sy + oy - od.T * 0.6) / dpr;
      if (x > 0 && x < W2 && y > 30 && y < H2 - 10) continue; // staat op het scherm (het bordje zie je dan zelf)
      zien.add(w.id);
      let k = knoppen.get(w.id);
      if (!k) {
        k = document.createElement('button');
        k.type = 'button';
        k.className = 'od-wijzer';
        k.innerHTML = '<span class="od-wijzer-pijl" aria-hidden="true">➤</span><span class="od-wijzer-tekst"></span>';
        k.addEventListener('click', () => {
          if (od.venster) return;
          $('od-hint').classList.add('weg');
          odLoopNaar(w.x, w.y);
        });
        laag.appendChild(k);
        knoppen.set(w.id, k);
      }
      if (k.lastChild.textContent !== w.tekst) k.lastChild.textContent = w.tekst;
      // Vanuit het midden in de richting van de plek, tot aan de rand.
      const cx = W2 / 2;
      const cy = H2 / 2;
      const dx = x - cx;
      const dy = y - cy;
      const f = Math.min(Math.abs(dx) > 0.01 ? ((dx > 0 ? rand.r : rand.l) - cx) / dx : Infinity, Math.abs(dy) > 0.01 ? ((dy > 0 ? rand.o : rand.b) - cy) / dy : Infinity);
      const px = cx + dx * f;
      const py = cy + dy * f;
      const hoek = Math.atan2(dy, dx);
      k.style.left = `${Math.round(px)}px`;
      k.style.top = `${Math.round(py)}px`;
      // De knop zelf blijft binnen het scherm: links van het punt als het rechts is, enzovoort.
      const tx = px > W2 * 0.66 ? -100 : px < W2 * 0.34 ? 0 : -50;
      const ty = py > H2 * 0.66 ? -100 : py < H2 * 0.34 ? 0 : -50;
      k.style.transform = `translate(${tx}%, ${ty}%)`;
      k.firstChild.style.transform = `rotate(${hoek}rad)`;
      k.classList.toggle('pijl-rechts', tx === -100);
    }
    for (const [id, k] of knoppen) if (!zien.has(id)) { k.remove(); knoppen.delete(id); }
    laag.classList.toggle('hidden', !!od.venster);
  }

  function teken(g, t, ox, oy, x0, x1, y0, y1) {
    bordjes(g, x0, x1, y0, y1);
    wijzers(t, ox, oy);
  }

  // ---------- 3. De kaart ----------

  // Het volgende wat je kan bouwen (het goedkoopste waarvoor alles klaarstaat).
  function volgendDoel() {
    const s = od.stand;
    const kan = Object.entries(s.bouw).filter(([b, x]) => !gebouwd(b) && (!x.nodig || gebouwd(x.nodig))).sort((a, b) => a[1].kost - b[1].kost);
    return kan.length ? { id: kan[0][0], ...kan[0][1] } : null;
  }

  // De eerste stap naar een eiland: een plek op deze kaart om naartoe te lopen (of null: je bent er al of het kan niet).
  // Het pad van eilanden van het woud naar het doel en naar hier: wat niet gedeeld is, moet je eerst terug.
  const keten = id => { const out = []; let k = id; while (k && k !== 'woud') { out.unshift(k); k = vertrek(k); } return ['woud', ...out]; };
  function eersteStap(naar) {
    const nu = hier();
    if (naar === nu) return null;
    const doel = keten(naar);
    const ik = keten(nu);
    let i = 0;
    while (i < doel.length && i < ik.length && doel[i] === ik[i]) i++;
    // De ruïnes liggen op dezelfde kaart als het woud: daar hoef je niet "terug" voor.
    if (ik.slice(i).some(k => k !== 'ruine')) {
      const d = od.deuren.find(x => x.c === 'q') || od.deuren.find(x => x.c === 'Q');
      return d ? { x: d.x, y: d.y } : null;
    }
    let volgend = doel[i];
    if (!volgend) return od.plekken.find(p => p.id === 'uil') || null; // terug naar het woud vanuit de ruïnes
    if (volgend === 'ruine' && gebouwd('brug') && doel[i + 1]) volgend = doel[i + 1];
    if (volgend === 'ruine') return gebouwd('brug') ? od.plekken.find(p => p.id === 'licht') : od.plekken.find(p => p.bouw === 'brug');
    if (BINNEN_VAN[volgend]) { const d = od.deuren.find(x => x.c === 'D'); return d ? { x: d.x, y: d.y } : null; }
    return od.plekken.find(p => p.bouw === OPENT[volgend]) || null;
  }

  function wijsDeWeg(naar) {
    const stap = eersteStap(naar);
    sluit();
    if (!stap) return odToast('Je bent er al!');
    odLoopNaar(stap.x, stap.y);
    odToast(`Volg je ridder: op weg naar ${klein(naamVan(naar))}.`);
  }

  // Naar de plek waar je iets bouwt: staat die op deze kaart, dan erheen; anders eerst naar dat eiland.
  function naarBouw(b) {
    const p = od.plekken.find(q => q.bouw === b);
    if (!p) return wijsDeWeg(BOUW_OP[b]);
    sluit();
    odLoopNaar(p.x, p.y);
  }

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };

  function tekenKaart() {
    const b = $('odk-body');
    b.innerHTML = '';
    const s = od.stand;
    const nu = hier();
    $('odk-sub').textContent = `Je bent nu in ${klein(naamVan(nu))}.`;
    // Je volgende doel.
    const doel = volgendDoel();
    if (doel) {
      const vak = el('div', 'od-wk-doel');
      vak.appendChild(el('b', '', '🎯 Volgend doel'));
      const waar = BOUW_OP[doel.id];
      const rest = Math.max(0, doel.kost - s.kristallen);
      vak.appendChild(el('span', '', `Bouwen: ${VOERTUIG[doel.id]} (${doel.kost} 💎) in ${klein(naamVan(waar))}.`));
      vak.appendChild(el('small', '', rest ? `Nog ${rest} kristallen te verdienen met raadsels.` : 'Je hebt genoeg kristallen! Tik op Wijs de weg.'));
      const k = el('button', 'gold klein', 'Wijs de weg');
      k.type = 'button';
      k.addEventListener('click', () => naarBouw(doel.id));
      vak.appendChild(k);
      b.appendChild(vak);
    }
    // Plekken op dit eiland.
    b.appendChild(el('h4', 'od-boek-kop', `${ICOON[nu] || '📍'} Hier: ${naamVan(nu)}`));
    const hierLijst = el('div', 'od-wk-plekken');
    const st = s.stations || {};
    // Alleen wat in dit deel ligt (het woud of de ruïnes), eerst de voertuigen en dan de raadsels.
    const zone = p => od.kaartId !== 'woud' || od.kaart.ruine(p.x) === (nu === 'ruine');
    const plekken = od.plekken.filter(zone).sort((a, c) => !!c.bouw - !!a.bouw);
    for (const p of plekken) {
      const tekst = bordje(p);
      if (!tekst) continue;
      const klaar = !p.bouw && st[p.id] && st[p.id].vandaag;
      const k = el('button', `od-wk-plek${klaar ? ' klaar' : ''}`);
      k.type = 'button';
      k.appendChild(el('span', '', p.bouw ? '' : klaar ? '✓' : '!'));
      k.appendChild(el('b', '', tekst));
      k.addEventListener('click', () => { sluit(); odLoopNaar(p.x, p.y); });
      hierLijst.appendChild(k);
    }
    for (const d of od.deuren.filter(zone)) {
      const tekst = deurTekst(d);
      const k = el('button', 'od-wk-plek');
      k.type = 'button';
      k.appendChild(el('span', '', ''));
      k.appendChild(el('b', '', tekst));
      k.addEventListener('click', () => { sluit(); odLoopNaar(d.x, d.y); });
      hierLijst.appendChild(k);
    }
    b.appendChild(hierLijst);
    b.appendChild(el('p', 'muted od-wk-uitleg', '! = raadsel voor vandaag · ✓ = vandaag gelukt. Tik op een plek en je ridder loopt erheen.'));
    // Alle eilanden.
    b.appendChild(el('h4', 'od-boek-kop', '🗺 Alle eilanden'));
    const lijst = el('div', 'od-wk-eilanden');
    for (const id of EILANDEN) {
      const rij = el('div', `od-wk-eiland${id === nu ? ' hier' : ''}${open(id) ? '' : ' dicht'}`);
      rij.appendChild(el('span', 'od-wk-ic', open(id) ? ICOON[id] : '🔒'));
      const tekst = el('div', 'od-wk-tekst');
      tekst.appendChild(el('b', '', naamVan(id)));
      let uitleg;
      const sl = sleutel(id);
      if (id === nu) uitleg = '📍 Je bent hier.';
      else if (BINNEN_VAN[id]) uitleg = `Een gebouw in ${klein(naamVan(BINNEN_VAN[id]))}: ga door de deur.`;
      else if (!sl) uitleg = 'Hier begint je reis.';
      else if (gebouwd(sl)) uitleg = id === 'ruine' ? 'Over de brug in het Kristalwoud.' : `Reizen: ${VOERTUIG[sl]} in ${klein(naamVan(vertrek(id)))}.`;
      else {
        const x = s.bouw[sl];
        uitleg = x.nodig && !gebouwd(x.nodig) ? `Bouwen: ${VOERTUIG[sl]} (${x.kost} 💎), maar eerst: ${VOERTUIG[x.nodig]}.` : `Bouwen: ${VOERTUIG[sl]} (${x.kost} 💎) in ${klein(naamVan(vertrek(id)))}.`;
      }
      tekst.appendChild(el('small', '', uitleg));
      rij.appendChild(tekst);
      // Wijs de weg: naar een eiland dat open is, of naar de plek waar je het kan bouwen.
      const kan = open(id) || !(s.bouw[sl].nodig && !gebouwd(s.bouw[sl].nodig));
      if (id !== nu && kan) {
        const k = el('button', 'secondary klein', 'Wijs de weg');
        k.type = 'button';
        k.addEventListener('click', () => (open(id) ? wijsDeWeg(id) : naarBouw(sl)));
        rij.appendChild(k);
      }
      lijst.appendChild(rij);
    }
    b.appendChild(lijst);
  }

  function openKaart() {
    if (!od.stand || !od.kaart || od.venster) return;
    od.toetsen.clear();
    od.venster = true;
    $('od-kaartvenster').classList.remove('hidden');
    tekenKaart();
  }
  function sluit() {
    if ($('od-kaartvenster').classList.contains('hidden')) return;
    $('od-kaartvenster').classList.add('hidden');
    od.venster = false;
  }
  $('od-kaart-knop').addEventListener('click', openKaart);
  $('odk-dicht').addEventListener('click', sluit);
  $('od-kaartvenster').addEventListener('click', e => { if (e.target.id === 'od-kaartvenster') sluit(); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') sluit();
    else if ((e.key === 'm' || e.key === 'M') && !od.venster && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) openKaart();
  });

  return { teken, openKaart, eersteStap, sleutel, vertrek, open, EILANDEN };
})();
