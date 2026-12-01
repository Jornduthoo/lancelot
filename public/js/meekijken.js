// Het scherm van de leerkracht ("Mijn scherm sturen" in Namen › Chromebooks). De extensie opent deze pagina.
const socket = io('/scherm', { transports: ['websocket'] });
const img = document.getElementById('beeld');
const wacht = document.getElementById('wacht');
let url = '';
socket.on('beeld', buf => {
  const nieuw = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
  img.onload = () => { if (url && url !== nieuw) URL.revokeObjectURL(url); url = nieuw; };
  img.src = nieuw;
  img.classList.remove('hidden');
  wacht.classList.add('hidden');
});
socket.on('stop', () => {
  img.classList.add('hidden');
  wacht.textContent = 'De leerkracht stuurt nu geen scherm.';
  wacht.classList.remove('hidden');
});
