// LANcelot op de Chromebook: meldt aan LANcelot in de klas welke tabbladen openstaan (alleen site en titel)
// en voert uit wat de leerkracht vraagt: terug naar LANcelot, een link openen, een tabblad sluiten,
// LANcelot vastzetten (alleen LANcelot mag open) en "Kijk naar het bord" (de pauzeknop van LANcelot).
// Het adres van LANcelot komt uit Google Admin (beleid "server"), of uit het venstertje van de extensie.
// Zonder verbinding met LANcelot (thuis) meldt de extensie niets. Een vastgezette Chromebook komt na een uur
// zonder verbinding vanzelf vrij; "Kijk naar het bord" na twee minuten.
// Schermen: alleen zolang de leerkracht in LANcelot naar de schermen kijkt, stuurt de extensie om de paar seconden een
// klein beeld van het tabblad waar de leerling naar kijkt. Geen teken op het scherm (Jorn 1 dec); de beschrijving van de
// extensie zegt wel dat de leerkracht op school kan meekijken. Niets wordt bewaard.
// "Mijn scherm sturen": een venster over het hele scherm met het scherm van de leerkracht (net als het bordscherm).
importScripts('socket.io.min.js');

const VERSIE = chrome.runtime.getManifest().version;
const VAST_ZONDER_VERBINDING = 60 * 60000;
const BORD_ZONDER_VERBINDING = 2 * 60000;
const REGEL_VAST = 1;
const REGEL_LANCELOT = 2;
const REGEL_TOEGESTAAN = 3;

let socket = null;
let serverUrl = '';
let email = '';
let meldTimer = null;

function normaliseer(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    if (!u.port && u.protocol === 'http:') u.port = '3000';
    return u.origin;
  } catch { return ''; }
}

async function adres() {
  let s = '';
  try { s = (await chrome.storage.managed.get('server')).server || ''; } catch {}
  if (!s) s = (await chrome.storage.local.get('server')).server || '';
  return normaliseer(s);
}

async function wieBenIk() {
  if (email) return email;
  try { email = ((await chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' })) || {}).email || ''; } catch {}
  return email;
}

const isLancelot = url => !!serverUrl && String(url || '').startsWith(serverUrl + '/');
const eigen = url => String(url || '').startsWith(chrome.runtime.getURL(''));
function soort(url) {
  if (isLancelot(url)) return 'lancelot';
  if (/^https?:\/\//i.test(url || '')) return 'web';
  return 'intern';
}
function padVan(url) {
  try { return new URL(url).pathname.slice(0, 60); } catch { return ''; }
}
function hostVan(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---------- Melden ----------
async function meld() {
  if (!socket || !socket.connected) return;
  const [tabs, raam] = await Promise.all([chrome.tabs.query({}), chrome.windows.getLastFocused().catch(() => null)]);
  const lijst = tabs.filter(t => !eigen(t.url || t.pendingUrl)).slice(0, 40).map(t => {
    const url = t.url || t.pendingUrl || '';
    const s = soort(url);
    return { id: t.id, host: s === 'web' ? hostVan(url) : '', titel: String(t.title || '').slice(0, 150), soort: s, actief: !!(t.active && raam && t.windowId === raam.id), pad: s === 'lancelot' ? padVan(url) : '' };
  });
  // Een Chrome die als bedieningspaneel gekoppeld is (met een sleutel), is van de leerkracht.
  const { afstand } = await chrome.storage.local.get('afstand');
  socket.emit('meld', { email: await wieBenIk(), versie: VERSIE, tabs: lijst, bediening: !!(afstand && afstand.sleutel) });
}
function straks() {
  clearTimeout(meldTimer);
  meldTimer = setTimeout(meld, 400);
}

// ---------- Verbinden ----------
async function verbind() {
  const url = await adres();
  if (!url) { if (socket) { socket.close(); socket = null; } return; }
  if (socket && url === serverUrl) { if (!socket.connected && !socket.active) socket.connect(); return; }
  if (socket) socket.close();
  serverUrl = url;
  socket = io(url + '/cb', { transports: ['websocket'], reconnectionDelayMax: 15000 });
  socket.on('connect', async () => {
    await chrome.storage.local.set({ contact: Date.now(), verbonden: true });
    meld();
  });
  socket.on('disconnect', () => { kijkZet({ stap: 0 }); chrome.storage.local.set({ contact: Date.now(), verbonden: false }); });
  socket.on('kijk', k => kijkZet(k));
  socket.on('stand', s => pasToe(s || {}));
  // De leerkracht zelf: geen slot en geen bordscherm, wel het bedieningspaneel in het venstertje.
  socket.on('rol', async ({ leerkracht } = {}) => {
    await chrome.storage.local.set({ leerkracht: !!leerkracht });
    if (leerkracht) pasToe({});
  });
  socket.on('terug', () => naarLancelot());
  socket.on('open', async ({ url } = {}) => {
    if (!/^https?:\/\//i.test(url || '')) return;
    // Staat LANcelot vast, dan mag deze site eerst open (anders sluit het slot hem meteen weer).
    const { vast, toegestaan = [] } = await chrome.storage.local.get(['vast', 'toegestaan']);
    const host = hostVan(url);
    if (vast && host && !toegestaan.includes(host)) { await chrome.storage.local.set({ toegestaan: [...toegestaan, host] }); await regels(false); }
    chrome.tabs.create({ url });
  });
  socket.on('sluit', ({ tab } = {}) => { if (Number.isInteger(tab)) chrome.tabs.remove(tab).catch(() => {}); });
}

// ---------- Schermen: een beeld voor de leerkracht ----------
let kijk = { stap: 0 };
let kijkTimer = null;
function kijkZet(k) {
  kijk = k && k.stap >= 500 ? k : { stap: 0 };
  clearTimeout(kijkTimer);
  chrome.action.setBadgeText({ text: '' }).catch(() => {});
  if (kijk.stap) kijkTimer = setTimeout(neemBeeld, 200);
}
async function neemBeeld() {
  if (!kijk.stap || !socket || !socket.connected) return;
  const stap = kijk.stap;
  try {
    const raam = await chrome.windows.getLastFocused().catch(() => null);
    if (!raam || raam.state === 'minimized') throw new Error('dicht');
    // Groot: zonder verlies opnemen (anders wordt het beeld twee keer samengedrukt en vaag).
    const data = await chrome.tabs.captureVisibleTab(raam.id, (kijk.breedte || 400) > 800 ? { format: 'png' } : { format: 'jpeg', quality: 70 });
    const bm = await createImageBitmap(await (await fetch(data)).blob());
    const f = Math.min(1, (kijk.breedte || 400) / bm.width);
    const c = new OffscreenCanvas(Math.max(1, Math.round(bm.width * f)), Math.max(1, Math.round(bm.height * f)));
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    bm.close();
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: kijk.kwaliteit || 0.5 });
    if (kijk.stap) socket.emit('beeld', await blob.arrayBuffer());
  } catch (err) {
    // Een interne pagina (instellingen, bestanden) of een dichtgeklapte Chromebook: geen beeld.
    if (kijk.stap && socket) socket.emit('beeld', { fout: /dicht/.test(err.message) ? 'dicht' : 'intern' });
  }
  if (kijk.stap === stap) kijkTimer = setTimeout(neemBeeld, stap);
}

async function naarLancelot() {
  if (!serverUrl) return;
  const tabs = await chrome.tabs.query({});
  const t = tabs.find(x => isLancelot(x.url));
  if (t) {
    await chrome.tabs.update(t.id, { active: true });
    await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
  } else await chrome.tabs.create({ url: serverUrl + '/' });
}

// ---------- Wat de leerkracht aanzette ----------
async function pasToe(s) {
  const { leerkracht, afstand, vast: wasVast } = await chrome.storage.local.get(['leerkracht', 'afstand', 'vast']);
  // De leerkracht (of een Chrome die als bedieningspaneel gekoppeld is) gaat nooit op slot.
  if (leerkracht || (afstand && afstand.sleutel)) s = {};
  const vast = !!s.vast;
  const bord = !!(s.pauze && s.pauze.aan);
  await chrome.storage.local.set({ vast, toegestaan: Array.isArray(s.toegestaan) ? s.toegestaan : [], bord, scherm: !!s.scherm, bordTekst: (s.pauze && s.pauze.tekst) || '', stijl: s.stijl && typeof s.stijl === 'object' ? { slot: String(s.stijl.slot || 'a'), bord: String(s.stijl.bord || 'a') } : { slot: 'a', bord: 'a' }, slotZin: String(s.slotZin || '').slice(0, 160), contact: Date.now() });
  // Pas vastgezet: meteen naar LANcelot. Daarna niet telkens opnieuw (een gestuurde link blijft dan vooraan).
  await regels(vast && !wasVast);
  await naElkaar(bordSchermNu);
}

// Alles wat de regels of het bordscherm aanpast, na elkaar (anders botsen twee wijzigingen tegelijk).
let rij = Promise.resolve();
const naElkaar = f => (rij = rij.then(f, f));
function regels(terugNaarLancelot = true) { return naElkaar(() => regelsNu(terugNaarLancelot)); }
async function regelsNu(terugNaarLancelot) {
  const { vast, toegestaan = [] } = await chrome.storage.local.get(['vast', 'toegestaan']);
  const oud = (await chrome.declarativeNetRequest.getDynamicRules()).map(r => r.id);
  const nieuw = [];
  if (vast && serverUrl) {
    nieuw.push({ id: REGEL_VAST, priority: 1, action: { type: 'redirect', redirect: { extensionPath: '/vast.html' } }, condition: { regexFilter: '^https?://', resourceTypes: ['main_frame'] } });
    nieuw.push({ id: REGEL_LANCELOT, priority: 2, action: { type: 'allow' }, condition: { urlFilter: '|' + serverUrl + '/', resourceTypes: ['main_frame'] } });
    const hosts = toegestaan.filter(h => typeof h === 'string' && /^[a-z0-9.-]+$/i.test(h));
    if (hosts.length) nieuw.push({ id: REGEL_TOEGESTAAN, priority: 2, action: { type: 'allow' }, condition: { requestDomains: hosts, resourceTypes: ['main_frame'] } });
  }
  try { await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: oud, addRules: nieuw }); } catch (err) { console.error('LANcelot-regels:', err.message); }
  if (!vast) return;
  // Wat al openstond en niet mag, gaat dicht achter het slot; LANcelot komt vooraan.
  await sluitVerboden();
  if (terugNaarLancelot) naarLancelot();
}

// Instellingen, bestanden en andere interne pagina's (ook als ze al openstonden voor het vastzetten). Een nieuw tabblad mag.
const intern = url => /^(chrome|file|view-source|chrome-untrusted|os-settings):/i.test(url || '') && !/^chrome:\/\/(newtab|new-tab-page)\b/i.test(url);
// Achter het slot; lukt dat niet (een systeemvenster zoals de instellingen van ChromeOS), dan gaat het dicht.
const achterSlot = id => chrome.tabs.update(id, { url: chrome.runtime.getURL('vast.html') }).catch(() => chrome.tabs.remove(id).catch(() => {}));
// Mag deze site open terwijl LANcelot vastzit? LANcelot, de extensie zelf en de toegelaten sites (ook subdomeinen).
function mag(url, toegestaan) {
  if (isLancelot(url) || eigen(url)) return true;
  const h = hostVan(url);
  return toegestaan.includes(h) || toegestaan.some(x => h.endsWith('.' + x));
}
// Elk tabblad en app-venster nakijken. De regels houden niet alles tegen: een app op de taakbalk (een geïnstalleerde
// webapp zoals Pinterest) laadt soms uit zijn eigen opslag zonder dat de regels het zien. Dit vangt ook die op.
async function sluitVerboden(alleen = null) {
  const { vast, toegestaan = [] } = await chrome.storage.local.get(['vast', 'toegestaan']);
  if (!vast || !serverUrl) return;
  const tabs = alleen ? [alleen] : await chrome.tabs.query({});
  for (const t of tabs) {
    const url = t.url || t.pendingUrl || '';
    if ((/^https?:\/\//i.test(url) && !mag(url, toegestaan)) || intern(url)) achterSlot(t.id);
  }
}

// "Kijk naar het bord" of "Mijn scherm sturen": één venster over het hele scherm, dat terugkomt als je het wegklikt.
// Het bordscherm gaat voor; het scherm van de leerkracht is een pagina van LANcelot zelf (/meekijken).
function bordScherm() { return naElkaar(bordSchermNu); }
async function bordSchermNu() {
  const { bord, scherm, bordRaam, bordSoort } = await chrome.storage.local.get(['bord', 'scherm', 'bordRaam', 'bordSoort']);
  const soort = bord ? 'bord' : scherm && serverUrl ? 'scherm' : '';
  let raam = null;
  if (bordRaam) raam = await chrome.windows.get(bordRaam).catch(() => null);
  if (raam && soort !== bordSoort) {
    await chrome.storage.local.remove(['bordRaam', 'bordSoort']);
    await chrome.windows.remove(raam.id).catch(() => {});
    raam = null;
  }
  if (soort) {
    if (raam) return chrome.windows.update(raam.id, { focused: true, state: 'fullscreen' }).catch(() => {});
    const url = soort === 'bord' ? chrome.runtime.getURL('bord.html') : serverUrl + '/meekijken';
    const w = await chrome.windows.create({ url, type: 'popup', state: 'fullscreen', focused: true }).catch(() => null);
    if (w) await chrome.storage.local.set({ bordRaam: w.id, bordSoort: soort });
  } else if (raam) {
    await chrome.storage.local.remove(['bordRaam', 'bordSoort']);
    chrome.windows.remove(raam.id).catch(() => {});
  }
}

// Zonder verbinding: na een tijd alles weer vrij (zodat een Chromebook thuis nooit vast blijft zitten).
async function verloop() {
  const { contact = 0, vast, bord } = await chrome.storage.local.get(['contact', 'vast', 'bord']);
  if (socket && socket.connected) return chrome.storage.local.set({ contact: Date.now() });
  const stil = Date.now() - contact;
  const { scherm } = await chrome.storage.local.get('scherm');
  if ((bord || scherm) && stil > BORD_ZONDER_VERBINDING) { await chrome.storage.local.set({ bord: false, scherm: false }); await bordScherm(); }
  if (vast && stil > VAST_ZONDER_VERBINDING) { await chrome.storage.local.set({ vast: false }); await regels(); }
}

// ---------- Gebeurtenissen ----------
chrome.tabs.onActivated.addListener(straks);
chrome.tabs.onRemoved.addListener(straks);
chrome.tabs.onCreated.addListener(straks);
chrome.tabs.onCreated.addListener(t => sluitVerboden(t));
chrome.tabs.onUpdated.addListener(async (id, info, tab) => {
  if (info.url || info.title || info.status === 'complete') straks();
  // Vastgezet: elk nieuw adres meteen nakijken (ook in een app-venster van de taakbalk).
  if (info.url || info.status === 'loading') sluitVerboden(tab);
  // Vastgezet: ook de instellingen, bestanden en andere interne pagina's gaan achter het slot (sluitVerboden hierboven).
});
chrome.windows.onFocusChanged.addListener(async id => {
  straks();
  const { bord, scherm, bordRaam } = await chrome.storage.local.get(['bord', 'scherm', 'bordRaam']);
  if ((bord || scherm) && bordRaam && id !== bordRaam) chrome.windows.update(bordRaam, { focused: true }).catch(() => {});
});
chrome.windows.onRemoved.addListener(async id => {
  const { bord, scherm, bordRaam } = await chrome.storage.local.get(['bord', 'scherm', 'bordRaam']);
  if (id === bordRaam) { await chrome.storage.local.remove(['bordRaam', 'bordSoort']); if (bord || scherm) bordScherm(); }
});
chrome.storage.onChanged.addListener((wijz, gebied) => {
  if ((gebied === 'managed' || gebied === 'local') && wijz.server) verbind();
});
chrome.alarms.onAlarm.addListener(async () => { await verbind(); await verloop(); await sluitVerboden(); meld(); });
chrome.runtime.onStartup.addListener(() => verbind());
chrome.runtime.onInstalled.addListener(() => verbind());
chrome.runtime.onMessage.addListener((bericht, _, antwoord) => {
  if (bericht && bericht.vraag === 'stand') {
    Promise.all([adres(), chrome.storage.local.get('leerkracht')]).then(([url, { leerkracht }]) => antwoord({ adres: url, verbonden: !!(socket && socket.connected), leerkracht: !!leerkracht }));
    return true;
  }
});
chrome.alarms.create('wakker', { periodInMinutes: 0.5 });
verbind();
