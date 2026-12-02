// Het slot: hier komt elke site die niet mag zolang LANcelot vastgezet is. Hoe het eruitziet, kiest de leerkracht
// (schermstijl.js); A is deze pagina zoals ze is.
const t = k => chrome.i18n.getMessage(k);
function gewoon(vast) {
  const teken = document.getElementById('teken');
  if (!teken) return;
  document.body.classList.toggle('vrij', !vast);
  teken.textContent = vast ? '🔒' : '🔓';
  document.getElementById('kop').textContent = t(vast ? 'vastKop' : 'vrijKop');
  document.getElementById('zin').textContent = t(vast ? 'vastZin' : 'vrijZin');
  const knop = document.getElementById('terug');
  knop.textContent = t('vastKnop');
  knop.onclick = naarLancelot;
}
async function toon() {
  const { vast, stijl = {}, slotZin = '' } = await chrome.storage.local.get(['vast', 'stijl', 'slotZin']);
  document.body.dataset.soort = vast ? 'slot' : '';
  // Losgemaakt: altijd de gewone pagina ("LANcelot staat niet meer vast").
  if (toonStijl('slot', vast ? stijl.slot : 'a', slotZin) === true) return;
  gewoon(!!vast);
}
chrome.storage.onChanged.addListener(toon);
toon();
