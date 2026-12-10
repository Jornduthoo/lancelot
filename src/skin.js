// Skins: een ander uiterlijk voor héél LANcelot (Jorn 30 nov). De leerkracht kiest bij Instellingen > Uiterlijk.
// "Klassiek" is de LANcelot zoals hij altijd was en blijft altijd bestaan.
// Een skin legt eigen beelden in public/skins/<skin>/img/..., met dezelfde naam en map als in public/img/.
// Vraagt een scherm /img/x/y.webp en heeft de skin dat beeld, dan krijgt het scherm het beeld van de skin;
// anders het klassieke. Zo kan een skin beeld per beeld groeien zonder dat er ooit iets ontbreekt.
const fs = require('fs');
const path = require('path');
const settings = require('./settings');

const SKINS = ['klassiek', 'neonburcht', 'aluminium', 'zonnig', 'glas', 'vanilla'];
const MAP = path.join(__dirname, '..', 'public', 'skins');

let huidig = null;
function nu() {
  if (huidig === null) {
    const s = settings.read().skin;
    huidig = SKINS.includes(s) ? s : 'klassiek';
  }
  return huidig;
}

// Welke beelden heeft elke skin? Eén keer ingelezen (een update start LANcelot opnieuw).
const lijsten = new Map();
function beeldenVan(skin) {
  if (lijsten.has(skin)) return lijsten.get(skin);
  const set = new Set();
  const loop = (abs, rel) => {
    let items = [];
    try { items = fs.readdirSync(abs, { withFileTypes: true }); } catch { return; }
    for (const d of items) {
      if (d.isDirectory()) loop(path.join(abs, d.name), `${rel}/${d.name}`);
      else set.add(`${rel}/${d.name}`);
    }
  };
  loop(path.join(MAP, skin, 'img'), '/img');
  lijsten.set(skin, set);
  return set;
}

// '/img/zalen/arena.webp' -> het bestand van de gekozen skin, of null (dan het klassieke).
function bestand(rel) {
  const skin = nu();
  if (skin === 'klassiek' || !rel.startsWith('/img/')) return null;
  return beeldenVan(skin).has(rel) ? path.join(MAP, skin, rel) : null;
}

function zet(id) {
  if (!SKINS.includes(id)) return false;
  settings.write({ skin: id });
  huidig = id;
  return true;
}

module.exports = { SKINS, nu, bestand, zet, beeldenVan };
