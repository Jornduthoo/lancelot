// Instellingen: eigen posters, waar de gegevens staan, back-ups, bijwerken en de firewall.
// Gebruikt socket, $ en esc uit host.js.
(() => {
  const ask = (event, arg) => new Promise(resolve => socket.emit(event, arg, resolve));

  function datum(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.toLocaleDateString('nl-BE')} om ${d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}`;
  }

  function kb(bytes) {
    return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} kB`;
  }

  // --- Posters ---
  const GRAPPIG = ['varken', 'gans', 'dikbuik', 'stokpaard', 'draak', 'zorp', 'miauw', 'selfie', 'krieeep', 'prinses', 'kip', 'wasdag', 'slak', 'tanden', 'spook', 'robopaard', 'koning', 'kaasdief'];
  $('po-fun').innerHTML = GRAPPIG.map(f => `<figure><img loading="lazy" src="/img/posters/${f}.webp" alt=""></figure>`).join('');
  $('po-aan').addEventListener('change', async e => toonPosters(await ask('posters-aan', e.target.checked)));
  $('po-grappig').addEventListener('change', async e => toonPosters(await ask('posters-grappig', e.target.checked)));

  function toonPosters(res) {
    if (res.error) return void ($('po-error').textContent = res.error);
    $('po-aan').checked = res.aan !== false;
    $('po-grappig').checked = res.grappig !== false;
    $('po-grappig').disabled = res.aan === false;
    $('po-grid').classList.toggle('off', res.aan === false);
    $('po-fun').classList.toggle('off', res.grappig === false || res.aan === false);
    $('po-count').textContent = `${res.posters.length} van de ${res.max} posters.`;
    $('po-grid').replaceChildren(...res.posters.map(file => {
      const fig = document.createElement('figure');
      fig.innerHTML = `<img loading="lazy" src="/posters/${encodeURIComponent(file)}?t=${Date.now()}" alt=""><button class="secondary" title="Weghalen">✕</button>`;
      fig.querySelector('button').addEventListener('click', async () => {
        if (await Ui.vraag('Deze poster weghalen?')) toonPosters(await ask('poster-del', file));
      });
      return fig;
    }));
  }

  // Vierkant bijsnijden en klein maken in de browser: zo blijft elke poster een paar tientallen kB.
  async function verklein(file) {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const c = document.createElement('canvas');
    c.width = c.height = 600;
    c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 600, 600);
    bmp.close && bmp.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return blob.arrayBuffer();
  }

  $('po-files').addEventListener('change', async e => {
    $('po-error').textContent = '';
    for (const file of [...e.target.files]) {
      try {
        const res = await ask('poster-add', await verklein(file));
        if (res.error) throw new Error(res.error);
        toonPosters(res);
      } catch (err) {
        $('po-error').textContent = err.message && !/decode|source/i.test(err.message) ? err.message : `${file.name} kon niet geopend worden.`;
        break;
      }
    }
    e.target.value = '';
  });

  // --- Gegevens en back-ups ---
  function toonGegevens(v) {
    if (v.error) return void ($('gg-error').textContent = v.error);
    $('gg-map').textContent = v.toon || v.map;
    $('gg-store').classList.toggle('hidden', !v.store);
    $('gg-melding').textContent = v.melding;
    $('gg-melding').classList.toggle('hidden', !v.melding);
    $('gg-verhuis').classList.toggle('hidden', v.vast);
    $('gg-uitleg').textContent = v.volgende
      ? `Bij de volgende start van LANcelot worden je gegevens gekopieerd naar ${v.volgende}. De oude map blijft staan zoals ze is.`
      : v.apart
        ? 'Je gegevens staan apart van de app: een update of herinstallatie raakt ze nooit. Verhuizen naar een andere map kan hieronder.'
        : 'Je gegevens staan nu in de map van de app. Zet ze apart, dan kan je de app later vervangen of opnieuw installeren zonder risico. Ze worden gekopieerd bij de volgende start van LANcelot (doe dat na de les); de oude map blijft staan.';
    if (document.activeElement !== $('gg-pad')) $('gg-pad').value = v.volgende || (v.apart ? v.map : v.standaard);
    $('gg-annuleer').classList.toggle('hidden', !v.volgende);
    $('bu-klaar').classList.toggle('hidden', !v.terugzetten);
    $('bu-klaar').innerHTML = v.terugzetten ? 'De back-up wordt teruggezet bij de volgende start van LANcelot (doe dat na de les). <button class="secondary" id="bu-annuleer">Annuleren</button>' : '';
    if (v.terugzetten) $('bu-annuleer').addEventListener('click', async () => toonGegevens(await ask('terugzetten-annuleer')));
    $('bu-lijst').replaceChildren(...v.backups.map(b => {
      const li = document.createElement('li');
      const soort = b.file.startsWith('auto_') ? 'automatisch' : b.file.startsWith('voor-') ? 'voor het terugzetten' : 'met de hand';
      const m = b.file.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)(\d\d)/);
      const wanneer = m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : b.file;
      li.innerHTML = `<span>${esc(wanneer)} · ${soort} · ${kb(b.size)}</span><a class="button secondary" href="/back-up/${encodeURIComponent(b.file)}" download>Download</a>`;
      return li;
    }));
  }

  $('gg-open').addEventListener('click', () => socket.emit('gegevens-open'));
  $('bu-open').addEventListener('click', () => socket.emit('backups-open'));
  $('gg-kies').addEventListener('click', async () => {
    $('gg-error').textContent = '';
    toonGegevens(await ask('gegevens-kies', $('gg-pad').value));
  });
  $('gg-annuleer').addEventListener('click', async () => {
    $('gg-error').textContent = '';
    const v = await ask('gegevens-get');
    toonGegevens(await ask('gegevens-kies', v.map));
  });
  $('bu-nu').addEventListener('click', async () => {
    $('bu-error').textContent = '';
    const res = await ask('backup-nu');
    if (res.error) $('bu-error').textContent = res.error;
    else toonGegevens(res);
  });
  $('bu-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    $('bu-error').textContent = '';
    if (!await Ui.vraag('Deze back-up terugzetten? Bij de volgende start van LANcelot vervangt hij je huidige klaslijst, logboek, quizzen... LANcelot bewaart eerst nog een back-up van hoe het nu is.')) return;
    try {
      const res = await (await fetch('/back-up/terugzetten', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })).json();
      if (res.error) throw new Error(res.error);
      toonGegevens(res);
    } catch (err) {
      $('bu-error').textContent = err.message;
    }
  });

  // --- Bijwerken ---
  function toonUpdate(v) {
    if (v.store) return;
    if (v.error) {
      $('up-error').textContent = v.error;
      if ($('up-status').textContent === 'Even geduld…') $('up-status').textContent = '';
      $('up-zoek').disabled = $('up-download').disabled = false;
      return;
    }
    $('up-error').textContent = v.fout || '';
    const nieuwst = v.nieuwste;
    const actueel = nieuwst && v.huidig && v.huidig.sha === nieuwst.sha;
    let tekst = v.huidig && v.huidig.datum ? `Jouw versie: ${datum(v.huidig.datum)}.` : 'Jouw versie: bijgewerkt met een zip.';
    // Een mislukte installatie krijgt een waarschuwing, geen vinkje.
    if (v.melding) tekst = `${/^Bijwerken lukte/.test(v.melding) ? '⚠️' : '✓'} ${v.melding} ${tekst}`;
    if (v.bezig) tekst = 'Even geduld…';
    else if (v.klaar && v.auto) tekst = `✓ Er staat een nieuwe versie klaar. LANcelot installeert ze vanzelf zodra er geen les loopt, of druk op "Nu herstarten en installeren".`;
    else if (v.klaar) tekst = `✓ Er staat een nieuwe versie klaar. Druk op "Nu herstarten en installeren" (doe dat na de les).`;
    else if (actueel) tekst += ' Dat is de nieuwste versie.';
    else if (nieuwst) tekst += ` Nieuwste versie: ${datum(nieuwst.datum)}${nieuwst.bericht ? ` (${nieuwst.bericht})` : ''}.`;
    $('up-status').textContent = tekst;
    $('up-download').classList.toggle('hidden', !nieuwst || actueel || !!v.klaar || v.bezig);
    $('up-annuleer').classList.toggle('hidden', !v.klaar);
    $('up-nu').classList.toggle('hidden', !v.klaar || v.bezig);
    $('up-zoek').disabled = $('up-download').disabled = v.bezig;
    if (document.activeElement !== $('up-bron')) $('up-bron').value = v.bron || '';
    if (typeof v.auto === 'boolean') $('up-auto').checked = v.auto;
  }
  const bezig = () => toonUpdate({ bezig: true });
  // Valt LANcelot weg terwijl hij zoekt, dan komt er nooit antwoord: na een tijd zeggen we dat, en bij het terugkomen halen we de stand opnieuw.
  let wachtUpdate = false;
  const vraagUpdate = (event, ms) => {
    wachtUpdate = true;
    return Promise.race([ask(event), new Promise(r => setTimeout(() => r({ error: 'LANcelot antwoordt niet. Herlaad de pagina en probeer opnieuw.' }), ms))])
      .finally(() => { wachtUpdate = false; });
  };
  socket.on('connect', async () => { if (wachtUpdate || $('up-zoek').disabled) toonUpdate(await ask('update-get')); });
  $('up-zoek').addEventListener('click', async () => { bezig(); toonUpdate(await vraagUpdate('update-zoek', 40000)); });
  $('up-download').addEventListener('click', async () => { bezig(); toonUpdate(await vraagUpdate('update-download', 6 * 60000)); });
  // Meteen installeren: LANcelot stopt even en start opnieuw; dit scherm laadt zichzelf daarna opnieuw.
  $('up-nu').addEventListener('click', async () => {
    let r = await ask('update-nu', false);
    if (r.vraag) {
      if (!await Ui.vraag('Er zijn leerlingen verbonden of er loopt een spel. Als LANcelot nu herstart, vallen ze even weg. Toch nu herstarten?')) return;
      r = await ask('update-nu', true);
    }
    if (r.error) { $('up-error').textContent = r.error; return; }
    $('up-status').textContent = 'LANcelot start opnieuw met de nieuwe versie. Even geduld, dit scherm laadt zichzelf opnieuw…';
    $('up-zoek').disabled = $('up-download').disabled = $('up-nu').disabled = $('up-annuleer').disabled = true;
  });
  $('up-annuleer').addEventListener('click', async () => toonUpdate(await ask('update-annuleer')));
  $('up-auto').addEventListener('change', async e => toonUpdate(await ask('update-auto', e.target.checked)));
  $('up-bron-zet').addEventListener('click', async () => toonUpdate(await ask('update-bron', $('up-bron').value)));
  // Een zip van LANcelot (bv. van een usb-stick): werkt zonder internet en zonder GitHub.
  $('up-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    bezig();
    try {
      const res = await (await fetch(`/bijwerken/bestand?naam=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })).json();
      toonUpdate(res);
    } catch (err) {
      toonUpdate({ error: err.message });
    }
  });

  // --- Store-versie: proefmaand, kopen, afsluiten ---
  function toonStore(v) {
    if (!v || !v.store) return;
    // De Store-versie is kleiner: zonder De Kronieken (methodes, Zonnewijzer, Zegelrol, Postduif) en zonder het Vlaamse startpakket.
    // Het vijfde blok heet er "Mijn klas": klaslijst, doelen, taken en resultaten.
    document.body.classList.add('store-versie');
    window.storeBlok?.();
    $('update-panel').classList.add('hidden');
    $('store-panel').classList.remove('hidden');
    $('sk-zet').classList.add('hidden');
    $('st-koop').href = $('store-tip-koop').href = v.koop;
    const proef = v.soort === 'proef';
    const tekst = proef
      ? (v.dagen ? (v.dagen === 1 ? 'Je proefmaand: nog 1 dag. Alles werkt volledig.' : `Je proefmaand: nog ${v.dagen} dagen. Alles werkt volledig.`) : 'Je proefmaand loopt. Alles werkt volledig.')
      : v.soort === 'volledig' ? '✓ LANcelot is gekocht. Bedankt!'
        : v.soort === 'verlopen' ? 'Je proefmaand is voorbij. Koop LANcelot om verder te spelen.'
          : '';
    $('st-stand').textContent = tekst;
    $('st-koop').classList.toggle('hidden', v.soort === 'volledig');
    // Op het startscherm: alleen in de laatste week van de proefmaand.
    const tip = proef && v.dagen && v.dagen <= 7;
    $('store-tip-tekst').textContent = tip ? tekst : '';
    $('store-tip').classList.toggle('hidden', !tip);
  }
  socket.on('store', toonStore);
  $('st-controleer').addEventListener('click', async () => {
    $('st-error').textContent = '';
    $('st-controleer').disabled = true;
    const res = await ask('store-controleer');
    $('st-controleer').disabled = false;
    if (res.error) return void ($('st-error').textContent = res.error);
    toonStore(res);
    if (res.soort === 'verlopen') location.href = '/licentie';
  });
  $('st-uit').addEventListener('click', async () => {
    if (!await Ui.vraag('LANcelot afsluiten? Leerlingen kunnen dan niet meer spelen tot je LANcelot opnieuw start.', { ja: 'Afsluiten', nee: 'Annuleren' })) return;
    const res = await ask('store-afsluiten');
    if (res.error) return void ($('st-error').textContent = res.error);
    document.body.innerHTML = '<p style="padding:24px;font-size:1.2rem">LANcelot is afgesloten. Je mag dit venster sluiten.</p>';
  });

  // --- Firewall ---
  $('fw-zet').addEventListener('click', async () => {
    $('fw-error').textContent = '';
    $('fw-zet').disabled = true;
    const res = await ask('firewall-zet');
    $('fw-zet').disabled = false;
    $('fw-error').textContent = res.error || '';
    if (res.ok) $('fw-zet').textContent = '✓ Firewall staat goed';
  });
  $('sk-zet').addEventListener('click', async () => {
    $('fw-error').textContent = '';
    const res = await ask('snelkoppeling');
    $('fw-error').textContent = res.error || '';
    if (res.ok) $('sk-zet').textContent = '✓ Snelkoppeling staat klaar';
  });

  // --- Chromebooks verbinden (Jorn 4 dec): de stappen en een kant-en-klaar bericht voor de ICT'er ---
  // Tot de eerste Chromebook verbonden is, staan Schermen en de Chromebook-knoppen nergens (html[data-cb=nee]).
  function cbInTeken() {
    if (!$('cb-in-bericht')) return;
    socket.emit('cb-lijst', {}, r => {
      if (!r || r.error) return;
      const n = (r.toestellen || []).filter(t => !t.nietHier).length;
      const ooit = document.documentElement.dataset.cb === 'ja';
      $('cb-in-stand').textContent = n ? `✓ ${n === 1 ? '1 Chromebook is nu verbonden.' : `${n} Chromebooks zijn nu verbonden.`}`
        : ooit ? '✓ Er was al een Chromebook verbonden. Nu is er geen enkele aan.' : 'Nog geen Chromebook verbonden.';
      $('cb-in-stand').classList.toggle('aan', !!(n || ooit));
      const beleid = JSON.stringify({ server: { Value: r.adres || 'http://ADRES-VAN-LANCELOT:3000' } });
      $('cb-in-bericht').value = [
        'Hallo,',
        '',
        'In mijn klas gebruik ik LANcelot. Kan jij de extensie "LANcelot in de klas" op de Chromebooks van mijn klas zetten? De zip zit in bijlage.',
        '',
        '1. Chrome Web Store: ga met het schoolaccount naar https://chrome.google.com/webstore/devconsole, kies Nieuw item en upload de zip. Zet de zichtbaarheid op Privé, alleen voor ons domein. Google keurt ze meestal binnen een paar dagen goed.',
        '2. Google Admin: maak onder de leerlingen een organisatie-eenheid voor mijn klas en zet mijn leerlingen erin.',
        '3. Apparaten › Chrome › Apps en extensies › Gebruikers en browsers › mijn klas: voeg de extensie toe (tabblad Privé) met Installatie forceren + vastzetten in browserwerkbalk.',
        `4. Plak bij die extensie onder Beleid voor extensies: ${beleid}`,
        '5. Zet in dezelfde eenheid: Incognitomodus niet toestaan, Gastmodus uit, Ontwikkelaarstools nooit, Taakbeheer: geen processen beëindigen.',
        '',
        'De extensie meldt alleen op school welke site openstaat, zodat ik leerlingen terug naar LANcelot kan sturen. Thuis meldt ze niets.',
        '',
        'Bedankt!',
      ].join('\n');
    });
  }
  if ($('cb-in-kopieer')) {
    $('cb-in-kopieer').addEventListener('click', () => {
      Ui.kopieer($('cb-in-bericht').value);
      Ui.melding('Het bericht staat klaar om te plakken, in een mail naar de ICT\'er.');
    });
    for (const b of document.querySelectorAll('#set-tabs [data-tab="chromebooks"]')) b.addEventListener('click', cbInTeken);
    socket.on('connect', cbInTeken);
    socket.on('cb-verbonden', cbInTeken);
  }

  // --- Bureau-pc: een tweede leerkrachtscherm koppelen ---
  let adres = '';
  let sc = { lijst: [], code: null, extern: false };
  let scKlok = null;
  socket.on('addresses', list => {
    adres = list && list[0] ? list[0].url.replace('http://', '') : '';
    toonSchermen();
  });
  socket.on('schermen', v => { sc = v || sc; toonSchermen(); });
  socket.on('scherm-gekoppeld', naam => Ui.melding(`${naam} is gekoppeld. Wat je daar doet, zie je ook hier.`));
  function toonSchermen() {
    $('sc-extern').classList.toggle('hidden', !sc.extern);
    $('sc-toon').classList.toggle('hidden', !sc.code);
    $('sc-code').classList.toggle('hidden', !!sc.code);
    $('sc-code').textContent = sc.lijst.length ? 'Nog een pc koppelen' : 'Koppelcode tonen';
    clearInterval(scKlok);
    if (sc.code) {
      $('sc-adres').textContent = `${adres || 'het adres van LANcelot'}/koppel`;
      $('sc-cijfers').textContent = `${sc.code.code.slice(0, 3)} ${sc.code.code.slice(3)}`;
      const tik = () => {
        const s = Math.max(0, Math.round((sc.code.tot - Date.now()) / 1000));
        $('sc-tot').textContent = s ? `Nog ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} geldig, voor één scherm.` : 'De code is verlopen.';
        if (!s) { sc.code = null; toonSchermen(); }
      };
      tik();
      scKlok = setInterval(tik, 1000);
    }
    const lijst = $('sc-lijst');
    if (!sc.lijst.length) return void (lijst.innerHTML = '<li class="muted small">Nog geen scherm gekoppeld.</li>');
    lijst.replaceChildren(...sc.lijst.map(s => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="sc-stip${s.open ? ' aan' : ''}" title="${s.open ? 'Nu open' : 'Niet open'}"></span>`
        + `<span class="sc-naam">${esc(s.naam)}<small class="muted">${s.open ? 'nu open' : `laatst ${datum(s.laatst)}`}${s.ip ? ` · ${esc(s.ip)}` : ''}</small></span>`;
      const b = document.createElement('button');
      b.className = 'secondary';
      b.textContent = 'Ontkoppelen';
      b.addEventListener('click', async () => {
        if (!await Ui.vraag(`${s.naam} ontkoppelen? Dat scherm kan dan niets meer als leerkracht, tot je het opnieuw koppelt.`, { ja: 'Ontkoppelen', nee: 'Annuleren' })) return;
        const res = await ask('schermen-ontkoppel', s.id);
        $('sc-error').textContent = res.error || '';
      });
      li.append(b);
      return li;
    }));
  }
  $('sc-code').addEventListener('click', async () => {
    const res = await ask('schermen-code', true);
    $('sc-error').textContent = res.error || '';
  });
  $('sc-stop').addEventListener('click', () => ask('schermen-code', false));
  socket.on('sp-aan', aan => { $('sc-gelijk').checked = aan !== false; });
  $('sc-gelijk').addEventListener('change', e => socket.emit('sp-zet', e.target.checked));

  $('open-settings').addEventListener('click', async () => {
    toonPosters(await ask('posters-get'));
    toonGegevens(await ask('gegevens-get'));
    toonUpdate(await ask('update-get'));
  });

})();
