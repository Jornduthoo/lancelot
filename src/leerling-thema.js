// Leerlingen kiezen zelf hun thema (idee van Jorns klas, 10 dec 2026): op hun eigen gsm of Chromebook
// zien ze LANcelot in hun eigen wereld. Het bord en de leerkracht houden de skin van de leerkracht.
// Bewaard op naam in leerling-themas.json, net als de ridder (avatars.json): een andere Chromebook,
// een gewiste browser of een nieuw adres van de bord-pc geeft nooit een ander thema.
const fs = require('fs');
const gegevens = require('./gegevens');

const THEMAS = ['drakenvulkaan', 'onderwater', 'ruimte', 'pixel', 'toverbos', 'neonkust', 'sterrensaga'];
const FILE = gegevens.pad('leerling-themas.json');
const MAX = 2000;

let all = null;
function load() {
  if (all) return all;
  try {
    all = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
  } catch {
    all = {};
  }
  return all;
}

const sleutel = name => String(name || '').trim().replace(/\s+/g, ' ').slice(0, 20).toLowerCase();

// Het thema van één leerling: een id uit THEMAS, of '' (= zoals het bord).
function get(name) {
  const t = load()[sleutel(name)];
  return THEMAS.includes(t) ? t : '';
}

// Geeft true als er iets veranderde. '' zet de leerling terug op het thema van het bord.
function set(name, thema) {
  const key = sleutel(name);
  const t = String(thema || '');
  if (!key || (t && !THEMAS.includes(t))) return false;
  const map = load();
  if ((map[key] || '') === t) return false;
  delete map[key];
  if (t) map[key] = t;
  const keys = Object.keys(map);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete map[k];
  try {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(map));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (err) {
    console.error('Thema bewaren mislukt:', err.message);
  }
  return true;
}

module.exports = { THEMAS, get, set, sleutel };
