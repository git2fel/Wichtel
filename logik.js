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

  // namen: ['Anna', ...], paare: [['Anna', 'Ben'], ...] (ziehen sich gegenseitig nicht)
  // Ergebnis: Map Schenkender -> Beschenkter, oder null, wenn es keine Lösung gibt.
  function auslosen(namen, paare) {
    const verboten = new Set();
    for (const [a, b] of paare) {
      verboten.add(JSON.stringify([a, b]));
      verboten.add(JSON.stringify([b, a]));
    }
    const erlaubt = (von, an) => von !== an && !verboten.has(JSON.stringify([von, an]));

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

  // Das Los steckt vollständig im Link hinter dem "#". Dieser Teil wird nie an einen Server geschickt.
  function losPacken({ von, an, datum, betrag }) {
    const bytes = new TextEncoder().encode(JSON.stringify([von, an, datum || '', betrag || '']));
    return btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function losLesen(text) {
    try {
      const roh = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
      const werte = JSON.parse(new TextDecoder('utf-8', { fatal: true })
        .decode(Uint8Array.from(roh, (z) => z.charCodeAt(0))));
      if (!Array.isArray(werte) || werte.length !== 4) return null;
      if (!werte.every((w) => typeof w === 'string') || !werte[0] || !werte[1]) return null;
      const [von, an, datum, betrag] = werte;
      return { von, an, datum, betrag };
    } catch {
      return null;
    }
  }

  const logik = { auslosen, losPacken, losLesen };
  if (typeof module !== 'undefined') module.exports = logik;
  else root.Logik = logik;
})(this);
