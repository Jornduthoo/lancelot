'use strict';
// Les › Schermen (nieuwe indeling, Jorn 4 dec): alle Chromebook-schermen klein, in een eigen tabblad.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const lees = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('de tegel Schermen en de zoekbalk openen alleen de schermen', () => {
  assert.ok(/data-nieuw-tab="\/chromebooks\?schermen" data-niet-gelijk/.test(lees('public', 'host.html')));
  assert.ok(lees('public', 'js', 'ui.js').includes("['Schermen', '/chromebooks?schermen']"));
  const js = lees('public', 'js', 'chromebooks.js');
  assert.ok(js.includes("has('schermen')") && js.includes("if (alleenSchermen) toonTab('schermen');"));
  const css = lees('public', 'chromebooks.css');
  assert.ok(/body\.cb-alleen-schermen \.cb-paneel, body\.cb-alleen-schermen \.cb-tabs/.test(css));
});

test('op Schermen: de knoppen voor de hele klas, en één tik maakt een scherm groot', () => {
  const html = lees('public', 'chromebooks.html');
  for (const id of ['cb-s-vast', 'cb-s-bord', 'cb-s-terug']) assert.ok(html.includes(`id="${id}"`), id);
  const js = lees('public', 'js', 'chromebooks.js');
  assert.ok(js.includes("k.addEventListener('click', () => openGroot(k.dataset.sid))"));
  // Buiten LANcelot is oranje, net als in Live.
  assert.ok(lees('public', 'chromebooks.css').includes('.cb-scherm.elders { border-color: rgb(var(--k-oranje))'));
});
