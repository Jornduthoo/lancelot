# Website van LANcelot

De promowebsite in vijf talen (Nederlands, Engels, Frans, Spaans, Duits). Een gewone statische site: geen
bibliotheken, enkel html, één css-bestand, webp-beelden en de lettertypes van de app (samen ongeveer 2,6 MB,
een bezoeker laadt per taal zo'n 1,5 MB, de beelden pas als hij ernaar scrolt).

- `site/` is de website zelf. Die map zet Cloudflare Pages online.
- `bron/teksten/<taal>.json` zijn de teksten per taal.
- `bron/bouw.js` maakt `site/` opnieuw: `node website/bron/bouw.js`. De spellen (naam, uitleg, icoon) komen
  rechtstreeks uit de app: `public/host.html` en de vertalingen in `lang/`. Een nieuw spel staat na een nieuwe
  bouw dus vanzelf op de site. Spellen in `nietOpSite` (`bron/site.json`) blijven weg.
- `bron/schermen.js` maakt de schermafbeeldingen in elke taal opnieuw: het start zelf LANcelot (Store-modus) met de demoklas, toetsen en de dagplanning uit `bron/demo.json`.
  Sinds december 2026 ook het startscherm in elke skin (`skin-*`), de vijf leerlingthema's op een Chromebook (`thema-*`, via het netwerkadres want de pc zelf krijgt nooit een leerlingthema)
  en een les in volle gang (`les-live`, `les-schermen`, `les-dagplanning`): twaalf nagebootste Chromebooks met de extensie, en Live met taken en hulpvragen.
  Eén deel opnieuw: `ALLEEN="les skins themas" node website/bron/schermen.js` (delen: `start`, `les`, `skins`, `themas`); één taal: `TALEN=nl`.
- `bron/spelbeelden.js <id>...` maakt de beelden van een spelpagina (bord, Chromebook, gsm) met proefleerlingen en de demoquiz uit `bron/demo.json`.
- `bron/site.json`: het adres van de site (voor Google). `store.live` op `true` zet overal de knop naar de Microsoft Store (pas doen als de app echt te koop is), daarna opnieuw bouwen.

`npm test` controleert dat elke taal alle teksten heeft en dat de site geen bestaande spellen of merken noemt.

## Online zetten met Cloudflare (Workers)

`wrangler.jsonc` in de hoofdmap zegt Cloudflare dat enkel `website/site` online moet. In Workers & Pages: Create > Import a repository > lancelot, build command leeg, deploy command `npx wrangler deploy`. Elke merge op main zet de site vanzelf bij (adres `https://lancelot.<account>.workers.dev`).

## Of met Cloudflare Pages

1. Log in op dash.cloudflare.com, kies **Workers & Pages** > **Create** > **Pages** > **Connect to Git**.
2. Kies GitHub en de repository **lancelot**.
3. Bij de instellingen: framework **None**, build command **leeg laten**, build output directory **website/site**.
4. **Save and Deploy**. De site staat dan op `https://<naam>.pages.dev`. Elke merge op main zet ze vanzelf bij.
5. Eigen domein (optioneel): in het project **Custom domains** > **Set up a custom domain**.

Is het adres anders dan `https://lancelot.pages.dev`? Zet het juiste adres in `bron/site.json` en bouw opnieuw.

## Spelpagina's

Elk spel heeft een eigen pagina (`site/spellen/<id>.html`, `site/<taal>/spellen/<id>.html`) met de uitleg uit de app,
extra info uit `bron/spellen.json` (spelvorm en wat een goed antwoord geeft, in elke taal) en drie schermafbeeldingen
per taal in `site/beelden/<taal>/<id>-bord|cb|gsm.webp` (960×540, 800×450, 270×585). Voeg je een spel toe, zet het dan
ook in `bron/spellen.json`, anders faalt `npm test`. Zonder beelden toont de pagina enkel de tekst.

## Oefentoetsen

`site/oefentoets/` is een verborgen pagina (noindex, niet gelinkt) met wekelijkse oefentoetsen voor het 6de leerjaar, in een gewone en een 1B-versie. Alle toetsen staan in `site/oefentoets/data.js` (vraagtypes `mc`, `jf`, `invul`; bij begrijpend lezen `teksten` per niveau). Leerlingen melden zich aan met voornaam + eigen code van 4 cijfers; per gemaakte oefentoets worden enkel voornaam, toets, niveau, score en datum bewaard in Supabase (schema `oefentoets`, enkel bereikbaar via de functies `ot_aanmelden`, `ot_bewaar` en `ot_overzicht`). `site/oefentoets/leerkracht.html` toont het overzicht na een wachtwoord. `bouw.js` raakt deze map niet aan.
