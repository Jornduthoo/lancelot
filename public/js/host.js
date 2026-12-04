// Leerkrachtenscherm. Gebruikt ICONS, sfx en confetti uit fx.js.
const socket = io({ query: { role: 'host' } });
const $ = id => document.getElementById(id);
let state = null;
let prev = null;
let deadline = 0;
let introEnds = 0;
let shownIndex = -1;
let builtKey = null; // welke vraag nu als tegels op het bord staat
let lastRanks = new Map();

function esc(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

let view = 'home';
const VIEWS = ['home', 'idle', 'bibliotheek', 'opwarmer', 'results', 'settings', 'maker', 'editor', 'lobby', 'question', 'board', 'podium'];
// Schermen die de leerkracht zelf opent en die een statusupdate niet mag wegklikken.
const OWN_VIEWS = ['home', 'idle', 'bibliotheek', 'opwarmer', 'results', 'settings', 'maker', 'editor'];
// Tijdens het maken of bewerken van een quiz springen we nooit naar een lopend toernooi.
const EDITING = ['results', 'settings', 'maker', 'editor'];
const follow = name => { if (!EDITING.includes(view)) show(name); };

function show(name) {
  view = name;
  for (const s of VIEWS) $(s).classList.toggle('hidden', s !== name);
  window.scrollTo(0, 0);
  Ui.snelMarkeer();
}

// Browsers spelen pas geluid af na een klik; elke klik ontgrendelt het geluid.
document.addEventListener('click', () => sfx.unlock(), { once: true });
$('mute').innerHTML = Ui.ic(sfx.muted ? 'stil' : 'geluid');
$('mute').addEventListener('click', () => { $('mute').innerHTML = Ui.ic(sfx.toggle() ? 'stil' : 'geluid'); });

// Het logo brengt je altijd terug naar het startscherm met de vijf rijken.
$('brand').addEventListener('click', () => {
  if (window.instTerug && view === 'settings') { location.href = window.instTerug; return; }
  if (!OWN_VIEWS.includes(view)) return;
  show('home');
  openRealm('');
});
// Startscherm: enkel de vijf rijken. Een klik opent het rijk in hun plaats, met bovenaan "Alle rijken" om terug te gaan.
// Een rijk staat ook in het adres (/host#arena), zodat Terug in de browser en herladen gewoon werken.
// Store-versie: het vijfde blok heet "Mijn klas" (klaslijst, doelen, taken, resultaten) in plaats van De Kronieken.
// Meteen bij het laden, zodat ook /host#kronieken de juiste kop toont.
window.storeBlok = () => {
  const blok = document.querySelector('.realm[data-realm="kronieken"]');
  if (!blok || blok.dataset.store) return;
  blok.dataset.store = '1';
  blok.querySelector('img').src = '/img/icons/mijn-klas.webp';
  blok.querySelector('strong').textContent = 'Mijn klas';
  blok.querySelector('span').textContent = 'Je klaslijst, je doelen, taken per leerling en de resultaten.';
  blok.querySelector('em').textContent = 'Opvolgen';
  if (location.hash === '#kronieken') { $('rijk-kop-icoon').src = blok.querySelector('.tile-icon').src; $('rijk-kop-naam').textContent = 'Mijn klas'; }
};
if (window.LANCELOT_STORE) window.storeBlok();
function openRealm(id, scroll) {
  // Nieuwe indeling (Jorn 4 dec): Klas is één pagina (klaslijst, niveaus, toetsen mailen), geen tussenmenu met twee tegels naar hetzelfde.
  if (id === 'klas' && document.documentElement.dataset.indeling === 'nieuw') return void location.replace('/klas');
  const tegel = id && document.querySelector(`.realm[data-realm="${id}"]`);
  if (!tegel) id = '';
  for (const p of document.querySelectorAll('.realm-panel')) p.classList.toggle('hidden', p.id !== `realm-${id}`);
  $('home').classList.toggle('in-rijk', !!id);
  $('rijk-kop').classList.toggle('hidden', !id);
  if (id) {
    $('rijk-kop-icoon').src = tegel.querySelector('.tile-icon').src;
    $('rijk-kop-naam').textContent = tegel.querySelector('strong').textContent;
  }
  if (location.hash.slice(1) !== id) history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
  fillRows();
  Ui.snelMarkeer();
  if (scroll) window.scrollTo(0, 0);
}
// Snel naar (ui.js): Start of een rijk, vanuit elk scherm van deze pagina. Niet midden in een toernooi.
window.snelNaar = id => {
  if (!OWN_VIEWS.includes(view)) return Ui.melding('Het toernooi loopt nog. Stop het eerst met Stop toernooi.');
  show('home');
  if (location.hash.slice(1) !== id) history.pushState(null, '', id ? `#${id}` : location.pathname + location.search);
  openRealm(id);
  sfx.tick();
};
// Nieuwe indeling: Terug uit Spelen, Peilen of Klastools gaat naar Les (de deur waar je vandaan kwam).
const OUDER = { arena: 'les', tafel: 'les', wapenkamer: 'les', smidse: 'voorbereiden', kronieken: 'opvolgen' };
const nieuweIndeling = () => document.documentElement.dataset.indeling === 'nieuw';
$('rijk-terug').addEventListener('click', () => {
  const terug = nieuweIndeling() ? OUDER[location.hash.slice(1)] || '' : '';
  if (terug) history.pushState(null, '', `#${terug}`);
  openRealm(terug);
  sfx.tick();
});
addEventListener('hashchange', () => openRealm(location.hash.slice(1)));
// Elke rij tegels vol, zo gelijk mogelijk verdeeld. De Arena heeft per groep een eigen raster.
function fillRows() {
  // Tegels zo gelijk mogelijk over de rijen verdeeld (geen enkele lijkt belangrijker), elke rij vol;
  // een rij met één tegel minder heeft net iets bredere tegels.
  for (const grid of document.querySelectorAll('.realm-panel:not(.hidden) .modules')) {
    // Een brede balk (zoals het Klaseiland) neemt een hele rij: die telt niet mee.
    const tiles = [...grid.children].filter(t => !t.classList.contains('balk') && !t.classList.contains('weg'));
    for (const t of tiles) t.style.gridColumn = '';
    grid.style.gridTemplateColumns = '';
    const n = tiles.length;
    if (!n) continue;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const max = Math.max(1, Math.min(n, Math.floor((grid.clientWidth + gap) / (200 + gap))));
    // Gelijk verdeeld over de rijen: 8 tegels worden 4 + 4, 18 worden 5 + 5 + 4 + 4. Hoogstens één tegel verschil.
    const rijen = Math.ceil(n / max);
    const basis = Math.floor(n / rijen), extra = n % rijen;
    const cols = basis + (extra ? 1 : 0);
    // De kortere rijen (onderaan) vullen ook de hele breedte: hun tegels zijn net iets breder.
    // Daarvoor cols × basis smalle kolommen: een volle rij neemt er per tegel basis, een kortere rij cols.
    const kort = extra ? basis : cols;
    grid.style.gridTemplateColumns = `repeat(${cols * kort}, minmax(0, 1fr))`;
    tiles.forEach((t, i) => { t.style.gridColumn = `span ${i < extra * cols || !extra ? kort : cols}`; });
    for (const b of grid.querySelectorAll(':scope > .balk')) b.style.gridColumn = '1 / -1';
  }
}
addEventListener('resize', fillRows);
// Knop QR-code: de QR-code van het adres uit de lobby, groot op het bord. Meerdere adressen? Dan wissel je eronder;
// de keuze geldt ook voor de lobby (address.js) en wordt onthouden.
let qrLijst = [];
let qrIp = '';
const qrIpVan = a => a.url.replace(/^http:\/\//, '').replace(/:\d+$/, '');
function toonQr() {
  const a = qrLijst.find(x => qrIpVan(x) === qrIp) || qrLijst[0];
  $('qr-groot').innerHTML = a ? a.qr : '';
  $('qr-url').textContent = a ? a.url : 'Geen netwerk gevonden';
  const box = $('qr-adressen');
  box.innerHTML = '';
  if (qrLijst.length < 2) return;
  box.append('Werkt dit adres niet? Kies een ander: ');
  for (const x of qrLijst) {
    const b = document.createElement('button');
    b.className = 'secondary address-choice' + (x === a ? ' on' : '');
    b.textContent = x.name ? `${qrIpVan(x)} · ${x.name}` : qrIpVan(x);
    b.addEventListener('click', () => {
      qrIp = qrIpVan(x);
      toonQr();
      try { localStorage.setItem('lancelot-address', qrIp); } catch {}
      socket.emit('choose-address', qrIp);
    });
    box.append(b);
  }
}
socket.on('addresses', list => {
  qrLijst = list || [];
  if ($('qr-venster').open) toonQr();
});
$('qr-open').addEventListener('click', () => {
  qrIp = ($('join-url').textContent || '').replace(/^http:\/\//, '').replace(/:\d+$/, '');
  toonQr();
  if (!$('qr-venster').open) $('qr-venster').showModal();
});
$('qr-dicht').addEventListener('click', () => $('qr-venster').close());
// Klik naast het venster sluit het ook.
$('qr-venster').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
});
document.querySelector('[data-realm="arena"] .tag').textContent = `De Arena · ${document.querySelectorAll('#realm-arena .module').length} spellen`;
// Een tegel toont één zin. De hele uitleg blijft staan als je met de muis op de tegel blijft hangen.
for (const span of document.querySelectorAll('.module > span')) {
  const heel = (window.I18n ? I18n.t(span.textContent) : span.textContent).trim();
  const kort = /^.+?[.!?](?=\s|$)/.exec(heel);
  if (!kort || kort[0].length >= heel.length) continue;
  span.dataset.geenVertaling = '';
  span.textContent = kort[0];
  span.parentElement.title = heel;
}
for (const t of document.querySelectorAll('.realm')) t.addEventListener('click', () => { history.pushState(null, '', `#${t.dataset.realm}`); openRealm(t.dataset.realm, true); sfx.tick(); });
addEventListener('popstate', () => openRealm(location.hash.slice(1)));
openRealm(location.hash.slice(1));

document.querySelector('[data-module="toernooi"]').addEventListener('click', () => show('idle'));
document.querySelector('[data-module="rondetafel"]').addEventListener('click', () => { location.href = '/rondetafel'; });
document.querySelector('[data-module="zonnewijzer"]').addEventListener('click', () => { location.href = '/zonnewijzer'; });
document.querySelector('[data-module="inbeeld"]').addEventListener('click', () => { location.href = '/inbeeld'; });
document.querySelector('[data-module="zegelrol"]').addEventListener('click', () => { location.href = '/zegelrol'; });
document.querySelector('[data-module="postduif"]').addEventListener('click', () => { location.href = '/postduif'; });
document.querySelector('[data-module="kronieken"]').addEventListener('click', () => { location.href = '/kronieken'; });
document.querySelector('[data-module="reeks"]').addEventListener('click', () => { location.href = '/reeks'; });
document.querySelector('[data-module="proef"]').addEventListener('click', () => { location.href = '/proef'; });
document.querySelector('[data-module="runenraadsel"]').addEventListener('click', () => { location.href = '/runenraadsel'; });
document.querySelector('[data-module="ontdek"]').addEventListener('click', () => { location.href = '/ontdek-beheer'; });
document.querySelector('[data-module="klaseiland"]').addEventListener('click', () => { location.href = '/klaseiland'; });
document.querySelector('[data-module="toren"]').addEventListener('click', () => { location.href = '/toren'; });
document.querySelector('[data-module="schattenjacht"]').addEventListener('click', () => { location.href = '/schattenjacht'; });
document.querySelector('[data-module="laserslag"]').addEventListener('click', () => { location.href = '/laserslag'; });
document.querySelector('[data-module="ridderrace"]').addEventListener('click', () => { location.href = '/ridderrace'; });
document.querySelector('[data-module="kristalroof"]').addEventListener('click', () => { location.href = '/kristalroof'; });
document.querySelector('[data-module="verrader"]').addEventListener('click', () => { location.href = '/verrader'; });
document.querySelector('[data-module="burchtbouwers"]').addEventListener('click', () => { location.href = '/burchtbouwers'; });
document.querySelector('[data-module="duel"]').addEventListener('click', () => { location.href = '/duel'; });
document.querySelector('[data-module="packnight"]').addEventListener('click', () => { location.href = '/packnight'; });
document.querySelector('[data-module="neonduel"]').addEventListener('click', () => { location.href = '/neonduel'; });
document.querySelector('[data-module="leraarbaas"]').addEventListener('click', () => { location.href = '/leraarbaas'; });
document.querySelector('[data-module="strijdrossen"]').addEventListener('click', () => { location.href = '/strijdrossen'; });
document.querySelector('[data-module="cybergalaga"]').addEventListener('click', () => { location.href = '/cybergalaga'; });
document.querySelector('[data-module="bomberknight"]').addEventListener('click', () => { location.href = '/bomberknight'; });
document.querySelector('[data-module="gauntlet"]').addEventListener('click', () => { location.href = '/gauntlet'; });
document.querySelector('[data-module="royale"]').addEventListener('click', () => { location.href = '/ridder-royale'; });
document.querySelector('[data-module="sterrenvreter"]').addEventListener('click', () => { location.href = '/sterrenvreter'; });
document.querySelector('[data-module="poortwacht"]').addEventListener('click', () => { location.href = '/poortwacht'; });
document.querySelector('[data-module="neonvlucht"]').addEventListener('click', () => { location.href = '/neonvlucht'; });
document.querySelector('[data-module="robomol"]').addEventListener('click', () => { location.href = '/robomol'; });
document.querySelector('[data-module="kerker"]').addEventListener('click', () => { location.href = '/kerker'; });
document.querySelector('[data-module="hofschilder"]').addEventListener('click', () => { location.href = '/hofschilder'; });
document.querySelector('[data-module="robopaarden"]').addEventListener('click', () => { location.href = '/robopaarden'; });
document.querySelector('[data-module="diepboor"]').addEventListener('click', () => { location.href = '/diepboor'; });
document.querySelector('[data-module="raketridder"]').addEventListener('click', () => { location.href = '/raketridder'; });
document.querySelector('[data-module="splijtzwaard"]').addEventListener('click', () => { location.href = '/splijtzwaard'; });
document.querySelector('[data-module="wankelwagen"]').addEventListener('click', () => { location.href = '/wankelwagen'; });
document.querySelector('[data-module="plasmapoort"]').addEventListener('click', () => { location.href = '/plasmapoort'; });
document.querySelector('[data-module="tuimelridder"]').addEventListener('click', () => { location.href = '/tuimelridder'; });
document.querySelector('[data-module="hooibergjacht"]').addEventListener('click', () => { location.href = '/hooibergjacht'; });
document.querySelector('[data-module="zwermwacht"]').addEventListener('click', () => { location.href = '/zwermwacht'; });
document.querySelector('[data-module="banierveld"]').addEventListener('click', () => { location.href = '/banierveld'; });
document.querySelector('[data-module="haakridder"]').addEventListener('click', () => { location.href = '/haakridder'; });
document.querySelector('[data-module="kegelridder"]').addEventListener('click', () => { location.href = '/kegelridder'; });
document.querySelector('[data-module="kolkridder"]').addEventListener('click', () => { location.href = '/kolkridder'; });
document.querySelector('[data-module="neoncamelot"]').addEventListener('click', () => { location.href = '/neoncamelot'; });
document.querySelector('[data-module="titanenstrijd"]').addEventListener('click', () => { location.href = '/titanenstrijd'; });
document.querySelector('[data-module="ridderslang"]').addEventListener('click', () => { location.href = '/ridderslang'; });
document.querySelector('[data-module="burchtstorm"]').addEventListener('click', () => { location.href = '/burchtstorm'; });
document.querySelector('[data-module="pixelridder"]').addEventListener('click', () => { location.href = '/pixelridder'; });
document.querySelector('[data-module="rijk"]').addEventListener('click', () => { location.href = '/rijk'; });
document.querySelector('[data-module="kringgesprek"]').addEventListener('click', () => { location.href = '/kringgesprek'; });
for (const t of document.querySelectorAll('[data-wk]')) t.addEventListener('click', () => { location.href = `/wapenkamer#${t.dataset.wk}`; });
// De tegels in de vier deuren (nieuwe indeling): naar een pagina, in een nieuw tabblad, een bestaande knop, of een rijk.
for (const t of document.querySelectorAll('[data-ga]')) t.addEventListener('click', () => { location.href = t.dataset.ga; });
for (const t of document.querySelectorAll('[data-nieuw-tab]')) t.addEventListener('click', () => { window.open(t.dataset.nieuwTab, '_blank'); });
for (const t of document.querySelectorAll('[data-klik]')) t.addEventListener('click', () => $(t.dataset.klik).click());
for (const t of document.querySelectorAll('[data-rijk-link]')) t.addEventListener('click', () => { history.pushState(null, '', `#${t.dataset.rijkLink}`); openRealm(t.dataset.rijkLink, true); sfx.tick(); });
document.querySelector('[data-module="oefenblad"]').addEventListener('click', () => { location.href = '/oefenblad'; });

function loadQuiz(file) {
  loadGame('load', file, res => {
    $('load-error').textContent = res.error || '';
    if (!res.error) show('lobby');
  });
}

// /host?map=Voorkennis (knop "Voorkennis peilen" in De Ronde Tafel): meteen de quizlijst, in die map.
const startMap = new URLSearchParams(location.search).get('map') || '';
if (startMap) show('idle');
// /host?quiz=… (vanuit De Kronieken): die quiz meteen in de lobby van het Toernooi (QuizList laadt hem).
if (new URLSearchParams(location.search).get('quiz')) show('idle');

QuizList.mount($('quiz-list'), {
  startFolder: startMap,
  go: 'Speel ▶',
  play: q => loadQuiz(q.file),
  edit: q => { quizBase = 'idle'; editQuiz(q.file); },
  remove: async q => {
    if (!await Ui.vraag(`"${q.title}" verwijderen?`)) return;
    socket.emit('delete', q.file, res => { $('load-error').textContent = res.error || ''; });
  },
});

// De quizbibliotheek: klikken op een quiz opent hem om te bewerken.
QuizList.mount($('lib-list'), {
  beheer: true,
  errorId: 'lib-error',
  go: 'Bewerken',
  play: q => { quizBase = 'bibliotheek'; editQuiz(q.file); },
  buttons: [{ label: '▶ Speel', cls: 'speel', hoofd: true, title: 'Speel deze quiz: kies daarna het spel', click: q => window.ArenaKies.open(q) }, { label: '📋 Als taak', cls: 'taak', title: 'Geef deze quiz als taak aan een of meer leerlingen', click: q => { location.href = `/taken?soort=quiz&file=${encodeURIComponent(q.file)}`; } }],
});

// ---------- Lobby ----------
let proefStart = new URLSearchParams(location.search).get('proef') === '1';

function renderLobby() {
  const n = state.ranking.length;
  $('player-count').textContent = n;
  $('player-word').textContent = n === 1 ? 'ridder' : 'ridders';
  $('start').disabled = n === 0;
  // Het proefspel van de eerste start (/host?quiz=…&proef=1): zodra de drie proefridders binnen zijn, begint het vanzelf.
  if (proefStart && n >= 3 && view === 'lobby') { proefStart = false; setTimeout(() => { if (view === 'lobby') $('start').click(); }, 1800); }
  const known = new Set([...$('names').children].map(el => el.dataset.id));
  const current = new Set(state.ranking.map(p => p.id));
  for (const el of [...$('names').children]) if (!current.has(el.dataset.id)) el.remove();
  for (const p of state.ranking) {
    if (known.has(p.id)) continue;
    const el = document.createElement('span');
    el.className = 'name';
    el.dataset.id = p.id;
    el.textContent = p.name;
    el.title = 'Verwijderen';
    el.addEventListener('click', () => socket.emit('kick', p.id));
    $('names').appendChild(el);
    if (prev && prev.phase === 'lobby') sfx.join();
  }
}

// ---------- Vraag ----------

const RING = 2 * Math.PI * 42;
$('ring-fill').style.strokeDasharray = RING;

function renderQuestion() {
  const q = state.question;
  const phase = state.phase;
  const revealed = phase === 'reveal';
  const fresh = shownIndex !== state.index;
  $('q-progress').textContent = `RONDE ${state.index + 1} / ${state.total}${state.niveaus ? ' · 🪶🛡️⚔️ elk op zijn niveau' : ''}`;
  $('q-text').textContent = q.question;
  $('q-answered').textContent = `${state.answered} / ${state.ranking.length} geantwoord`;

  $('intro').classList.toggle('hidden', phase !== 'intro');
  $('ring').style.visibility = phase === 'question' ? 'visible' : 'hidden';
  $('q-answers').classList.toggle('hidden', phase === 'intro');
  $('reveal').classList.toggle('hidden', phase !== 'question');
  $('to-board').classList.toggle('hidden', !revealed);
  $('next').classList.toggle('hidden', !revealed);
  $('next').textContent = state.index + 1 >= state.total ? 'Naar de eindstand' : 'Volgende ronde';

  if (phase === 'intro') {
    if (fresh) {
      shownIndex = state.index;
      $('q-answers').innerHTML = '';
      builtKey = null;
      sfx.whoosh();
      const fill = $('intro-fill');
      fill.style.transition = 'none';
      fill.style.transform = 'scaleX(1)';
      introEnds = Date.now() + state.introRemaining;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        fill.style.transition = `transform ${state.introRemaining}ms linear`;
        fill.style.transform = 'scaleX(0)';
      }));
    }
    return;
  }

  // Antwoordtegels opbouwen zodra de vraag opengaat (of na herladen van de pagina).
  // De sleutel hoort bij de vraag zelf, zodat er nooit tegels van een vorige quiz blijven staan.
  const key = JSON.stringify([state.title, state.index, q.question, q.answers]);
  if (builtKey !== key) {
    builtKey = key;
    $('q-answers').innerHTML = q.answers.map((a, i) => `
      <div class="answer a${i} enter" style="animation-delay:${i * 90}ms">
        ${ICONS[i]}<span>${esc(a)}</span><span class="count"></span><div class="fillbar"></div>
      </div>`).join('');
    if (phase === 'question') sfx.go();
  }
  // Een getalvraag: de leerlingen typen het getal, dus de antwoorden staan pas bij de onthulling op het bord.
  $('q-answers').classList.toggle('getal', q.typ === 'getal');
  $('q-uitleg').classList.toggle('hidden', !state.uitleg);
  $('q-uitleg').textContent = state.uitleg || '';

  if (phase === 'question') {
    deadline = Date.now() + state.remaining;
    return;
  }

  // Onthulling: goede tegel laten oplichten, staafjes laten groeien.
  const tiles = [...$('q-answers').children];
  const total = Math.max(1, state.counts.reduce((a, b) => a + b, 0));
  tiles.forEach((tile, i) => {
    tile.classList.remove('enter');
    tile.classList.toggle('dim', i !== state.correct);
    tile.classList.toggle('right', i === state.correct);
    tile.querySelector('.count').textContent = state.counts[i];
    requestAnimationFrame(() => { tile.querySelector('.fillbar').style.transform = `scaleX(${state.counts[i] / total})`; });
  });
  if (prev && prev.phase === 'question') sfx.gong();
}

// Klok rond de vraag, met tikjes in de laatste vijf seconden.
let lastSecond = null;
setInterval(() => {
  if (!state || state.phase !== 'question' || view !== 'question') return;
  const left = Math.max(0, deadline - Date.now());
  const secs = Math.ceil(left / 1000);
  const total = state.question.time * 1000;
  $('timer').textContent = secs;
  $('ring-fill').style.strokeDashoffset = RING * (1 - left / total);
  $('ring').classList.toggle('low', secs <= 5);
  if (secs !== lastSecond && secs <= 5 && secs > 0) sfx.tick(secs <= 3);
  lastSecond = secs;
}, 100);

// ---------- Scorebord ----------

function renderBoard() {
  const top = state.ranking.slice(0, 6);
  const list = $('top');
  // FLIP: oude posities onthouden, nieuwe tekenen en dan laten verschuiven.
  const before = new Map([...list.children].map(li => [li.dataset.id, li.getBoundingClientRect().top]));
  list.innerHTML = top.map((p, i) => {
    const gain = state.lastPoints[p.id] || 0;
    return `<li data-id="${esc(p.id)}"><span class="pos">${i + 1}</span><span>${esc(p.name)}</span>
      <span class="gain">${gain ? `+${gain}` : ''}</span><span class="pts">${p.score}</span></li>`;
  }).join('');
  const rows = [...list.children];
  rows.forEach((li, i) => {
    const oldRank = lastRanks.get(li.dataset.id);
    const fromTop = before.get(li.dataset.id);
    const shift = fromTop !== undefined
      ? fromTop - li.getBoundingClientRect().top
      : oldRank !== undefined ? (oldRank - i) * (li.offsetHeight + 10) : 40;
    li.animate([{ transform: `translateY(${shift}px)`, opacity: oldRank === undefined && fromTop === undefined ? 0 : 1 }, { transform: 'none', opacity: 1 }],
      { duration: 900, delay: 150 + i * 60, easing: 'cubic-bezier(.2,1,.3,1)', fill: 'backwards' });
  });
  lastRanks = new Map(state.ranking.map((p, i) => [p.id, i]));
  $('board-progress').textContent = `Na ronde ${state.index + 1} van ${state.total}`;
  $('board-next').textContent = state.index + 1 >= state.total ? 'Naar de eindstand' : 'Volgende ronde';
  sfx.swoosh();
}

$('to-board').addEventListener('click', () => { renderBoard(); show('board'); });

// ---------- Podium ----------

// Resultaten in mappen, zoals Mijn quizzen: een nieuw resultaat komt vanzelf in de map van zijn quiz, oefenblad of toets.
ItemList.mount($('results-list'), {
  kind: 'resultaat',
  errorId: 'results-error',
  go: 'Download',
  play: q => {
    const a = document.createElement('a');
    a.href = `/resultaten/${encodeURIComponent(q.file)}`;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  },
  remove: async q => {
    if (!await Ui.vraag(`"${q.title}" (${q.datum}) verwijderen? Het blijft nog 30 dagen in de map _prullenbak.`)) return;
    socket.emit('lib-remove', { kind: 'resultaat', files: [q.file] }, res => { $('results-error').textContent = (res && res.error) || ''; });
  },
});

$('open-results').addEventListener('click', () => show('results'));
// Instellingen in tabbladen; het laatst gekozen tabblad komt terug.
// Vanaf elke pagina (snelmenu ⚙️) en vanuit Junior: /host?instellingen opent meteen de instellingen,
// /host?instellingen=gegevens meteen dat tabblad. Met &terug=/pagina brengt Terug je naar die pagina (geen omweg via het startscherm).
const instParams = new URLSearchParams(location.search);
if (instParams.has('instellingen')) {
  const instTab = instParams.get('instellingen');
  if (instTab) { try { localStorage.setItem('lancelot-instellingen-tab', instTab); } catch {} }
  const terug = instParams.get('terug') || '';
  // Alleen een pagina van LANcelot zelf (begint met één /), nooit een ander adres.
  window.instTerug = /^\/(?!\/)/.test(terug) && !/^\/host(\?|#|$)/.test(terug) ? terug : null;
  // Vanuit Junior: geen LANcelot-knoppen bovenaan, het logo en Terug gaan terug naar Junior.
  if (window.instTerug && /^\/junior/.test(window.instTerug)) document.body.classList.add('inst-vanuit-junior');
  if (window.instTerug) $('brand').title = 'Terug';
  $('home').classList.add('hidden');
  // Pas als alle scripts geladen zijn (maker.js zet de knop klaar).
  document.addEventListener('DOMContentLoaded', () => $('open-settings').click());
}
Ui.tabs($('set-tabs'), 'lancelot-instellingen-tab');
// Mijn klas opent op Opvolgen: wie deed wat en de punten (één plek per vraag). Zonder klaslijst: eerst Klas.
$('open-klas').addEventListener('click', () => { location.href = '/opvolgen?start=1'; });
$('open-taken').addEventListener('click', () => { location.href = '/taken'; });
socket.on('zekerheid', on => { $('zekerheid').checked = on; });
$('zekerheid').addEventListener('change', e => socket.emit('zekerheid', e.target.checked));
for (const b of document.querySelectorAll('.open-folder')) {
  b.addEventListener('click', () => socket.emit('open-results-folder'));
}

function renderPodium() {
  const saved = $('results-saved');
  saved.innerHTML = '';
  if (state.resultsFile) {
    saved.append('Resultaten opgeslagen. ');
    const link = document.createElement('a');
    link.href = `/resultaten/${encodeURIComponent(state.resultsFile)}`;
    link.download = state.resultsFile;
    link.textContent = 'Download voor Excel';
    saved.append(link);
  }
  const [p1, p2, p3] = state.ranking;
  const pillar = (p, n) => p ? `<div class="pillar p${n}">
      ${n === 1 ? `<div class="crown">${CROWN}</div>` : ''}
      <div class="who">${esc(p.name)}</div><div class="pts">${p.score} punten</div>
      <div class="block">${n}</div></div>` : '';
  $('podium-blocks').innerHTML = pillar(p2, 2) + pillar(p1, 1) + pillar(p3, 3);
  $('final').innerHTML = state.ranking.slice(3)
    .map((p, i) => `<li><span class="pos">${i + 4}</span><span>${esc(p.name)}</span><span></span><span class="pts">${p.score}</span></li>`).join('');

  // Eerst plek 3, dan 2, en na tromgeroffel de winnaar.
  const rise = (n, delay) => setTimeout(() => {
    const el = document.querySelector(`.pillar.p${n}`);
    if (el) el.classList.add('up');
  }, delay);
  sfx.drumroll(2.6);
  rise(3, 300);
  rise(2, 1300);
  rise(1, 2700);
  setTimeout(() => { sfx.fanfare(); confetti(5000); }, 2900);
}

// ---------- Stoppen ----------

$('stop').addEventListener('click', async () => {
  if (!await Ui.vraag('Toernooi stoppen en terug naar de quizlijst?')) return;
  socket.emit('stop', null, res => {
    const note = $('stopped');
    note.innerHTML = '';
    note.append('Toernooi gestopt.');
    if (res && res.file) {
      note.append(' De resultaten tot nu toe zijn bewaard. ');
      const link = document.createElement('a');
      link.href = `/resultaten/${encodeURIComponent(res.file)}`;
      link.download = res.file;
      link.textContent = 'Download voor Excel';
      note.append(link);
    }
    note.classList.remove('hidden');
    show('idle');
  });
});

// ---------- Status van de server ----------

socket.on('state', s => {
  prev = state;
  state = s;
  $('status').textContent = s.title ? `Toernooi · ${s.title}` : 'Leerkrachtenscherm';
  $('stop').classList.toggle('hidden', !['lobby', 'intro', 'question', 'reveal'].includes(s.phase));
  if (s.phase !== 'idle') $('stopped').classList.add('hidden');

  if (s.phase === 'idle') {
    shownIndex = -1;
    builtKey = null;
    $('q-answers').innerHTML = '';
    lastRanks = new Map();
    if (!OWN_VIEWS.includes(view)) show('idle');
  }
  if (s.phase === 'lobby') {
    if (!prev || prev.phase !== 'lobby') { $('names').innerHTML = ''; lastRanks = new Map(); shownIndex = -1; builtKey = null; $('q-answers').innerHTML = ''; }
    renderLobby();
    follow('lobby');
  }
  if (['intro', 'question', 'reveal'].includes(s.phase)) {
    renderQuestion();
    // Op het scorebord blijven staan tot de leerkracht verder klikt.
    if (!(view === 'board' && s.phase === 'reveal')) follow('question');
  }
  if (s.phase === 'podium' && (!prev || prev.phase !== 'podium' || view !== 'podium')) {
    follow('podium');
    renderPodium();
  }
});

$('start').addEventListener('click', () => socket.emit('start'));
$('reveal').addEventListener('click', () => socket.emit('reveal'));
$('next').addEventListener('click', () => socket.emit('next'));
$('board-next').addEventListener('click', () => socket.emit('next'));
$('restart').addEventListener('click', () => socket.emit('restart'));
$('close').addEventListener('click', () => socket.emit('close'));
// Na het podium: toernooi echt afsluiten (resultaten zijn al bewaard) en terug naar het startscherm.
$('podium-stop').addEventListener('click', () => socket.emit('stop', null, () => { location.href = '/host'; }));

// Startscherm: lopen er toetsen of moet je nog verbeteren? Eén klik naar De Proef (bij één toets meteen die toets).
let vandaagAan = true;
socket.on('pf-afnames', lijst => {
  const b = $('toets-banier');
  if (!b) return;
  // Staat "Vandaag" aan, dan staan de toetsen daar (één blok op het startscherm).
  if (vandaagAan && $('vandaag')) return b.classList.add('hidden');
  // Wie nu bezig is, of open vragen van de laatste twee weken (een oude afname laat je niet eeuwig op het startscherm staan).
  const nu = (lijst || []).filter(a => a.bezig || (a.open && Date.now() - Date.parse(a.datum) < 14 * 864e5));
  b.classList.toggle('hidden', !nu.length);
  if (!nu.length) return;
  const bezig = nu.reduce((n, a) => n + (a.bezig || 0), 0);
  const open = nu.reduce((n, a) => n + (a.open || 0), 0);
  const delen = [];
  if (bezig) delen.push(`${bezig} ${bezig === 1 ? 'leerling' : 'leerlingen'} bezig`);
  if (open) delen.push(`${open} ${open === 1 ? 'antwoord' : 'antwoorden'} te verbeteren`);
  $('toets-banier-tekst').textContent = `📝 ${nu.length === 1 ? nu[0].title : `${nu.length} toetsen`}: ${delen.join(' · ')}`;
  // Eén toets die nu loopt (als taak): meteen live meevolgen. Anders naar het verbeteren.
  // Alleen als er nu echt iemand aan werkt (iets deed in de laatste minuten), niet bij een oude, half gemaakte toets.
  const live = nu.length === 1 && nu[0].nu && nu[0].taak;
  b.href = live ? `/taken?live=${encodeURIComponent(nu[0].taak)}` : nu.length === 1 ? `/proef?verbeter=${encodeURIComponent(nu[0].file)}` : '/proef#resultaten';
  // 📡 Live opent hier een kader (live-kaders.js), niet de pagina Taken.
  b.dataset.live = live ? nu[0].taak : '';
  b.dataset.titel = live ? nu[0].title : '';
  b.querySelector('b').textContent = live ? '📡 Live ▶' : 'Bekijk ▶';
});

// 📡 Live in zwevende kaders op het startscherm (Jorn 26 nov): de gouden balk en Vandaag openen ze hier.
// Nieuwe indeling (Jorn 4 dec, "alles op één plek"): Live is enkel Les › Live; geen zwevende kaders meer.
const NIEUWE_INDELING = document.documentElement.dataset.indeling === 'nieuw';
const openLive = (id, titel) => (NIEUWE_INDELING ? window.open(`/live?taak=${encodeURIComponent(id)}`, '_blank') : LiveKaders.open(id, titel));
if (NIEUWE_INDELING && $('toets-banier')) {
  $('toets-banier').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.live) return;
    e.preventDefault();
    openLive(b.dataset.live);
  });
} else if (window.LiveKaders && $('toets-banier')) {
  LiveKaders.init(socket);
  $('toets-banier').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.live) return;
    e.preventDefault();
    LiveKaders.open(b.dataset.live, b.dataset.titel);
  });
}

// ---------- Vandaag (wensenlijst 20 nov, punt 9) ----------
// Wat er vandaag verschijnt (met "Nu al geven"), welke toetsen nog te verbeteren zijn en wie iets van de
// vorige dagen nog niet af heeft. Alleen wat er is; leeg of uitgezet (Instellingen › Taken) = niet getoond.
(() => {
  if (!$('vandaag')) return;
  const SOORT = { oefenblad: '📄', quiz: '❓', proef: '📝' };
  const dagNaam = iso => new Date(iso).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
  const maak = (tag, cls, tekst) => { const e = document.createElement(tag); if (cls) e.className = cls; if (tekst !== undefined) e.textContent = tekst; return e; };
  const MAX_NAMEN = 8;
  const LEEG_WEG = 'lancelot-vandaag-leeg-weg';
  const vandaagDag = () => new Date().toDateString();
  // Ingeklapt of open: deze pc onthoudt wat je laatst koos (Jorn 24 nov: lange lijst duwde de tegels weg).
  const DICHT = 'lancelot-vandaag-dicht';
  const isDicht = () => { try { return localStorage.getItem(DICHT) === '1'; } catch { return false; } };
  function zetDicht(dicht) {
    $('vandaag').classList.toggle('dicht', dicht);
    $('vandaag-klap').setAttribute('aria-expanded', String(!dicht));
  }
  // 📡 Live: opent hier op het startscherm een zwevend kader (live-kaders.js), meteen, zonder naar Taken te gaan.
  function liveKnop(id, titel) {
    const l = maak('button', 'gold', '📡 Live');
    l.type = 'button';
    l.title = 'Live meevolgen: wie op welke vraag zit, wie vastzit en wie klaar is';
    l.addEventListener('click', () => openLive(id, titel));
    return l;
  }
  function blok(id, items, rij) {
    const b = $(id);
    b.classList.toggle('hidden', !items.length);
    const ul = b.querySelector('ul');
    ul.replaceChildren(...items.map(rij));
  }
  // De dag uit de weekplanning (De Zonnewijzer, wens 4 dec): per les de tijd, het vak, de titel en de knoppen
  // (bordboek, links, quiz, toets...). Het lesuur van nu licht op. Zo is een aparte dagpresentatie niet meer nodig.
  let laatstePlan = null;
  const minVan = t => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + m; };
  function knoppenRij(knoppen) {
    const rij = maak('span', 'vd-knoppen');
    for (const k of knoppen) {
      const a = maak('a', 'button secondary', k.tekst);
      a.href = k.href;
      if (k.extern) { a.target = 'lancelot-bordboek'; a.rel = 'noopener'; }
      rij.append(a);
    }
    return rij;
  }
  function tekenDagplan(plan) {
    laatstePlan = plan || null;
    const nu = new Date().getHours() * 60 + new Date().getMinutes();
    blok('vandaag-dagplan', plan ? plan.items : [], x => {
      const li = maak('li', `vd-les${x.gepland ? '' : ' vd-vrij'}${x.soort === 'tussendoor' ? ' tussendoor' : ''}`);
      if (x.van && x.tot && nu >= minVan(x.van) && nu < minVan(x.tot)) li.classList.add('nu');
      else if (x.tot && nu >= minVan(x.tot)) li.classList.add('voorbij');
      const s = maak('span', 'vd-wat');
      s.append(maak('b', 'vd-tijd', x.van || '⋯'), ' ');
      if (x.vak) s.append(`${x.vak}${x.titel ? ' · ' : ''}`);
      if (x.titel) s.append(maak('strong', '', x.titel));
      // Ronde 2: een blok dat overlapt of geen einduur heeft, blijft zichtbaar met een ⚠.
      if (x.let_op) { const w = maak('span', 'vd-let-op', ' ⚠'); w.title = x.let_op.join(' '); s.append(w); }
      li.append(s);
      if (x.knoppen.length) li.append(knoppenRij(x.knoppen));
      if (x.onderdelen.length) {
        const ol = maak('ol', 'vd-delen');
        for (const o of x.onderdelen) {
          const r = maak('li');
          r.append(maak('span', '', `${o.titel || '…'}${o.minuten ? ` · ${o.minuten} min` : ''}`));
          if (o.knoppen.length) r.append(knoppenRij(o.knoppen));
          ol.append(r);
        }
        li.append(ol);
      }
      return li;
    });
  }
  // Elke minuut: het lesuur van nu opschuiven.
  setInterval(() => { if (laatstePlan && !document.hidden) tekenDagplan(laatstePlan); }, 60000);
  function teken(d) {
    const v = $('vandaag');
    if (d && !d.error) {
      const aan = !d.uit;
      // Vandaag uitgezet: dan toont de gouden balk de toetsen weer.
      if (aan !== vandaagAan) { vandaagAan = aan; socket.emit('pf-afnames', null, l => socket.listeners('pf-afnames').forEach(f => f(l))); }
    }
    if (!d || d.error || d.uit) return v.classList.add('hidden');
    // Niets te melden: één korte regel, zodat je ziet dat het werkt (verbeterpunten 20 nov, 10). ✕ verbergt hem voor vandaag.
    const leegWeg = (() => { try { return localStorage.getItem(LEEG_WEG) === vandaagDag(); } catch { return false; } })();
    v.classList.toggle('leeg', !!d.leeg);
    $('vandaag-leeg').classList.toggle('hidden', !d.leeg);
    if (d.leeg && leegWeg) return v.classList.add('hidden');
    v.classList.remove('hidden');
    zetDicht(!d.leeg && isDicht());
    const tel = [];
    if ((d.openNu || []).length) tel.push(`${d.openNu.length} open`);
    if (d.verschijnt.length) tel.push(`${d.verschijnt.length} gepland`);
    if ((d.bezig || []).length) tel.push(`${d.bezig.length} bezig`);
    if (d.verbeteren.length) tel.push(`${d.verbeteren.length} ${d.verbeteren.length === 1 ? 'toets' : 'toetsen'}`);
    if (d.nietAf.length) tel.push(`${d.nietAf.length} niet af`);
    $('vandaag-telling').textContent = tel.length ? `· ${tel.join(' · ')}` : '';
    tekenDagplan(d.dagplan);
    // De dagpresentatie van vandaag (Mijn methodes › Dagpresentaties): één tik en ze staat op het bord.
    blok('vandaag-presentatie', d.presentatie ? [d.presentatie] : [], p => {
      const li = maak('li');
      // Meerdere versies vandaag (bv. "Vrijdag", "v2", "v3"): de nieuwste staat klaar, kies hier een andere.
      if (p.versies && p.versies.length > 1) {
        const s = maak('select', 'vandaag-versie');
        s.title = 'Kies welke dagpresentatie vandaag actief is.';
        s.setAttribute('aria-label', 'Kies welke dagpresentatie vandaag actief is.');
        for (const v of p.versies) {
          const o = maak('option', '', `📽 ${v.titel}`);
          o.value = v.naam;
          o.selected = v.naam === p.naam;
          s.append(o);
        }
        s.addEventListener('change', () => {
          s.disabled = true;
          socket.emit('vandaag-presentatie', { naam: s.value }, r => {
            s.disabled = false;
            $('vandaag-info').textContent = r && r.error ? r.error : '✓ Deze dagpresentatie staat nu klaar.';
            laad();
          });
        });
        li.append(s);
      } else li.append(maak('span', '', `📽 ${p.titel}`));
      const k = maak('a', 'button', 'Openen ▶');
      k.href = p.link;
      li.append(k);
      return li;
    });
    // Open nu (Jorn 2 dec): de toetsen van vandaag die nog openstaan, met Live en Bekijk.
    blok('vandaag-opennu', d.openNu || [], t => {
      const li = maak('li');
      const s = maak('span');
      s.append(`📝 ${t.titel} · `, maak('b', '', `${t.klaar} van ${t.n} klaar`), ' · ', maak('em', '', `${t.bezig} bezig`));
      if (t.open) s.append(' · ', maak('em', '', `${t.open} ${t.open === 1 ? 'antwoord' : 'antwoorden'} te verbeteren`));
      li.append(s, liveKnop(t.id, t.titel));
      const k = maak('a', 'button secondary', 'Bekijk ▶');
      k.href = t.afname ? `/proef?verbeter=${encodeURIComponent(t.afname)}` : `/taken?taak=${encodeURIComponent(t.id)}`;
      li.append(k);
      return li;
    });
    blok('vandaag-verschijnt', d.verschijnt, t => {
      const li = maak('li');
      const s = maak('span');
      s.append(`${SOORT[t.soort] || '📄'} ${t.titel} · `, maak('b', '', `🕗 ${t.uur}`), ' · ', maak('em', '', `${t.n} ${t.n === 1 ? 'leerling' : 'leerlingen'}`));
      li.append(s);
      const k = maak('button', 'secondary', '▶ Nu al geven');
      k.type = 'button';
      k.addEventListener('click', () => {
        k.disabled = true;
        socket.emit('tk-start', { id: t.id }, r => {
          k.disabled = false;
          $('vandaag-info').textContent = r && r.error ? r.error : `✓ ${t.titel} staat nu bij de leerlingen.`;
          laad();
        });
      });
      li.append(k);
      return li;
    });
    blok('vandaag-bezig', d.bezig || [], t => {
      const li = maak('li');
      const s = maak('span');
      s.append(`${SOORT[t.soort] || '📄'} ${t.titel} · `, maak('em', '', `${t.bezig} bezig`), ` · ${t.klaar} van ${t.n} klaar`);
      li.append(s, liveKnop(t.id, t.titel));
      return li;
    });
    blok('vandaag-verbeteren', d.verbeteren, a => {
      const li = maak('li');
      const s = maak('span');
      s.append(`📝 ${a.titel}`);
      if (a.bezig) s.append(' · ', maak('em', '', `${a.bezig} bezig`));
      if (a.open) s.append(' · ', maak('em', '', `${a.open} ${a.open === 1 ? 'antwoord' : 'antwoorden'} te verbeteren`));
      li.append(s);
      // Loopt de toets nog (iemand is bezig): meteen live meevolgen, wie op welke vraag zit en wie vastzit.
      if (a.nu && a.taak) li.append(liveKnop(a.taak, a.titel));
      const k = maak('a', 'button secondary', a.open ? 'Verbeteren ▶' : 'Bekijk ▶');
      k.href = `/proef?verbeter=${encodeURIComponent(a.file)}`;
      li.append(k);
      return li;
    });
    blok('vandaag-nietaf', d.nietAf, t => {
      const li = maak('li');
      const s = maak('span', 'namen');
      s.append(`${SOORT[t.soort] || '📄'} ${t.titel} (${dagNaam(t.dag)}): `);
      t.namen.slice(0, MAX_NAMEN).forEach((n, i) => {
        if (i) s.append(', ');
        const a = maak('a', '', n.naam);
        a.href = `/taken?taak=${encodeURIComponent(t.id)}&naam=${encodeURIComponent(n.naam)}`;
        s.append(a);
        if (n.afwezig) s.append(' ', maak('em', '', '(inhalen)'));
        else if (n.bezig) s.append(' ', maak('em', '', '(bezig)'));
      });
      if (t.namen.length > MAX_NAMEN) s.append(` +${t.namen.length - MAX_NAMEN}`);
      li.append(s);
      const k = maak('a', 'button secondary', 'Opvolgen ▶');
      k.href = '/opvolgen';
      li.append(k);
      return li;
    });
  }
  const laad = () => socket.emit('vandaag', null, teken);
  socket.on('connect', laad);
  socket.on('vandaag', teken);
  // Een nieuwe dag of een geplande taak die verscheen: om de vijf minuten even opnieuw kijken.
  setInterval(laad, 5 * 60000);
  $('vandaag-klap').addEventListener('click', () => {
    if ($('vandaag').classList.contains('leeg')) return;
    const dicht = !$('vandaag').classList.contains('dicht');
    try { localStorage.setItem(DICHT, dicht ? '1' : '0'); } catch {}
    zetDicht(dicht);
  });
  $('vandaag-weg').addEventListener('click', async () => {
    // De lege regel: alleen voor vandaag weg, de instelling blijft aan.
    if ($('vandaag').classList.contains('leeg')) {
      try { localStorage.setItem(LEEG_WEG, vandaagDag()); } catch {}
      return $('vandaag').classList.add('hidden');
    }
    if (!await Ui.vraag('"Vandaag" niet meer tonen op het startscherm? Je zet het terug aan bij Instellingen › Taken.', { ja: 'Verbergen', nee: 'Laten staan' })) return;
    socket.emit('vandaag-zet', false, () => laad());
  });
})();
