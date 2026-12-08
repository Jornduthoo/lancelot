'use strict';
// Toets heropenen vanuit het verbeterscherm (Jorn 8 dec): bij een toets als taak die de leerling inleverde,
// staan naast "Vorige/Volgende leerling" de knoppen Heropen en Opnieuw beginnen. Ze gebruiken tk-heropen (zoals Taken en Live),
// dus het werkt ook als de leerling op een andere pc zat.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lees = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('verbeterscherm: heropen en opnieuw beginnen voor één leerling', () => {
  const js = lees('public', 'js', 'pf-host.js');
  const i = js.indexOf('function leerlingAfname(');
  const blok = js.slice(i, js.indexOf('// Foutenanalyse', i));
  assert.ok(blok.includes("taakL.status === 'klaar'") && blok.includes('data-a="heropen"') && blok.includes('data-a="opnieuw"'));
  const h = js.slice(js.indexOf('async function heropenLeerling('));
  assert.ok(h.includes("socket.emit('tk-heropen', { id: afname.taak, naam, opnieuw }"));
  assert.ok(h.includes('Ui.vraag') && h.includes('gevaar: true'), 'eerst bevestigen, opnieuw beginnen in het rood');
  assert.ok(h.includes('res.elders'), 'zegt het als de leerling op een andere pc werkt');
  for (const taal of ['en', 'fr', 'es', 'de']) assert.ok(JSON.parse(lees('lang', taal, 'heropen-verbeter.json'))['🔓 Heropen voor {0}'], taal);
});
