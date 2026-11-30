# Skins

Een skin geeft heel LANcelot een ander uiterlijk. De leerkracht kiest bij **Instellingen › Uiterlijk › Skin**.
**Klassiek** is LANcelot zoals hij altijd was en blijft altijd bestaan.

## Hoe het werkt

- `src/skin.js` kent de skins (`SKINS`) en onthoudt de keuze in `settings.json` (`skin`).
- Een skin legt beelden in `public/skins/<skin>/img/...` met **dezelfde map en naam** als in `public/img/`.
  Vraagt een scherm `/img/zalen/arena.webp` en heeft de skin dat beeld, dan stuurt de server het skinbeeld.
  Heeft de skin het nog niet, dan blijft het klassieke beeld. Zo groeit een skin beeld per beeld en ontbreekt er nooit iets.
- De stempels in de links (`?v=`, `?m=`) rekenen met het beeld van de skin, dus na een wissel laadt elk toestel de juiste beelden.
- De server zet `html[data-skin]` al in de pagina. Kaders, knoppen en letters van een skin staan onderaan `public/style.css`.
- Wisselen stuurt `skin` naar alle schermen; die laden zich opnieuw.
- Een skin mag ook het logo vervangen (`img/logo.webp`, `img/mark.webp`). Klassiek houdt altijd het eigen logo.
- Alle originelen in volle grootte staan buiten Canva in de projectmap `lancelot/skin-commercieel/originelen/`.

## Neonburcht (30 nov 2026)

Glanzende 3D-speelgoedstijl, ridder Lancelot met robotdraakje, zwevende burchten, paars-blauw met goud en cyaan.
Beelden gemaakt met Canva (stijlblad: Canva-beeld MAHcZ8LgvDs, startscherm-voorbeeld MAHcZ-2iF3g).
Klaar: startscherm (kalm), 5 zalen, 8 tegels van het startscherm, mascotte (`public/skins/neonburcht/mascotte.webp`),
eigen groot en klein logo, woordmerk als letters (Lilita One), zotte achtergrond op het wachtscherm van de leerlingen (`zalen/leerling.webp`).
Nog te doen: de 43 games, Het rijk, Klaseiland, iconen van de spellen en alle andere beelden.

Ridders in Neonburcht: getekend in code als chibi-speelgoed (groot hoofd, gelakt harnas in de kleur van het kind met gouden randen,
groot wapen vóór de ridder, schaduw, dikke contour). Alle keuzes van Klassiek blijven, plus 3 extra wapens.
De geschilderde figuren (#725) zijn weg: Jorn vond de maker zo te arm aan keuzes.
