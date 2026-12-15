// Mijn taken op de Chromebook of gsm: wat de leerkracht klaarzette, op je eigen niveau en in je eigen tempo.
// Een oefenblad vul je in zoals live (ObSheet), een quiz beantwoord je vraag per vraag met meteen de uitleg.
// Een toets (De Proef) maak je vraag per vraag zoals bij een afname (PfPaper). Gebruikt ObSheet, PfPaper, Niveau, Voorlees, sfx en confetti. klas-kies.js gebruikt store, socket en $ van hier.

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return null;
  }
}

const socket = io({ autoConnect: false });
document.addEventListener('DOMContentLoaded', () => socket.connect());
const $ = id => document.getElementById(id);
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
const tkEsc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const tk = { naam: store('lancelot-name') || '', scherm: 'join', taak: null, open: null, wacht: false };

// De titel zegt "Toets" zolang de leerling aan een toets werkt: zo staat die leerling wazig bij de leerkracht
// (Namen › Chromebooks › Alle schermen, "Wazig tijdens een toets").
const tkTitel = document.title;
function tkToon(scherm) {
  tk.scherm = scherm;
  document.title = tkTitel;
  for (const s of ['join', 'lijst', 'blad', 'quiz', 'toets']) $(`tk-${s}`).classList.toggle('hidden', s !== scherm);
  // Terug gaat in een taak naar de lijst, op de lijst naar het startscherm.
  $('tk-back').href = ['blad', 'quiz', 'toets'].includes(scherm) ? '#' : '/';
  if (scherm !== 'toets') tkBewaak(false);
  if (!['blad', 'quiz', 'toets'].includes(scherm)) tkKlok(null);
  if (scherm !== 'blad') Voorlees.stop();
  hulpToon();
  if (scherm === 'lijst' || scherm === 'join') {
    $('tk-doel').classList.add('hidden');
    $('tk-kop-titel').textContent = 'Mijn taken';
    $('tk-logo').src = '/img/icons/oefenblad.webp';
    $('tk-kop-sub').textContent = scherm === 'lijst' ? tk.naam : '';
  }
}

$('tk-back').addEventListener('click', e => {
  if (!['blad', 'quiz', 'toets'].includes(tk.scherm)) return;
  e.preventDefault();
  if (tk.scherm === 'toets' && $('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  tkLijst();
});

// ---------- De lijst ----------

function tkLijst(naam = tk.naam) {
  if (!naam) return tkToon('join');
  socket.emit('tk-mijn', naam, res => {
    if (!res || res.error) {
      $('tk-join-error').textContent = (res && res.error) || '';
      return tkToon('join');
    }
    if (tk.naam !== res.naam) { tk.naam = res.naam; hulpStand(); }
    tk.taak = null;
    Voorlees.taal('');
    Voorlees.wie(res.naam);
    store('lancelot-name', res.naam);
    tkToon('lijst');
    tkTekenLijst(res.taken);
  });
}

const tkWanneer = v => new Date(v).toLocaleString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function tkStatus(t) {
  if (t.status === 'klaar') return t.score ? `✔ Klaar · ${t.juist} van de ${t.score} juist` : '✔ Klaar';
  if (t.status === 'bezig') return `Bezig · ${t.gedaan} van ${t.totaal}`;
  return 'Nieuw';
}

const tkIcoon = t => (t.spel ? t.spel.icoon : t.soort === 'quiz' ? 'toernooi' : t.soort === 'proef' ? 'proef' : 'oefenblad');

// Open taken bovenaan; wat klaar is, zit dicht in "Klaar" (de leerling klapt het open om terug te kijken).
function tkTekenLijst(taken) {
  const box = $('tk-taken');
  const klaarBox = $('tk-klaar-lijst');
  box.innerHTML = '';
  klaarBox.innerHTML = '';
  const klaar = taken.filter(t => t.status === 'klaar');
  $('tk-leeg').classList.toggle('hidden', klaar.length < taken.length);
  $('tk-klaar').classList.toggle('hidden', !klaar.length);
  $('tk-klaar-aantal').textContent = `(${klaar.length})`;
  for (const t of taken) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tk-kaart ${t.status}`;
    const pct = t.totaal ? Math.round((t.gedaan / t.totaal) * 100) : 0;
    b.innerHTML = `<img src="/img/icons/${tkIcoon(t)}.webp" alt="">
      <span class="tk-kaart-tekst"><strong></strong><small>${t.spel ? `Quiz in ${tkEsc(t.spel.naam)}` : t.soort === 'quiz' ? 'Quiz' : t.soort === 'proef' ? 'Toets' : 'Oefenblad'}${t.vak ? ` · ${tkEsc(t.vak)}` : ''}${t.niveau ? ` · ${Niveau.label(t.niveau)}` : ''}</small>
      ${t.les && t.les.doel ? `<span class="tk-kaart-doel">🎯 ${tkEsc(t.les.doel)}</span>` : ''}
      ${t.status !== 'klaar' && (t.tot || t.tijd) ? `<span class="tk-kaart-tijd">${[t.tot ? `⏳ Tot ${tkEsc(tkWanneer(t.tot))}` : '', t.tijd ? `⏱ ${t.tijd} minuten` : ''].filter(Boolean).join(' · ')}</span>` : ''}
      <span class="tk-balk"><i style="width:${t.status === 'klaar' ? 100 : pct}%"></i></span><em>${tkStatus(t)}</em></span>
      <span class="tk-pijl">${t.status === 'klaar' ? '👁' : '▶'}</span>`;
    b.querySelector('strong').textContent = t.titel;
    b.addEventListener('click', async () => {
      // Een oefenblad met tijdslimiet: de tijd start bij het openen, dus eerst zeggen.
      if (t.soort === 'oefenblad' && t.tijd && t.status === 'nieuw' && !await Ui.vraag(`Je hebt ${t.tijd} minuten voor dit blad. De tijd start als je het opent.`, { ja: 'Beginnen', nee: 'Nog niet' })) return;
      tkOpen(t.id);
    });
    (t.status === 'klaar' ? klaarBox : box).appendChild(b);
  }
}

$('tk-join').addEventListener('submit', e => {
  e.preventDefault();
  const naam = $('tk-name').value.trim();
  if (naam) tkLijst(naam);
});
$('tk-name').value = tk.naam;
$('tk-switch').addEventListener('click', () => klasSwitch());
$('tk-blad-terug').addEventListener('click', () => tkLijst());
$('tk-quiz-terug').addEventListener('click', () => tkLijst());

// ---------- Een taak openen ----------

// Komt de taak uit een les, dan staat het doel van die les erboven: waarom oefen ik dit?
function tkDoel(les) {
  $('tk-doel').classList.toggle('hidden', !les);
  if (!les) return;
  $('tk-doel-tekst').textContent = les.doel || '';
  const ul = $('tk-doel-crit');
  ul.textContent = '';
  for (const c of les.criteria || []) {
    const li = document.createElement('li');
    li.textContent = c;
    ul.appendChild(li);
  }
  $('tk-doel-crit-blok').classList.toggle('hidden', !ul.children.length);
}

function tkOpen(id) {
  socket.emit('tk-open', { id, naam: tk.naam }, res => {
    if (!res || res.error) return Ui.melding((res && res.error) || 'Die taak kon niet open.');
    // Een quiz in een spel: naar het startscherm, dat dan alleen dit eigen spel toont (tk-solo.js). Klaar: hier terugblikken.
    if (res.spel && !res.klaar) return location.assign(`/?taak=${encodeURIComponent(id)}`);
    tk.taak = res;
    // Voorlezen in de taal van de taak (bv. Frans), anders in de taal van LANcelot.
    Voorlees.taal(res.taal);
    $('tk-logo').src = `/img/icons/${tkIcoon(res)}.webp`;
    $('tk-kop-titel').textContent = res.titel;
    $('tk-kop-sub').textContent = res.niveau ? Niveau.label(res.niveau) : tk.naam;
    tkDoel(res.les);
    if (res.soort === 'quiz') tkQuiz(res);
    else if (res.soort === 'proef') tkToets(res);
    else tkBlad(res);
    tkKlok(res);
    window.scrollTo({ top: 0 });
  });
}

// ---------- Oefenblad ----------

function tkBlad(t) {
  tkToon('blad');
  $('tk-blad-wie').textContent = tk.naam;
  ObSheet.render($('tk-paper'), t.view, {
    mode: t.klaar ? 'view' : 'live', answers: t.answers, results: t.results, solutions: t.solutions,
    voorlees: t.voorlees, onAnswer: tkStuur,
  });
  tkBladStand();
}

function tkStuur(veld, waarde) {
  const t = tk.taak;
  t.answers[veld] = waarde;
  tkBladStand();
  socket.emit('tk-antwoord', { id: t.id, naam: tk.naam, veld, waarde }, res => {
    if (res && res.wait) tkWacht(veld, res.wait, res.error ? res.value : null);
    if (res && res.error && !res.wait) tkNogOpen();
    if (!res || res.error || res.correct === undefined) return;
    t.results[veld] = res.correct;
    ObSheet.mark($('tk-paper'), t.results, null, t.view);
    if (res.correct === true) { sfx.tick(false); buzz(20); }
    if (res.correct === false) buzz(80);
  });
}

// Tegen gokken: na een fout keuzeantwoord even wachten voor je dat vakje opnieuw kiest.
function tkWacht(veld, ms, terug) {
  const box = $('tk-paper').querySelector(`[data-field="${CSS.escape(veld)}"]`);
  if (!box) return;
  if (terug !== null) {
    tk.taak.answers[veld] = terug;
    if (box.tagName === 'SELECT') box.value = terug;
    for (const o of box.querySelectorAll('.ob-choice')) o.classList.toggle('on', o.dataset.value === String(terug));
  }
  const delen = box.tagName === 'SELECT' ? [box] : [...box.querySelectorAll('.ob-choice')];
  box.classList.add('ob-wacht');
  for (const el of delen) el.disabled = true;
  clearTimeout(box.waitTimer);
  box.waitTimer = setTimeout(() => {
    box.classList.remove('ob-wacht');
    if (tk.taak && !tk.taak.klaar) for (const el of delen) el.disabled = false;
  }, ms);
}

function tkBladStand() {
  const t = tk.taak;
  const alle = [...$('tk-paper').querySelectorAll('[data-field]')];
  const gedaan = alle.filter(el => { const v = t.answers[el.dataset.field]; return v !== undefined && v !== ''; }).length;
  $('tk-blad-tel').textContent = `${gedaan}/${alle.length}`;
  $('tk-blad-balk').style.width = `${alle.length ? (gedaan / alle.length) * 100 : 0}%`;
  $('tk-inleveren').classList.toggle('hidden', t.klaar);
  $('tk-blad-terug').classList.toggle('hidden', !t.klaar);
  const score = $('tk-blad-score');
  score.classList.toggle('hidden', !t.klaar);
  tkNogEensKnop('tk-blad-nogeens', t);
  if (t.klaar) score.innerHTML = t.score ? `Ingeleverd! <strong>${t.juist} van de ${t.score}</strong> juist. De oplossingen staan erbij.` : 'Ingeleverd!';
}

$('tk-inleveren').addEventListener('click', async () => {
  const t = tk.taak;
  const leeg = [...$('tk-paper').querySelectorAll('[data-field]')].filter(el => !t.answers[el.dataset.field]).length;
  if (!await Ui.vraag(leeg ? `Nog ${leeg} vakjes leeg. Toch inleveren?` : 'Je blad inleveren? Daarna kan alleen je leerkracht het weer openzetten.')) return;
  // Wat nog in een vakje staat maar nog niet verstuurd is, eerst doorsturen.
  for (const el of $('tk-paper').querySelectorAll('input.ob-field, textarea.ob-field')) {
    if ((t.answers[el.dataset.field] || '') !== el.value) tkStuur(el.dataset.field, el.value);
  }
  socket.emit('tk-inleveren', { id: t.id, naam: tk.naam }, res => {
    if (!res || res.error) return Ui.melding((res && res.error) || 'Inleveren lukte niet.');
    tk.taak = res;
    tkBlad(res);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (res.score && res.juist / res.score >= .8) { sfx.fanfare(); confetti(3000); } else sfx.good();
  });
});

// ---------- Quiz ----------

function tkQuiz(t) {
  tkToon('quiz');
  $('tk-quiz-wie').textContent = tk.naam;
  tkQuizStand(t);
  if (t.klaar || !t.vraag) return tkEinde(t);
  $('tk-einde').classList.add('hidden');
  $('tk-vraag-blok').classList.remove('hidden');
  $('tk-feedback').classList.add('hidden');
  $('tk-vraag').textContent = t.vraag.vraag;
  const box = $('tk-antwoorden');
  box.innerHTML = '';
  t.vraag.antwoorden.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `answer a${i}`;
    b.innerHTML = `<b class="rune">${i + 1}</b><span class="label"></span>`;
    b.querySelector('.label').textContent = a;
    b.addEventListener('click', () => tkKies(i));
    box.appendChild(b);
  });
  tk.wacht = false;
}

function tkQuizStand(t) {
  $('tk-quiz-tel').textContent = `${t.gedaan}/${t.totaal}`;
  $('tk-quiz-balk').style.width = `${t.totaal ? (t.gedaan / t.totaal) * 100 : 0}%`;
}

function tkKies(i) {
  const t = tk.taak;
  if (tk.wacht || !t.vraag) return;
  tk.wacht = true;
  socket.emit('tk-quiz', { id: t.id, naam: tk.naam, keuze: i }, res => {
    if (!res || res.error) {
      tk.wacht = false;
      tkNogOpen();
      return Ui.melding((res && res.error) || 'Dat lukte niet.');
    }
    const knoppen = [...$('tk-antwoorden').children];
    knoppen.forEach((b, k) => {
      b.disabled = true;
      b.classList.toggle('right', k === res.goed);
      b.classList.toggle('wrong', k === i && !res.juist);
    });
    Object.assign(t, { gedaan: res.gedaan, juist: res.juist, score: res.score, klaar: res.klaar });
    tkQuizStand(t);
    $('tk-oordeel').textContent = res.juist ? '✔ Juist!' : `✘ Het juiste antwoord: ${t.vraag.antwoorden[res.goed]}`;
    $('tk-oordeel').className = `tk-oordeel ${res.juist ? 'goed' : 'fout'}`;
    $('tk-uitleg').textContent = res.uitleg || '';
    $('tk-uitleg').classList.toggle('hidden', !res.uitleg);
    $('tk-volgende').textContent = res.klaar ? 'Bekijk je score' : 'Volgende vraag';
    $('tk-feedback').classList.remove('hidden');
    $('tk-feedback').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (res.juist) { sfx.good(); buzz(20); } else buzz(80);
    // Na een fout antwoord even laten lezen voor je verder kan.
    $('tk-volgende').disabled = !res.juist;
    if (!res.juist) setTimeout(() => { $('tk-volgende').disabled = false; }, 1500);
  });
}

$('tk-volgende').addEventListener('click', () => tk.taak && tkOpen(tk.taak.id));

// Aantal pogingen (wens 25 nov): mag de leerling nog eens, dan een knop "Nog eens proberen" na het inleveren.
// Hij begint met een leeg blad; zijn laatste poging telt.
function tkNogEensKnop(id, t) {
  const b = $(id);
  b.classList.toggle('hidden', !(t.klaar && t.nogEens));
  if (t.nogEens) b.textContent = `↻ Nog eens proberen (poging ${(t.poging || 0) + 2} van ${t.pogingen})`;
}
for (const id of ['tk-blad-nogeens', 'tk-quiz-nogeens', 'tk-toets-nogeens']) $(id).addEventListener('click', async () => {
  const t = tk.taak;
  if (!t || !await Ui.vraag('Opnieuw beginnen met een leeg blad? Je laatste poging telt.', { ja: 'Opnieuw', nee: 'Nee' })) return;
  socket.emit('tk-nogeens', { id: t.id, naam: tk.naam }, res => {
    if (!res || res.error) return Ui.melding((res && res.error) || 'Dat lukte niet.');
    tk.toetsGestart = false;
    tkOpen(t.id);
  });
});

function tkEinde(t) {
  $('tk-vraag-blok').classList.add('hidden');
  $('tk-einde').classList.remove('hidden');
  tkNogEensKnop('tk-quiz-nogeens', t);
  $('tk-eindscore').innerHTML = `<strong>${t.juist} van de ${t.score}</strong> juist`;
  const box = $('tk-terugblik');
  box.innerHTML = '';
  if (t.terug && t.terug.length) {
    box.innerHTML = '<p class="tk-terug-kop">Kijk nog eens naar:</p>';
    for (const f of t.terug) {
      const p = document.createElement('div');
      p.className = 'tk-terug';
      p.innerHTML = '<p></p><p class="tk-terug-goed"></p>';
      p.children[0].textContent = f.vraag;
      p.children[1].textContent = `✔ ${f.goed}${f.uitleg ? ` · ${f.uitleg}` : ''}`;
      box.appendChild(p);
    }
  }
  if (t.score && t.juist / t.score >= .8) { sfx.fanfare(); confetti(3000); }
}

// Op de Chromebook: 1 tot 4 kiest een antwoord, Enter gaat verder.
document.addEventListener('keydown', e => {
  if (tk.scherm !== 'quiz' || e.target.closest('input, textarea, select')) return;
  const fb = !$('tk-feedback').classList.contains('hidden');
  if (fb && e.key === 'Enter' && !$('tk-volgende').disabled) return $('tk-volgende').click();
  if (!fb && /^[1-4]$/.test(e.key)) {
    const b = $('tk-antwoorden').children[Number(e.key) - 1];
    if (b) b.click();
  }
});

// ---------- Toets ----------

// Na het inleveren: de verbeterde toets (als de leerkracht de punten toont). Groen juist, oranje deels, rood fout,
// het juiste antwoord erbij; wat de leerkracht nog verbetert staat op ? met een zin erbij.
function tkVerbeterdTekst(st) {
  if (!st.open) return `Je haalde <strong>${PfPaper.nl(st.punten)} van de ${PfPaper.nl(st.max)}</strong> punten.`;
  return `Je haalde al <strong>${PfPaper.nl(st.punten)}</strong> punten. Je leerkracht verbetert nog ${st.open === 1 ? '1 vraag' : `${st.open} vragen`} (met een ?).`;
}
function tkVerbeterd(v) {
  const box = $('tk-toets-verbeterd');
  box.classList.toggle('hidden', !v);
  if (!v) return (box.innerHTML = '');
  box.innerHTML = '<h2 class="tk-verbeterd-kop">Je verbeterde toets</h2><p class="muted tk-verbeterd-uitleg">✔ Groen is juist, oranje is deels juist, rood is fout. Bij een fout staat het juiste antwoord erbij.</p><article class="ob-paper pf-paper tk-verbeterd-blad"></article>';
  // Het juiste antwoord alleen waar het niet (helemaal) juist was; een blad toont het zelf alleen bij een fout vakje.
  const sleutel = {};
  for (const [id, s] of Object.entries(v.sleutel)) {
    const p = v.punten[id];
    if (Array.isArray(s) || !p || p[0] === null || p[0] < p[1]) sleutel[id] = s;
  }
  PfPaper.render(box.querySelector('.tk-verbeterd-blad'), v.view.pages, { mode: 'view', nummer: true, answers: v.answers, sleutel, zones: v.zones, punten: v.punten, vakken: v.vakken, kleur: true });
  for (const q of box.querySelectorAll('.pf-q')) {
    const p = v.punten[q.dataset.id];
    if (p && p[0] === null) q.insertAdjacentHTML('beforeend', '<p class="tk-nog-verbeteren">✍ Je leerkracht verbetert deze vraag nog.</p>');
  }
  for (const b of box.querySelectorAll('.pf-vak-oordeel')) { b.disabled = true; b.removeAttribute('title'); }
}

// Een toets zoals bij De Proef: eerst de uitleg, dan vraag per vraag (terug mag). Elk antwoord gaat meteen naar de
// leerkracht; de leerling ziet niet wat juist is. Inleveren zet de toets bij De Proef › Resultaten.
function tkToets(t) {
  tkToon('toets');
  for (const id of ['tk-toets-intro', 'tk-toets-werk', 'tk-toets-klaar']) $(id).classList.add('hidden');
  tkBewaak(false);
  if (t.klaar) {
    tkUitScherm();
    // Toont de leerkracht de punten na het inleveren? Dan wat de computer al verbeterde (de open vragen volgen nog).
    const u = t.uitslag;
    const v = t.verbeterd;
    $('tk-toets-uitslag').innerHTML = v ? tkVerbeterdTekst(v.stand)
      : u ? `Je haalde <strong>${PfPaper.nl(u.punten)} van de ${PfPaper.nl(u.max - u.hand)}</strong> punten die de computer verbetert.${u.hand ? ` Je leerkracht verbetert nog ${PfPaper.ptn(u.hand)}.` : ''}` : '';
    $('tk-toets-uitslag').classList.toggle('hidden', !u && !v);
    $('tk-toets-wacht').classList.toggle('hidden', !!v);
    tkVerbeterd(v);
    tkNogEensKnop('tk-toets-nogeens', t);
    tkReflectie(t);
    return $('tk-toets-klaar').classList.remove('hidden');
  }
  // Nog niet begonnen: eerst de uitleg en de regels.
  if (!t.gedaan && !tk.toetsGestart) {
    $('tk-toets-intro-tekst').textContent = t.intro || '';
    const n = t.view.pages.length;
    $('tk-toets-regels').innerHTML = [
      `${n} ${n === 1 ? 'vraag' : 'vragen'}, samen ${PfPaper.ptn(t.totaal)}.`,
      t.tijd ? `Je hebt ${t.tijd} minuten. De tijd start als je op Start drukt. Is ze om, dan wordt je toets vanzelf ingeleverd.` : 'Neem je tijd. Je mag terug naar vorige vragen.',
      ...(t.tijd ? ['Je mag terug naar vorige vragen.'] : []),
      ...(t.tot ? [`De toets sluit ${tkWanneer(t.tot)}.`] : []),
      ...(t.direct ? ['Druk na elke vraag op Nakijken: je ziet meteen of je antwoord juist is. Daarna kan je dat antwoord niet meer veranderen.'] : []),
      'Lever in als je klaar bent. Je leerkracht verbetert je toets.',
      ...(t.beveiligd ? [t.slot ? 'De toets opent op het volledige scherm. Verlaat je de toets (ander tabblad, venster of volledig scherm uit), dan gaat je toets op slot tot je leerkracht hem weer opent.' : 'De toets opent op het volledige scherm. Verlaat je de toets (ander tabblad, venster of volledig scherm uit), dan ziet je leerkracht dat.'] : []),
    ].map(r => `<li>${tkEsc(r)}</li>`).join('');
    return $('tk-toets-intro').classList.remove('hidden');
  }
  $('tk-toets-werk').classList.remove('hidden');
  document.title = 'LANcelot · Toets';
  tkToetsPagina();
  if (!t.beveiligd) return;
  tkBewaak(true);
  // Al bezig, maar niet hier op Start gedrukt: de pagina werd herladen of de toets opnieuw geopend.
  if (!tk.toetsGestart && t.bezig) {
    tk.toetsGestart = true;
    tkWeg('herladen');
  } else if (t.opSlot) {
    tk.weg = true;
    tkOpSlot();
  } else if (!tkInScherm()) tkSlot(false);
}
$('tk-toets-start').addEventListener('click', async () => {
  tk.toetsGestart = true;
  // Meteen bij de klik vragen: een browser geeft het volledige scherm alleen na een klik.
  if (tk.taak.beveiligd) await tkNaarScherm();
  // Was hij al begonnen (nog zonder antwoorden) en opent hij de toets opnieuw: dat ziet de leerkracht ook.
  if (tk.taak.beveiligd && tk.taak.bezig) {
    socket.emit('tk-verlaat', { id: tk.taak.id, naam: tk.naam, soort: 'herladen' }, res => {
      // Op slot bij verlaten: eerst wachten tot de leerkracht de toets weer opent.
      if (res && res.slot) { tk.weg = true; tkBewaak(true); return tkOpSlot(); }
      socket.emit('tk-terugin', { id: tk.taak.id, naam: tk.naam }, () => {});
    });
  }
  // Zo ziet de leerkracht meteen dat hij begonnen is. Met een tijdslimiet loopt de klok vanaf nu.
  const id = tk.taak.id;
  socket.emit('tk-toets', { id, naam: tk.naam, pos: tk.taak.pos || 0 }, () => { if (tk.taak && tk.taak.id === id && tk.taak.tijd) tkRest(); });
  tkToets(tk.taak);
});
$('tk-toets-terug').addEventListener('click', () => tkLijst());

function tkToetsPagina() {
  const t = tk.taak;
  const pages = t.view.pages;
  t.pos = Math.max(0, Math.min(pages.length - 1, t.pos || 0));
  // Meteen nakijken: een nagekeken vraag staat vast, met de punten erbij (groen of rood).
  const af = tkNagekeken(t, pages[t.pos]);
  PfPaper.render($('tk-toets-paper'), [pages[t.pos]], { mode: af ? 'view' : 'live', answers: t.answers, start: t.pos, nummer: true, voorlees: !!t.voorlees, onAnswer: tkToetsStuur, luisterSleutel: `taak|${t.id}|${tk.naam}|${t.poging || 0}`, ...(af ? { punten: t.nagekeken, kleur: true } : {}) });
  $('tk-toets-vorige').classList.toggle('hidden', t.pos === 0);
  const laatste = t.pos === pages.length - 1;
  const nakijken = t.direct && !af;
  $('tk-toets-volgende').textContent = nakijken ? 'Nakijken ✓' : laatste ? 'Inleveren ✔' : 'Volgende ▶';
  $('tk-toets-volgende').classList.toggle('gold', laatste && !nakijken);
  $('tk-toets-fout').textContent = '';
  tkToetsBol();
  window.scrollTo(0, 0);
}

function tkToetsStuur(vraag, waarde) {
  const t = tk.taak;
  t.answers[vraag] = waarde;
  tkToetsBol();
  socket.emit('tk-toets', { id: t.id, naam: tk.naam, vraag, waarde, pos: t.pos }, res => {
    $('tk-toets-fout').textContent = (res && res.error) || '';
    if (res && res.error) tkNogOpen();
  });
}

const tkIds = p => (p.type === 'bron' ? p.vragen.map(q => q.id) : [p.id]);
// Is deze pagina al nagekeken (meteen nakijken)? Een vraag op papier telt niet mee.
const tkNagekeken = (t, p) => !!t.direct && !!p && (p.type === 'bron' ? p.vragen : [p]).filter(q => q.type !== 'papier').every(q => t.nagekeken && t.nagekeken[q.id]);
function tkToetsBol() {
  const t = tk.taak;
  $('tk-toets-bol').innerHTML = t.view.pages.map((p, i) => {
    const klaar = tkIds(p).every(id => PfPaper.beantwoord(t.answers[id]));
    const half = !klaar && tkIds(p).some(id => PfPaper.beantwoord(t.answers[id]));
    return `<button type="button" class="pf-bol${i === t.pos ? ' nu' : ''}${klaar ? ' ok' : half ? ' half' : ''}" data-i="${i}" aria-label="Vraag ${i + 1}">${i + 1}</button>`;
  }).join('');
}

function tkToetsGa(i) {
  const t = tk.taak;
  if ($('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  t.pos = i;
  socket.emit('tk-toets', { id: t.id, naam: tk.naam, pos: i }, () => {});
  tkToetsPagina();
}
$('tk-toets-bol').addEventListener('click', e => {
  const b = e.target.closest('.pf-bol');
  if (b) tkToetsGa(Number(b.dataset.i));
});
$('tk-toets-vorige').addEventListener('click', () => tkToetsGa(tk.taak.pos - 1));
$('tk-toets-volgende').addEventListener('click', async () => {
  const t = tk.taak;
  if (t.direct && !tkNagekeken(t, t.view.pages[t.pos])) return tkToetsNakijken();
  if (t.pos < t.view.pages.length - 1) return tkToetsGa(t.pos + 1);
  if ($('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  const leeg = t.view.pages.flatMap(p => (p.type === 'bron' ? p.vragen : [p])).filter(q => q.type !== 'papier' && !PfPaper.beantwoord(t.answers[q.id])).length;
  if (!await Ui.vraag(leeg ? `Nog ${leeg} ${leeg === 1 ? 'vraag' : 'vragen'} niet ingevuld. Toch inleveren?` : 'Je toets inleveren? Daarna kan je niets meer veranderen.', { ja: 'Inleveren' })) return;
  // Even wachten zodat het laatste antwoord zeker eerst aankomt.
  setTimeout(() => socket.emit('tk-inleveren', { id: t.id, naam: tk.naam }, res => {
    if (!res || res.error) return Ui.melding((res && res.error) || 'Inleveren lukte niet.');
    tk.toetsGestart = false;
    tkBewaak(false);
    tk.taak = res;
    tkToets(res);
    sfx.good();
  }), 150);
});

// Meteen nakijken: de antwoorden op deze pagina gaan vast, de leerling ziet zijn punten.
async function tkToetsNakijken() {
  const t = tk.taak;
  const p = t.view.pages[t.pos];
  if ($('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  const leeg = (p.type === 'bron' ? p.vragen : [p]).filter(q => q.type !== 'papier' && !PfPaper.beantwoord(t.answers[q.id])).length;
  if (leeg && !await Ui.vraag('Je vulde nog niet alles in. Toch nakijken? Daarna kan je niets meer veranderen.', { ja: 'Nakijken' })) return;
  // Even wachten zodat het laatste antwoord zeker eerst aankomt.
  setTimeout(() => socket.emit('tk-toets-nakijken', { id: t.id, naam: tk.naam, vragen: tkIds(p) }, res => {
    if (!res || res.error) { $('tk-toets-fout').textContent = (res && res.error) || 'Nakijken lukte niet.'; return tkNogOpen(); }
    if (tk.taak !== t) return;
    t.nagekeken = res.nagekeken || {};
    tkToetsPagina();
    const pt = tkIds(p).map(id => t.nagekeken[id]).filter(Boolean);
    if (pt.length && pt.every(x => x[0] !== null && x[0] >= x[1])) sfx.good();
  }), 150);
}

// ---------- Beveiligd: volledig scherm, en wie de toets verlaat, wordt gemeld ----------
// Een browser kan een Chromebook niet echt op slot zetten. Wel: het volledige scherm vragen, merken wanneer de
// leerling de toets verlaat, hem dat zeggen en het de leerkracht tonen. Zijn antwoorden blijven altijd bewaard.
const tkKanScherm = !!document.documentElement.requestFullscreen;
const tkInScherm = () => !tkKanScherm || !!document.fullscreenElement;
async function tkNaarScherm() {
  if (tkInScherm()) return true;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); return true; } catch { return false; }
}
function tkUitScherm() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function tkBewaak(aan) {
  tk.bewaakt = aan;
  // Tijdens een beveiligde toets geen Terug-knop: inleveren is de weg naar buiten.
  $('tk-back').classList.toggle('hidden', aan);
  if (!aan) {
    tk.weg = false;
    tk.opSlot = false;
    $('tk-slot').classList.add('hidden');
  }
}
function tkSlot(weg) {
  $('tk-slot-icoon').textContent = weg ? '⚠️' : '🛡';
  $('tk-slot-titel').textContent = weg ? 'Je verliet de toets' : 'Toets op het volledige scherm';
  $('tk-slot-tekst').textContent = weg ? 'Je leerkracht ziet dat. Je antwoorden zijn bewaard. Blijf nu in de toets.' : 'Je toets gaat verder op het volledige scherm. Blijf in de toets tot je inlevert.';
  $('tk-verder').classList.remove('hidden');
  $('tk-slot').classList.remove('hidden');
}
// Op slot (wens 27 nov): geen knop om verder te gaan, de leerkracht opent de toets weer.
function tkOpSlot() {
  tk.opSlot = true;
  $('tk-slot-icoon').textContent = '🔒';
  $('tk-slot-titel').textContent = 'Je toets staat op slot';
  $('tk-slot-tekst').textContent = 'Je verliet de toets. Je leerkracht ziet dat en zet je toets weer open. Wacht rustig.';
  $('tk-verder').classList.add('hidden');
  $('tk-slot').classList.remove('hidden');
}
function tkVrij() {
  if (!tk.opSlot) return;
  tk.opSlot = false;
  $('tk-slot-icoon').textContent = '🔓';
  $('tk-slot-titel').textContent = 'Je leerkracht opende je toets weer';
  $('tk-slot-tekst').textContent = 'Je kan verder werken. Blijf nu in de toets.';
  $('tk-verder').classList.remove('hidden');
  $('tk-slot').classList.remove('hidden');
}
function tkWeg(soort) {
  if (!tk.bewaakt || tk.weg || !tk.taak) return;
  tk.weg = true;
  // Wat de leerling net typte, eerst bewaren.
  if ($('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  socket.emit('tk-verlaat', { id: tk.taak.id, naam: tk.naam, soort }, res => { if (res && res.slot && tk.weg) tkOpSlot(); });
  tkSlot(true);
}
function tkTerug() {
  if (!tk.weg || !tk.taak) return;
  tk.weg = false;
  socket.emit('tk-terugin', { id: tk.taak.id, naam: tk.naam }, () => {});
}
$('tk-verder').addEventListener('click', async () => {
  if (tk.opSlot) return;
  await tkNaarScherm();
  $('tk-slot').classList.add('hidden');
  tkTerug();
});
// Herladen of sluiten is geen "ander tabblad": dat telt pas als hij de toets weer opent (opnieuw geopend).
window.addEventListener('pagehide', () => { tk.weg = true; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tkWeg('tab');
});
window.addEventListener('blur', () => {
  // Klikken in een venster van de browser zelf (bv. een bestand kiezen) laat de focus even los: kort wachten.
  setTimeout(() => { if (!document.hasFocus() && !document.hidden && !(window.pfMicVraag && Date.now() - window.pfMicVraag < 15000)) tkWeg('tab'); }, 400);
});
document.addEventListener('fullscreenchange', () => {
  if (tkKanScherm && !document.fullscreenElement && tk.bewaakt) tkWeg('scherm');
});
// Niet kopiëren, plakken of rechtsklikken in een beveiligde toets.
for (const ev of ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop']) {
  document.addEventListener(ev, e => { if (tk.bewaakt && !(ev === 'drop' && e.target.closest && e.target.closest('#tk-toets-paper'))) e.preventDefault(); });
}
// De leerkracht zet de beveiliging aan of uit terwijl de leerling werkt.
socket.on('tk-beveiligd', d => {
  const t = tk.taak;
  if (!d || !t || t.soort !== 'proef' || t.id !== d.id || t.klaar) return;
  t.beveiligd = !!d.aan;
  if (tk.opSlot && t.beveiligd) return;
  if (tk.scherm !== 'toets' || $('tk-toets-werk').classList.contains('hidden')) return;
  if (t.beveiligd) { tkBewaak(true); if (!tkInScherm()) tkSlot(false); }
  else { tkBewaak(false); tkUitScherm(); }
});

const tkSleutel = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
// De leerkracht opende de toets weer (of zette "op slot" uit).
socket.on('tk-ontgrendeld', d => {
  const t = tk.taak;
  if (d && t && t.id === d.id && (d.namen || []).some(n => tkSleutel(n) === tkSleutel(tk.naam))) tkVrij();
});

// ---------- Live ----------

// De leerkracht gaf of veranderde een taak: de lijst meteen bijwerken (niet midden in een taak).
// De leerkracht zet voorlezen aan of uit terwijl de leerling werkt: de vraag opnieuw tonen, met zijn antwoorden.
socket.on('tk-voorlees', d => {
  const t = tk.taak;
  if (!d || !t || t.soort !== 'proef' || t.id !== d.id || String(d.naam).toLowerCase() !== String(tk.naam).toLowerCase()) return;
  t.voorlees = !!d.aan;
  if (tk.scherm === 'toets' && !$('tk-toets-werk').classList.contains('hidden')) {
    if ($('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
    tkToetsPagina();
  }
});

// De leerkracht veranderde de keuzes van een taak (bv. punten tonen): een ingeleverde taak die open staat, toont het meteen.
socket.on('tk-keuzes', d => {
  if (d && tk.taak && tk.taak.id === d.id && tk.taak.klaar && tk.scherm !== 'lijst' && tk.scherm !== 'join') tkOpen(d.id);
  // Een andere tijdslimiet of einddatum: de klok bijwerken (zonder het werk opnieuw te tonen).
  else if (d && tk.taak && tk.taak.id === d.id && !tk.taak.klaar) {
    tkRest();
    // Op slot uitgezet terwijl hij wacht: hij mag meteen verder.
    if (tk.opSlot) socket.emit('tk-open', { id: d.id, naam: tk.naam }, res => { if (res && !res.error && !res.opSlot) tkVrij(); });
  }
});
socket.on('tk-nieuw', () => {
  if (tk.scherm === 'lijst') tkLijst();
  else tkNogOpen();
});
socket.on('connect', () => {
  hulpStand();
  if (tk.scherm === 'join' || tk.scherm === 'lijst') tkLijst();
  else tkNogOpen();
});

// De leerkracht sloot of wiste de taak die nu open staat (op deze pc of op een andere): meteen stoppen, met een melding.
// Wat de leerling al deed, is bewaard (elk antwoord gaat meteen naar de pc van de leerkracht).
function tkNogOpen() {
  const t = tk.taak;
  if (!t || t.klaar || !['blad', 'quiz', 'toets'].includes(tk.scherm)) return;
  socket.emit('tk-mijn', tk.naam, res => {
    if (!res || res.error || tk.taak !== t) return;
    const x = res.taken.find(y => y.id === t.id);
    // De tijd was om: de pc van de leerkracht leverde zijn werk in.
    if (x && !x.dicht && x.status === 'klaar') return tkTijdOmKlaar();
    if (x && !x.dicht) return;
    tkGesloten(!x);
  });
}
// ---------- Tijdslimiet en einddatum: de klok ----------
// De pc van de leerkracht zegt hoeveel tijd er nog is (de klok van een Chromebook kan afwijken). Op nul: alles wat
// nog niet verstuurd is, versturen en inleveren. De pc van de leerkracht levert sowieso in (ook als de Chromebook dicht ging).
function tkKlok(t) {
  clearInterval(tk.klokTimer);
  tk.klokTimer = null;
  tk.klokEinde = null;
  const ms = !t || t.klaar ? [] : [t.rest].filter(v => typeof v === 'number');
  // De einddatum telt mee als ze binnen het uur valt (anders is een klok alleen maar onrustig).
  if (t && !t.klaar && typeof t.totRest === 'number' && t.totRest < 3600000) ms.push(t.totRest);
  if (!ms.length) return $('tk-klok').classList.add('hidden');
  tk.klokEinde = Date.now() + Math.min(...ms);
  tk.klokTot = typeof t.rest !== 'number' || (typeof t.totRest === 'number' && t.totRest < t.rest);
  $('tk-klok').classList.remove('hidden');
  tkKlokTik();
  tk.klokTimer = setInterval(tkKlokTik, 1000);
}
function tkKlokTik() {
  const rest = Math.max(0, tk.klokEinde - Date.now());
  const s = Math.ceil(rest / 1000);
  const u = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const k = $('tk-klok');
  k.textContent = `⏱ ${u ? `${u}:${String(m).padStart(2, '0')}` : m}:${String(sec).padStart(2, '0')}`;
  k.classList.toggle('bijna', rest <= 60000);
  if (rest > 0) return;
  clearInterval(tk.klokTimer);
  tk.klokTimer = null;
  tkTijdOm();
}
function tkRest() {
  const t = tk.taak;
  if (!t) return;
  socket.emit('tk-rest', { id: t.id, naam: tk.naam }, res => {
    if (!res || res.error || tk.taak !== t) return;
    Object.assign(t, { tijd: res.tijd, rest: res.rest, tot: res.tot, totRest: res.totRest });
    tkKlok(t);
  });
}
function tkTijdOm() {
  const t = tk.taak;
  if (!t || t.klaar) return $('tk-klok').classList.add('hidden');
  // Een einddatum: de pc van de leerkracht sluit de taak zelf (iedereen tegelijk). Wat nog getypt werd, eerst doorsturen.
  if (t.soort === 'proef' && $('tk-toets-paper').pfFlush) $('tk-toets-paper').pfFlush();
  if (t.soort === 'oefenblad') {
    for (const el of $('tk-paper').querySelectorAll('input.ob-field, textarea.ob-field')) {
      if ((t.answers[el.dataset.field] || '') !== el.value) tkStuur(el.dataset.field, el.value);
    }
  }
  if (tk.klokTot || t.soort === 'quiz') return setTimeout(tkNogOpen, 6000);
  setTimeout(() => socket.emit('tk-inleveren', { id: t.id, naam: tk.naam }, res => {
    if (tk.taak !== t) return;
    if (!res || res.error) return tkNogOpen();
    tkTijdOmKlaar(res);
  }), 400);
}
function tkTijdOmKlaar(res) {
  tkBewaak(false);
  tkUitScherm();
  Voorlees.stop();
  tkKlok(null);
  tk.toetsGestart = false;
  Ui.melding('De tijd is om. Je werk is ingeleverd.');
  if (!res) return tkOpen(tk.taak.id);
  tk.taak = res;
  if (res.soort === 'proef') tkToets(res); else if (res.soort === 'oefenblad') tkBlad(res);
}

function tkGesloten(gewist) {
  // Eerst de beveiliging uit: het volledige scherm verlaten telt dan niet als "de toets verlaten".
  tkBewaak(false);
  tkUitScherm();
  Voorlees.stop();
  tk.taak = null;
  tkKlok(null);
  tkLijst();
  Ui.melding(gewist ? 'Je leerkracht wiste deze taak. Wat je al deed, is bewaard.' : 'Deze taak is gesloten. Wat je al deed, is bewaard.');
}

// Start de leerkracht een spel, dan tonen we een knop om mee te doen.
const tkSpellen = {};
socket.onAny((event, s) => {
  if (!s || typeof s !== 'object' || typeof s.phase !== 'string' || !/(^|-)state$/.test(event)) return;
  tkSpellen[event] = !['idle', 'einde', 'end', 'podium'].includes(s.phase);
  $('tk-start-banner').classList.toggle('hidden', !Object.values(tkSpellen).some(Boolean));
});

// ---------- Hulpknop (wens 25 nov, punt 9) ----------
// Stil hulp vragen: de leerkracht ziet een wachtrij, andere leerlingen zien niets. Nog eens tikken = intrekken.
tk.hulp = { gevraagd: false };
function hulpToon() {
  const aan = !!tk.naam && tk.scherm !== 'join';
  $('tk-hulp-blok').classList.toggle('hidden', !aan);
  if (!aan) return;
  const h = tk.hulp || {};
  $('tk-hulp').textContent = h.gevraagd ? '✋ Hulp gevraagd · intrekken' : '✋ Hulp vragen';
  $('tk-hulp').classList.toggle('on', !!h.gevraagd);
  $('tk-hulp').title = h.gevraagd ? 'Tik om je vraag in te trekken' : 'Hulp vragen: je naam komt op het scherm van de leerkracht';
  const info = h.gevraagd ? (h.plaats > 2 ? `De leerkracht komt zo. Er zijn nog ${h.plaats - 1} leerlingen voor jou.` : h.plaats === 2 ? 'De leerkracht komt zo. Er is nog 1 leerling voor jou.' : 'De leerkracht komt zo. Jij bent de volgende.') : '';
  $('tk-hulp-info').textContent = info;
  $('tk-hulp-info').classList.toggle('hidden', !info);
}
function hulpStand() {
  if (!tk.naam) return;
  socket.emit('hulp-stand', { naam: tk.naam }, r => { tk.hulp = r && !r.error ? r : { gevraagd: false }; hulpToon(); });
}
function hulpWaar() {
  const t = tk.taak;
  if (!t || !['blad', 'quiz', 'toets'].includes(tk.scherm)) return 'Mijn taken';
  return tk.scherm === 'toets' ? `${t.titel} · vraag ${(t.pos || 0) + 1}` : t.titel;
}
$('tk-hulp').addEventListener('click', () => {
  if (!tk.naam) return;
  if ((tk.hulp || {}).gevraagd) return socket.emit('hulp-weg', { naam: tk.naam }, r => { tk.hulp = r || { gevraagd: false }; hulpToon(); });
  socket.emit('hulp-vraag', { naam: tk.naam, waar: hulpWaar() }, r => {
    if (!r || r.error) return;
    tk.hulp = r;
    hulpToon();
  });
});
socket.on('hulp-stand', r => {
  const was = (tk.hulp || {}).gevraagd;
  tk.hulp = r || { gevraagd: false };
  hulpToon();
  if (was && r && r.geholpen) {
    $('tk-hulp-info').textContent = 'De leerkracht heeft je vraag afgevinkt.';
    $('tk-hulp-info').classList.remove('hidden');
    setTimeout(() => { if (!tk.hulp.gevraagd) $('tk-hulp-info').classList.add('hidden'); }, 6000);
  }
});

// Een tip van de leerkracht (Les › Live): bovenaan in een gouden balk, tot de leerling op OK tikt.
socket.on('tip', ({ tekst } = {}) => {
  if (!tekst) return;
  let balk = document.getElementById('tk-tip');
  if (!balk) {
    balk = document.createElement('div');
    balk.id = 'tk-tip';
    balk.className = 'tk-tip';
    balk.setAttribute('role', 'status');
    balk.innerHTML = '<span class="tk-tip-ic" aria-hidden="true">💡</span><div><strong>Tip van je leerkracht</strong><p></p></div><button type="button" class="gold">OK</button>';
    balk.querySelector('button').addEventListener('click', () => balk.remove());
    document.body.append(balk);
  }
  balk.querySelector('p').textContent = tekst;
  if (window.sfx && sfx.tick) try { sfx.tick(); } catch {}
});

// ---------- Reflectie na een toets (wens 25 nov, punt 10) ----------
// Algemeen (Jorn 26 nov): hoe zeker was je (3 smileys), wat was moeilijk, wat ging goed. Mag leeg blijven.
const refl = { zeker: null };
function tkReflectie(t) {
  const r = t.reflectie;
  $('tk-reflectie').classList.toggle('hidden', !r);
  if (!r) return;
  const g = r.gedaan || {};
  refl.zeker = g.zeker || null;
  $('tk-refl-tekst').value = g.tekst || '';
  $('tk-refl-goed').value = g.goed || '';
  $('tk-refl-ok').classList.toggle('hidden', !r.gedaan);
  $('tk-refl-stuur').textContent = r.gedaan ? 'Aanpassen' : 'Doorsturen';
  tkReflTeken();
}
function tkReflTeken() {
  for (const b of $('tk-refl-smileys').children) b.classList.toggle('on', Number(b.dataset.zeker) === refl.zeker);
}
$('tk-refl-smileys').addEventListener('click', e => {
  const b = e.target.closest('[data-zeker]');
  if (!b) return;
  refl.zeker = Number(b.dataset.zeker);
  tkReflTeken();
});
$('tk-refl-stuur').addEventListener('click', () => {
  const t = tk.taak;
  if (!t) return;
  socket.emit('tk-reflectie', { id: t.id, naam: tk.naam, zeker: refl.zeker, tekst: $('tk-refl-tekst').value, goed: $('tk-refl-goed').value }, res => {
    if (!res || res.error) return Ui.melding((res && res.error) || 'Dat lukte niet.');
    if (t.reflectie) t.reflectie.gedaan = res.reflectie;
    $('tk-refl-ok').classList.remove('hidden');
    $('tk-refl-stuur').textContent = 'Aanpassen';
  });
});
