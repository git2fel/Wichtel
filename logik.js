// Reine Logik ohne Oberfläche: Auslosen und Verpacken der Lose in Links.
(function (root) {
  'use strict';

  function zufall(n) {
    // Gleichverteilte Zufallszahl 0..n-1
    const grenze = Math.floor(2 ** 32 / n) * n;
    const feld = new Uint32Array(1);
    do { crypto.getRandomValues(feld); } while (feld[0] >= grenze);
    return feld[0] % n;
  }

  function mischen(liste) {
    const a = liste.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = zufall(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const schluessel = (von, an) => JSON.stringify([von.toLowerCase(), an.toLowerCase()]);

  // paare: [['Anna', 'Ben'], ...] ziehen sich gegenseitig nie.
  // frueher: frühere Runden, die neueste zuerst, jede als [[Schenkender, Beschenkter], ...].
  // Frühere Paarungen werden vermieden. Geht das nicht auf, fallen die ältesten Runden zuerst weg.
  // Ergebnis: { lose: Map Schenkender -> Beschenkter, beachtet: Anzahl beachteter Runden } oder null.
  function auslosen(namen, paare, frueher = []) {
    for (let beachtet = frueher.length; beachtet >= 0; beachtet--) {
      const verboten = new Set();
      for (const [a, b] of paare) verboten.add(schluessel(a, b)).add(schluessel(b, a));
      for (const runde of frueher.slice(0, beachtet)) {
        for (const [von, an] of runde) verboten.add(schluessel(von, an));
      }
      const lose = verteilen(namen, (von, an) => von !== an && !verboten.has(schluessel(von, an)));
      if (lose) return { lose, beachtet };
    }
    return null;
  }

  function verteilen(namen, erlaubt) {
    // Erst faire Zufallsversuche: jede gültige Verteilung ist gleich wahrscheinlich.
    for (let versuch = 0; versuch < 2000; versuch++) {
      const ziele = mischen(namen);
      if (namen.every((n, i) => erlaubt(n, ziele[i]))) {
        return new Map(namen.map((n, i) => [n, ziele[i]]));
      }
    }

    // Bei sehr vielen Einschränkungen gezielt suchen (findet immer eine Lösung, falls es eine gibt).
    const schenktAn = new Map(); // Beschenkter -> Schenkender
    function vergeben(von, besucht) {
      for (const an of mischen(namen)) {
        if (!erlaubt(von, an) || besucht.has(an)) continue;
        besucht.add(an);
        if (!schenktAn.has(an) || vergeben(schenktAn.get(an), besucht)) {
          schenktAn.set(an, von);
          return true;
        }
      }
      return false;
    }
    for (const n of mischen(namen)) if (!vergeben(n, new Set())) return null;
    return new Map([...schenktAn].map(([an, von]) => [von, an]));
  }

  // Lose und Wunschlisten stecken vollständig im Link hinter dem "#".
  // Dieser Teil wird nie an einen Server geschickt.
  function zuText(bytes) {
    let roh = '';
    for (const b of bytes) roh += String.fromCharCode(b);
    return btoa(roh).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const zuBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));

  const packen = (werte) => zuText(new TextEncoder().encode(JSON.stringify(werte.map((w) => w || ''))));

  function lesen(text, anzahl, pflicht) {
    try {
      const werte = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(zuBytes(text)));
      if (!Array.isArray(werte) || werte.length !== anzahl) return null;
      if (!werte.every((w) => typeof w === 'string')) return null;
      return werte.slice(0, pflicht).every((w) => w.trim()) ? werte : null;
    } catch {
      return null;
    }
  }

  const losPacken = (l) => packen([l.von, l.an, l.datum, l.betrag, l.wuensche, l.hobbys]);
  function losLesen(text) {
    const w = lesen(text, 6, 2);
    return w && { von: w[0], an: w[1], datum: w[2], betrag: w[3], wuensche: w[4], hobbys: w[5] };
  }

  const listePacken = (l) => packen([l.name, l.wuensche, l.hobbys]);
  function listeLesen(text) {
    const w = lesen(text, 3, 1);
    return w && { name: w[0], wuensche: w[1], hobbys: w[2] };
  }

  // Eine ganze Runde für die Übergabe an ein anderes Gerät.
  // Erstes Zeichen: 1 = komprimiert, 0 = nicht (ältere Browser können nicht komprimieren).
  const strom = async (bytes, umwandler) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(umwandler)).arrayBuffer());

  async function rundePacken(runde) {
    const bytes = new TextEncoder().encode(JSON.stringify(runde));
    if (typeof CompressionStream === 'undefined') return '0' + zuText(bytes);
    return '1' + zuText(await strom(bytes, new CompressionStream('deflate')));
  }

  async function rundeLesen(text) {
    try {
      let bytes = zuBytes(text.slice(1));
      if (text[0] === '1') bytes = await strom(bytes, new DecompressionStream('deflate'));
      return rundePruefen(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    } catch {
      return null;
    }
  }

  // Übernimmt nur bekannte Felder in der erwarteten Form, sonst null.
  function rundePruefen(r) {
    const text = (t) => typeof t === 'string';
    const paare = (l) => Array.isArray(l) && l.every((p) => Array.isArray(p) && p.length === 2 && p.every(text));
    const gueltig = r && Array.isArray(r.namen) && r.namen.every(text) && paare(r.paare)
      && text(r.datum) && text(r.betrag) && (r.lose === null || paare(r.lose))
      && Array.isArray(r.verschickt) && r.verschickt.every(text)
      && Array.isArray(r.frueher) && r.frueher.every((f) => f && text(f.titel) && paare(f.lose))
      && r.wuensche && typeof r.wuensche === 'object'
      && Object.values(r.wuensche).every((w) => w && text(w.wuensche) && text(w.hobbys));
    if (!gueltig) return null;
    const { namen, wuensche, datum, betrag, lose, verschickt, frueher } = r;
    return { begonnen: true, namen, paare: r.paare, wuensche, datum, betrag, lose, luecken: !!r.luecken, verschickt, frueher };
  }

  // Amazon-Links sind oft riesig. Die Produktnummer genügt.
  function linksKuerzen(text) {
    return text.replace(/(https?:\/\/(?:www\.)?amazon\.[a-z.]+)\/(?:[^\s?#]*\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})(?![A-Z0-9])\S*/g, '$1/dp/$2');
  }

  // Zerlegt Text in Stücke: { text } oder { text, link }
  function linksFinden(text) {
    const teile = [];
    let ende = 0;
    for (const t of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"]+/gi)) {
      const link = t[0].replace(/[.,;:!?)]+$/, '');
      if (t.index > ende) teile.push({ text: text.slice(ende, t.index) });
      teile.push({ text: link, link: /^http/i.test(link) ? link : 'https://' + link });
      ende = t.index + link.length;
    }
    if (ende < text.length) teile.push({ text: text.slice(ende) });
    return teile;
  }

  const logik = { auslosen, losPacken, losLesen, listePacken, listeLesen, rundePacken, rundeLesen, linksKuerzen, linksFinden };
  if (typeof module !== 'undefined') module.exports = logik;
  else root.Logik = logik;
})(this);
