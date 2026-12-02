// "Kijk naar het bord": het bericht van de leerkracht. Hoe het eruitziet, kiest de leerkracht (schermstijl.js).
async function toon() {
  const { bordTekst, stijl = {} } = await chrome.storage.local.get(['bordTekst', 'stijl']);
  if (toonStijl('bord', stijl.bord, bordTekst) === true) return;
  const zin = document.getElementById('tekst');
  if (zin) zin.textContent = bordTekst || chrome.i18n.getMessage('bordZin');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = chrome.i18n.getMessage(e.dataset.t) || e.textContent;
}
chrome.storage.onChanged.addListener(toon);
toon();
