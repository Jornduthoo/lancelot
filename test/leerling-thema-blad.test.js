// Jorn 15 dec (foto Chromebook): in een leerlingthema werden de aanklikvakjes op het toetsblad volle themaknoppen,
// zodat een leerling niet zag wat die aangeklikt had. Het blad (.pf-q, .ob-paper) blijft papier.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'public', 'leerling-thema.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('themaknoppen laten de vakjes en keuzes op het toets- en oefenblad met rust', () => {
  const regels = CSS.match(/html[^{}]*\[data-lthema[^{}]*:is\(button, a\.button[^{}]*\{/g) || [];
  assert.ok(regels.length > 0);
  for (const r of regels) assert.ok(r.includes(':not(:is(.pf-q, .ob-paper) :not(.link))'), r);
});

test('proef.css toont een gekozen vakje anders dan een leeg', () => {
  const p = fs.readFileSync(path.join(__dirname, '..', 'public', 'proef.css'), 'utf8');
  for (const s of ['.pf-veld.kruis.on', '.pf-veld.kruis.rond.on', '.pf-veld.kruis.omkring.on', '.pf-keuze.on', '.pf-jf.on']) assert.ok(p.includes(s + ' {'), s);
});
