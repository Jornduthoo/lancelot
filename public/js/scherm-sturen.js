// Mijn scherm sturen (Namen › Chromebooks › Schermen): neemt het scherm van de leerkracht op en stuurt het als beeld
// naar alle Chromebooks (de extensie toont het over het hele scherm). Een beeld per halve seconde, alleen als er iets
// veranderde (en elke 3 s toch eens, anders stopt LANcelot het sturen vanzelf). Werkt op de pc waar LANcelot draait.
// Zonder ui.js: dit kleine venster krijgt geen kopbalk of meldingen van het bord.
const socket = io({ query: { role: 'host' } });
const $ = id => document.getElementById(id);
const BREEDTE = 1280;
let stroom = null;
let tikker = null;
let pakker = null;
let video = null;
let vorig = null;
let laatst = 0;
let bezig = false;

function toon(aan) {
  $('ss-start').classList.toggle('hidden', aan);
  $('ss-stop').classList.toggle('hidden', !aan);
  $('ss-kop').textContent = aan ? 'Je scherm gaat naar de Chromebooks' : 'Mijn scherm sturen';
  $('ss-zin').textContent = aan ? 'Alle Chromebooks van je klas tonen nu jouw scherm.' : 'Klik op Start en kies je scherm. Alle Chromebooks tonen het dan.';
  document.title = aan ? '🔴 LANcelot · Scherm wordt gestuurd' : 'LANcelot · Mijn scherm sturen';
}

// Een klein grijs plaatje om te zien of er iets veranderde.
const proef = document.createElement('canvas');
proef.width = 32; proef.height = 18;
function veranderd(bron) {
  const c = proef.getContext('2d', { willReadFrequently: true });
  c.drawImage(bron, 0, 0, 32, 18);
  const d = c.getImageData(0, 0, 32, 18).data;
  let verschil = vorig ? 0 : Infinity;
  if (vorig) for (let i = 0; i < d.length; i += 4) verschil += Math.abs(d[i] - vorig[i]) + Math.abs(d[i + 1] - vorig[i + 1]) + Math.abs(d[i + 2] - vorig[i + 2]);
  vorig = d;
  return verschil > 40;
}

const doek = document.createElement('canvas');
async function beeld() {
  if (!stroom || bezig) return;
  bezig = true;
  try {
    // ImageCapture werkt ook als dit venster achter een ander zit; anders het videobeeld.
    const bron = pakker ? await pakker.grabFrame() : video;
    const w = bron.width || bron.videoWidth;
    const h = bron.height || bron.videoHeight;
    if (!w || !h) return;
    const nu = Date.now();
    if (!veranderd(bron) && nu - laatst < 3000) return;
    const f = Math.min(1, BREEDTE / w);
    doek.width = Math.round(w * f);
    doek.height = Math.round(h * f);
    doek.getContext('2d').drawImage(bron, 0, 0, doek.width, doek.height);
    if (bron.close) bron.close();
    const blob = await new Promise(r => doek.toBlob(r, 'image/jpeg', 0.6));
    if (blob && stroom) { socket.emit('cb-scherm-beeld', await blob.arrayBuffer()); laatst = nu; }
  } catch {} finally { bezig = false; }
}

async function start() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.isSecureContext) {
    $('ss-zin').textContent = 'Je scherm sturen kan alleen op de pc waar LANcelot draait (het digibord).';
    return;
  }
  try {
    stroom = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
  } catch { return; }
  const spoor = stroom.getVideoTracks()[0];
  spoor.addEventListener('ended', stop);
  pakker = window.ImageCapture ? new ImageCapture(spoor) : null;
  video = document.createElement('video');
  video.muted = true;
  video.srcObject = stroom;
  video.play().catch(() => {});
  vorig = null;
  laatst = 0;
  socket.emit('cb-scherm', { aan: true }, () => {});
  // Een worker tikt ook als dit venster op de achtergrond staat (gewone timers vertragen dan).
  tikker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'], { type: 'text/javascript' })));
  tikker.onmessage = beeld;
  toon(true);
}
function stop() {
  if (tikker) tikker.terminate();
  tikker = null;
  if (stroom) stroom.getTracks().forEach(t => t.stop());
  stroom = null;
  pakker = null;
  video = null;
  socket.emit('cb-scherm', { aan: false }, () => {});
  toon(false);
}
$('ss-start').addEventListener('click', start);
$('ss-stop').addEventListener('click', stop);
// Gestopt vanuit Namen › Chromebooks: ook hier stoppen.
socket.on('cb-scherm', ({ aan } = {}) => { if (!aan && stroom) stop(); });
window.addEventListener('pagehide', () => { if (stroom) socket.emit('cb-scherm', { aan: false }); });
toon(false);
