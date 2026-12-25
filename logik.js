// Reine Logik ohne Oberfläche: Auslosen und Links in Wunschlisten.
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

  const logik = { auslosen, linksKuerzen, linksFinden };
  if (typeof module !== 'undefined') module.exports = logik;
  else root.Logik = logik;
})(this);
