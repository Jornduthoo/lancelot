// Grote bordstand (controle 19 dec, punt 1): tijdens het Toernooi (wachtzaal, vraag, scorebord, podium) vult het
// bord het hele scherm. De inhoud staat in een kolom van 1180 px; op een digibord of een breed scherm blijft daar
// veel leeg en staan vraag en QR-code klein. We vergroten alles samen (zoom), zo ver de breedte én de hoogte toelaten.
// Geen instelling: het gaat vanzelf en alleen terwijl er gespeeld wordt.
(() => {
  const main = document.querySelector('main');
  if (!main || !('zoom' in main.style)) return;
  const SCHERMEN = ['lobby', 'question', 'board', 'podium'];
  const MAX = 2.4;
  let vorige = '';
  let wacht = 0;
  function meet() {
    wacht = 0;
    const actief = SCHERMEN.some(id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });
    if (!actief) {
      if (vorige) { main.style.zoom = ''; vorige = ''; }
      return;
    }
    // Meten zonder de zoom los te laten (geen geflikker): de maten op het scherm delen door de huidige zoom.
    const nu = Number(main.style.zoom) || 1;
    const vak = main.getBoundingClientRect();
    let onder = vak.top;
    for (const kind of main.children) {
      if (!kind.getClientRects().length) continue;
      onder = Math.max(onder, kind.getBoundingClientRect().bottom);
    }
    const hoogte = Math.max(200, (onder - vak.top) / nu + 40);
    const breedte = vak.width / nu;
    const z = Math.max(1, Math.min(innerWidth / breedte, innerHeight / hoogte, MAX));
    const nieuw = z > 1.04 ? z.toFixed(2) : '';
    main.style.zoom = nieuw;
    vorige = nieuw || '1';
  }
  const straks = () => { if (!wacht) wacht = requestAnimationFrame(meet); };
  new MutationObserver(straks).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', straks);
  straks();
})();
