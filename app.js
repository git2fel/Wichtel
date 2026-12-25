'use strict';

const SPEICHER = 'wichteln';
const app = document.getElementById('app');
const leer = () => ({ namen: [], paare: [], datum: '', betrag: '', lose: null, verschickt: [] });

let runde = laden();

function laden() {
  try { return { ...leer(), ...JSON.parse(localStorage.getItem(SPEICHER)) }; } catch { return leer(); }
}
function sichern() {
  try { localStorage.setItem(SPEICHER, JSON.stringify(runde)); } catch { /* privater Modus: läuft ohne Speichern weiter */ }
}

// Baut ein Element. Texte landen immer als Text, nie als HTML.
function el(tag, werte = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(werte)) {
    if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kinder.filter((k) => k !== null));
  return e;
}
const knopf = (text, onclick, className = '') => el('button', { type: 'button', className, onclick }, text);

function zeige(...teile) {
  app.replaceChildren(...teile.filter((t) => t !== null));
  window.scrollTo(0, 0);
  const titel = app.querySelector('h1');
  titel.tabIndex = -1;
  titel.focus({ preventScroll: true }); // Vorleseprogramme lesen so die neue Seite vor
}

function gehe(ziel) {
  if (location.hash === '#' + ziel) weiche(); else location.hash = ziel;
}

function datumText(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? '' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

const whatsapp = (text) => 'https://wa.me/?text=' + encodeURIComponent(text);
const sms = (text) => 'sms:?&body=' + encodeURIComponent(text); // diese Form verstehen iPhone und Android

/* ---------- Seiten für die Person, die das Wichteln organisiert ---------- */

function seiteStart() {
  const weiter = runde.namen.length > 0;
  zeige(
    el('h1', {}, 'Wichteln'),
    el('p', {}, 'Namen eintragen, auslosen, Lose per WhatsApp oder SMS verschicken. Fertig.'),
    weiter ? knopf(runde.lose ? 'Zu den Losen' : 'Weitermachen', () => gehe(runde.lose ? 'lose' : 'namen'), 'haupt gross') : null,
    knopf('Neues Wichteln starten', () => {
      if (weiter && !confirm('Das bisherige Wichteln wird gelöscht. Neu anfangen?')) return;
      runde = leer();
      sichern();
      gehe('namen');
    }, weiter ? '' : 'haupt gross'),
  );
}

function seiteNamen() {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const liste = el('ul', { className: 'namen' });
  const eingabe = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'words', maxLength: 40, enterKeyHint: 'done' });

  function auffrischen() {
    liste.replaceChildren(...runde.namen.map((n) => el('li', {},
      el('span', {}, n),
      el('button', {
        type: 'button', ariaLabel: n + ' entfernen',
        onclick: () => {
          runde.namen = runde.namen.filter((x) => x !== n);
          runde.paare = runde.paare.filter((p) => !p.includes(n));
          sichern();
          auffrischen();
        },
      }, 'Entfernen'))));
  }

  // true, wenn das Feld leer war oder der Name übernommen wurde
  function dazu() {
    const name = eingabe.value.trim().replace(/\s+/g, ' ');
    fehler.textContent = '';
    if (!name) return true;
    if (runde.namen.some((n) => n.toLowerCase() === name.toLowerCase())) {
      fehler.textContent = `„${name}“ steht schon auf der Liste. Nimm zum Beispiel den Nachnamen dazu.`;
      return false;
    }
    runde.namen.push(name);
    sichern();
    eingabe.value = '';
    auffrischen();
    return true;
  }

  auffrischen();
  zeige(
    el('p', { className: 'schritt' }, 'Schritt 1 von 3'),
    el('h1', {}, 'Wer macht mit?'),
    el('p', { className: 'hinweis' }, 'Denk auch an dich selbst.'),
    el('form', { onsubmit: (e) => { e.preventDefault(); dazu(); eingabe.focus(); } },
      el('label', {}, 'Name', eingabe),
      el('button', { type: 'submit' }, 'Name hinzufügen')),
    liste,
    fehler,
    knopf('Weiter', () => {
      if (!dazu()) return;
      if (runde.namen.length < 3) {
        fehler.textContent = 'Es müssen mindestens 3 Personen mitmachen.';
        return;
      }
      gehe('paare');
    }, 'haupt gross'),
  );
}

function seitePaare() {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const auswahl = (text) => {
    const s = el('select', {}, el('option', { value: '' }, 'Bitte wählen'), ...runde.namen.map((n) => el('option', { value: n }, n)));
    return [s, el('label', {}, text, s)];
  };
  const [a, feldA] = auswahl('Diese Person');
  const [b, feldB] = auswahl('und diese Person');

  // true, wenn nichts ausgewählt war oder das Paar übernommen wurde
  function dazu() {
    fehler.textContent = '';
    if (!a.value && !b.value) return true;
    if (!a.value || !b.value || a.value === b.value) {
      fehler.textContent = 'Bitte zwei verschiedene Personen auswählen.';
      return false;
    }
    if (!runde.paare.some((p) => p.includes(a.value) && p.includes(b.value))) runde.paare.push([a.value, b.value]);
    sichern();
    return true;
  }

  zeige(
    el('p', { className: 'schritt' }, 'Schritt 2 von 3'),
    el('h1', {}, 'Wer soll sich nicht gegenseitig ziehen?'),
    el('p', { className: 'hinweis' }, 'Zum Beispiel Ehepaare. Wenn das egal ist, tippe einfach auf „Weiter“.'),
    runde.paare.length ? el('ul', { className: 'namen' }, ...runde.paare.map((p) => el('li', {},
      el('span', {}, p.join(' und ')),
      el('button', {
        type: 'button', ariaLabel: p.join(' und ') + ' entfernen',
        onclick: () => { runde.paare = runde.paare.filter((x) => x !== p); sichern(); seitePaare(); },
      }, 'Entfernen')))) : null,
    feldA, feldB,
    knopf('Paar hinzufügen', () => {
      if (!a.value && !b.value) { fehler.textContent = 'Bitte zuerst zwei Personen auswählen.'; return; }
      if (dazu()) seitePaare();
    }),
    fehler,
    knopf('Weiter', () => { if (dazu()) gehe('details'); }, 'haupt gross'),
    knopf('Zurück', () => gehe('namen'), 'schlicht'),
  );
}

function seiteDetails() {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const datum = el('input', { type: 'date', value: runde.datum, onchange: () => { runde.datum = datum.value; sichern(); } });
  const betrag = el('input', { type: 'text', value: runde.betrag, maxLength: 30, placeholder: 'zum Beispiel 20 Euro', oninput: () => { runde.betrag = betrag.value.trim(); sichern(); } });
  zeige(
    el('p', { className: 'schritt' }, 'Schritt 3 von 3'),
    el('h1', {}, 'Wann und wie viel?'),
    el('p', { className: 'hinweis' }, 'Beides ist freiwillig.'),
    el('label', {}, 'Tag der Bescherung', datum),
    el('label', {}, 'Ein Geschenk kostet höchstens', betrag),
    fehler,
    knopf('Jetzt auslosen', () => {
      const lose = Logik.auslosen(runde.namen, runde.paare);
      if (!lose) {
        fehler.textContent = 'So geht die Auslosung nicht auf. Geh zurück und entferne ein Paar oder nimm mehr Personen dazu.';
        return;
      }
      runde.lose = [...lose];
      runde.verschickt = [];
      sichern();
      gehe('lose');
    }, 'haupt gross'),
    knopf('Zurück', () => gehe('paare'), 'schlicht'),
  );
}

function seiteLose() {
  const basis = location.href.split('#')[0];

  function karte([von, an]) {
    const link = basis + '#los=' + Logik.losPacken({ von, an, datum: runde.datum, betrag: runde.betrag });
    const text = `Hallo ${von}! Wir wichteln. Tippe auf den Link, dann siehst du, wen du beschenkst: ${link}`;
    const fertig = runde.verschickt.includes(von);
    const merken = () => {
      if (!runde.verschickt.includes(von)) runde.verschickt.push(von);
      sichern();
      // Kurz warten, damit der angetippte Link noch normal öffnet
      setTimeout(() => { if (location.hash === '#lose') neu.replaceWith(karte([von, an])); }, 300);
    };
    const neu = el('li', { className: 'person' + (fertig ? ' fertig' : '') },
      el('h2', {}, von),
      fertig ? el('p', { className: 'status' }, '✓ Erledigt') : null,
      el('a', { className: 'knopf' + (fertig ? '' : ' haupt'), href: whatsapp(text), target: '_blank', rel: 'noopener', onclick: merken }, 'Mit WhatsApp schicken'),
      el('div', { className: 'zwei' },
        el('a', { className: 'knopf', href: sms(text), onclick: merken }, 'Per SMS'),
        knopf('Hier zeigen', () => { merken(); location.href = link; })));
    return neu;
  }

  zeige(
    el('h1', {}, 'Ausgelost! Jetzt die Lose verschicken'),
    el('p', {}, 'Tippe bei jeder Person auf einen Knopf und wähle sie dann in deinen Kontakten aus. Wer gerade neben dir sitzt, kann mit „Hier zeigen“ selbst nachsehen.'),
    /^https?:$/.test(location.protocol) && !['localhost', '127.0.0.1'].includes(location.hostname) ? null
      : el('p', { className: 'fehler' }, 'Achtung: Die App ist noch nicht im Internet. Verschickte Links lassen sich auf anderen Handys nicht öffnen.'),
    el('ul', {}, ...runde.lose.map(karte)),
    el('hr'),
    knopf('Etwas ändern und neu auslosen', () => {
      if (!confirm('Die jetzigen Lose gelten dann nicht mehr, und alle brauchen ein neues. Trotzdem ändern?')) return;
      runde.lose = null;
      runde.verschickt = [];
      sichern();
      gehe('namen');
    }),
    knopf('Zur Startseite', () => gehe(''), 'schlicht'),
  );
}

/* ---------- Seiten für die Person, die ein Los bekommt ---------- */

function seiteLosZu(los) {
  zeige(
    el('h1', {}, `Hallo ${los.von}!`),
    el('p', {}, 'Hier erfährst du, wen du beschenkst. Pass auf, dass niemand mitschaut.'),
    knopf('Los öffnen', () => seiteLosOffen(los), 'haupt gross'),
    el('p', { className: 'hinweis' }, `Du bist nicht ${los.von}? Dann bitte nicht öffnen.`),
  );
}

function seiteLosOffen(los) {
  const datum = los.datum ? datumText(los.datum) : '';
  zeige(
    el('h1', {}, `${los.von}, das ist dein Los`),
    el('p', { className: 'los' }, 'Du beschenkst', el('strong', {}, los.an)),
    datum ? el('p', { className: 'daten' }, `Bescherung: ${datum}`) : null,
    los.betrag ? el('p', { className: 'daten' }, `Höchstens: ${los.betrag}`) : null,
    el('p', {}, 'Bitte nicht weitersagen!'),
    knopf('Los wieder verdecken', () => seiteLosZu(los), 'haupt'),
    el('hr'),
    knopf('Ich möchte mir etwas wünschen', () => seiteWunsch(los)),
  );
}

function seiteWunsch(los) {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const feld = el('textarea', { maxLength: 500 });
  const senden = (adresse) => (e) => {
    const wunsch = feld.value.trim();
    if (!wunsch) {
      e.preventDefault();
      fehler.textContent = 'Bitte zuerst einen Wunsch eintragen.';
      feld.focus();
      return;
    }
    fehler.textContent = '';
    e.currentTarget.href = adresse(`Wichteln: ${los.von} wünscht sich: ${wunsch}`);
  };
  zeige(
    el('h1', {}, 'Was wünschst du dir?'),
    el('p', {}, 'Schick deinen Wunsch an alle, am besten in eure gemeinsame WhatsApp-Gruppe. So erfährt ihn auch dein Wichtel.'),
    el('label', {}, 'Mein Wunsch', feld),
    fehler,
    el('a', { className: 'knopf haupt', href: '#', target: '_blank', rel: 'noopener', onclick: senden(whatsapp) }, 'Mit WhatsApp schicken'),
    el('a', { className: 'knopf', href: '#', onclick: senden(sms) }, 'Per SMS schicken'),
    knopf('Zurück', () => seiteLosZu(los), 'schlicht'),
  );
}

function seiteKaputt() {
  zeige(
    el('h1', {}, 'Dieser Link ist unvollständig'),
    el('p', {}, 'Bitte die Person, die das Wichteln organisiert, dir den Link noch einmal zu schicken.'),
  );
}

/* ---------- Welche Seite ist dran? ---------- */

function weiche() {
  const ziel = location.hash.slice(1);
  if (ziel.startsWith('los=')) {
    const los = Logik.losLesen(ziel.slice(4));
    return los ? seiteLosZu(los) : seiteKaputt();
  }
  // Nach der Auslosung nicht versehentlich zurück in die Eingabe rutschen
  if (runde.lose && ['namen', 'paare', 'details', 'lose'].includes(ziel)) return seiteLose();
  if (ziel === 'namen') return seiteNamen();
  if (ziel === 'paare' && runde.namen.length >= 3) return seitePaare();
  if (ziel === 'details' && runde.namen.length >= 3) return seiteDetails();
  return seiteStart();
}

window.addEventListener('hashchange', weiche);
weiche();
