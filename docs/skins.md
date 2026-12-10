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

## Aluminium (9 dec 2026)

LANcelot zoals een strak, licht computerbedrijf hem zou uitbrengen: "clean, duidelijk en simpel" (Jorn).
Zilverwit, één blauwe kleur, witte glazen kaarten met vervaging, knoppen als afgeronde rechthoeken, letter Inter (`public/fonts/inter-*`).
Logo: de aluminium app-tegel met stalen helm, koptelefoon en blauw vizier (`skins/aluminium/img/logo.webp`, `mark.webp`).
Alle 79 iconen in aluminium (`skins/aluminium/img/icons/`), gemaakt met Canva in vellen van 3x3 en uitgesneden.
Grote achtergronden van 2560 breed, één per deel (`skins/aluminium/achter/`: voorbereiden, les, opvolgen, klas, tafel, kronieken, klastools, leerling, hemel),
gekozen via `html[data-achter]` in `--alu-achter`; altijd `cover`, dus mooi op bord, Chromebook en gsm.
Ridders en huisdieren: alle keuzes van Klassiek, als sticker getekend (groot hoofd, witte rand, zachte schaduw; `avatar.js sticker()`, `hd-art.js tekenVinyl`).
De riddermaker is een wit venster met gesegmenteerde tabbladen. Klastools (wapenkamer.css) zonder zaal, fakkels of goud.
De spellen zelf blijven donker (`html[data-spel]`), zoals bij Neonburcht.
Originelen in volle grootte: projectmap `lancelot/skin-aluminium/originelen/`.

## Zonnig (9 dec 2026)
Vrolijk getekend: zwarte inktlijnen op felgeel, kleur enkel als klein accent (roze, groen).
- Deelt de lichte basis met Aluminium: CSS `html:is([data-skin="aluminium"],[data-skin="zonnig"])` met variabelen `--s-acc`, `--s-ink`, `--s-kop`; eigen regels voor Zonnig staan aan het einde van `style.css`.
- Lettertype koppen: DM Serif Display (`public/fonts`). Kaarten als stickers met harde inktschaduw.
- Beelden: `public/skins/zonnig/img` (logo, mark, startscherm, 79 iconen), `achter/` (achtergrond per domein + `hemel.webp`), `mascotte.webp` (Lancelot met draakje op een eiland, rechtsonder op Start vanaf 1700px breed).
- Lancelot is altijd een echte ridderhelm met vizier, nooit ronde vormen.
- Ridders en huisdieren: sticker met inktrand (`avatar.js sticker(c, k, true)`, `hd-art.js tekenVinyl`).
- Klastools (rad, zandloper, banier, stoplicht, dobbelstenen, groepjes, klasindeling) zijn in beide lichte skins vlak hertekend: einde `wapenkamer.css`, rad via `wapenkamer.js tekenStrak()`.
- Originelen (volle grootte): `/mnt/project-files/lancelot/skin-zonnig/originelen/`.

## Glas (10 dec 2026)
Donkere modus met glazen kaarten: nachtblauw met zachte lichtbollen (violet, blauw, roze, groenblauw) die traag zweven (`html::before`),
kaarten van doorschijnend glas met vervaging en een flinterdunne lichtrand, knoppen als pillen met een violet-blauw verloop.
- Bouwt op de donkere basis van Klassiek (eigen `--k-*`); regels aan het einde van `style.css`, klastools in `wapenkamer.css` (zelfde vormen als de lichte skins, eigen glaskleuren).
- Beelden: `public/skins/glas/img` (logo, mark, 79 iconen van glas, gemaakt met Canva in 9 vellen van 3x3).
- Rad: `wapenkamer.js tekenStrak()` met het glaspalet. Kringgesprek: vlakke tafel (`kg-tafel.js tekenStrak`) in alle drie de nieuwe skins.
- Originelen: `/mnt/project-files/lancelot/skin-glas/originelen/`.

## Alles in de skin (Jorn 10 dec: "Alles moet anders!!!!")
Een skin geldt voor elke pagina, ook Runenraadsel, Kringgesprek, Live, Chromebooks, wachtschermen en lobby's van de spellen.
Controleer een nieuwe skin altijd door elke pagina te fotograferen (alle `public/*.html`) en elk spel kort te spelen.
`data-spel` wordt alleen bij de lichte thema's gezet, niet bij skins: in een skin krijgen ook de spelschermen de skinkleuren.

### Brede schermen in Zonnig (10 dec 2026)
Vanaf 16:9 en breder tekent Zonnig de achtergrond in twee helften (`achter/<naam>-l.webp` en `-r.webp`, elk tegen de rand op schermhoogte) met een strook echt papier (`-m.webp`) ertussen. Zo blijft elke tekening heel en scherp op elk bord. Op grote schermen (vanaf 1700 px) staat de getekende Lancelot rechtsonder, dus dan geen grote draak in de startprent (`start-leeg`). Aluminium gebruikt gewoon `cover`: de golven mogen bijgesneden worden.

## Leerlingthema's (10 dec 2026)
Idee van de klas: elke leerling kiest zelf zijn wereld op zijn eigen toestel. Het bord en de bureau-pc houden altijd de skin van de leerkracht.
- Vijf thema's: **Drakenvulkaan**, **Onderwaterburcht**, **Ruimtestation Camelot**, **Pixelrijk**, **Toverbos bij nacht** (`src/leerling-thema.js` `THEMAS`).
- Kiezen: knop 🎨 **Mijn thema** op het wachtscherm van de leerling (`index.html`), of elke knop met `data-lthema-knop`.
- Bewaard op naam in `leerling-themas.json` bij de gegevens (zoals de ridder), via `GET/POST /api/lthema`. De browser onthoudt het enkel om meteen juist te openen; de pc wint.
- `server.js stuurPagina`: enkel als `!isLeerkracht(req)` komt er een klein script vooraan (zet `html[data-lthema]` en haalt `data-skin` weg) en achteraan `leerling-thema.css` + `js/leerling-thema.js`.
- Stijl: `public/leerling-thema.css` (eigen `--k-*`, letter, kaders, knoppen, antwoordblokken, achtergrond, mascotte, kleine animatie). Enkel op `body.player` en `body.pf-leerling`; Junior krijgt nooit een thema.
- Beelden: `public/leerling-themas/<thema>/achter.webp` (1600 breed), `mascotte.webp` (Lancelot in die wereld, rechtsonder op de wachtschermen), `kaart.webp` (kiezer).
  Gemaakt met Canva; originelen in de projectmap `lancelot/leerling-themas/originelen/`. Lettertype Pixelrijk: Pixelify Sans (`public/fonts`).
- De spelvelden zelf blijven zoals ze zijn; alles errond (wachten, vragen, knoppen, Runenraadsel, Mijn taken, burcht, huisdier, toets) krijgt het thema.

## Vanilla (10 dec 2026)
Rustig en kinderlijk getekend (Jorn: "rustig met kinderlijke pentekeningen, leuk en grappig, vooral heel kalm en overzichtelijk"): dunne blauwe balpenlijnen op vanillepapier, kleur enkel als zacht pastel.
- Volgt de getekende opbouw van Zonnig, maar kalm: penlijn `#2b3a67` van 1,5 px, bijna geen schaduw, effen papier `#f7f1e6`, letter Mali (`public/fonts/mali-*`). De regels die Zonnig alleen heeft, staan als Vanilla-kopie onderaan `style.css`, `wapenkamer.css`, `kringgesprek.css`, `runen.css` en `neon.css`; daarna eigen Vanilla-regels.
- Achtergrond: effen papier, met enkel in de hoeken onderaan een kleine pentekening: links het slakje (`achter/links.webp`), rechts per deel een tekening (`achter/<deel>.webp`, op Start het gluurdraakje `start.webp`). Het midden blijft altijd leeg, dus het past op elk scherm (gsm, 16:9, 21:9, 4K) zonder bijsnijden.
- Beelden: `public/skins/vanilla/img` (logo = ridderhelm met vizier en gele pluim, mark, startscherm, 79 iconen zonder tegel, losse pentekeningen), `achter/hemel.webp` (papier met wolkjes achter de eilanden).
- Ridders en huisdieren: sticker met dunne blauwe penlijn (`avatar.js sticker(c, k, [43, 58, 103])`, `hd-art.js tekenVinyl`). Rad: `wapenkamer.js tekenStrak()` met pastelpalet. Kringgesprek: `kg-tafel.js` STRAK.vanilla.
- Originelen (Canva, volle grootte): `/mnt/project-files/lancelot/skin-vanilla/originelen/`.
