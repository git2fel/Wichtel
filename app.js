'use strict';

const SPEICHER = 'wichteln';
const MEINE_LISTE = 'wichteln-meine-liste';
const app = document.getElementById('app');
const HOBBYS = ['Lesen', 'Kochen', 'Backen', 'Garten', 'Musik', 'Basteln', 'Handarbeit', 'Wandern', 'Sport', 'Reisen', 'Spiele', 'Tiere'];
const MAX_LISTE = 900; // hält Links kurz genug für SMS

// wuensche: { Name: { wuensche, hobbys } }
// frueher: [{ titel, lose: [[von, an], ...], selbst: true, wenn von Hand eingetragen }], neueste zuerst
const leer = () => ({ begonnen: false, namen: [], paare: [], wuensche: Object.create(null), datum: '', betrag: '', lose: null, luecken: false, verschickt: [], frueher: [] });

let stand = null; // zuletzt gelesener oder geschriebener Speicherinhalt
let runde = laden();

function laden() {
  try {
    stand = localStorage.getItem(SPEICHER);
    const r = { ...leer(), ...JSON.parse(stand) };
    r.wuensche = Object.assign(Object.create(null), r.wuensche);
    return r;
  } catch { return leer(); }
}
function sichern() {
  try {
    const neu = JSON.stringify(runde);
    localStorage.setItem(SPEICHER, neu);
    stand = neu;
  } catch { /* privater Modus: läuft ohne Speichern weiter */ }
}

// Wunschlisten aus WhatsApp öffnen sich in einem neuen Tab. Ein älterer Tab muss
// deren Änderungen übernehmen, sonst würde er sie beim nächsten Speichern überschreiben.
function abgleichen() {
  let jetzt = null;
  try { jetzt = localStorage.getItem(SPEICHER); } catch { return; }
  if (jetzt === null || jetzt === stand) return;
  runde = laden();
  if (/^#(namen|paare|details|frueher|lose|uebergeben)?$/.test(location.hash)) weiche();
}
window.addEventListener('storage', abgleichen);
document.addEventListener('visibilitychange', () => { if (!document.hidden) abgleichen(); });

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
const basis = () => location.href.split('#')[0];
const sms = (text) => 'sms:?&body=' + encodeURIComponent(text); // diese Form verstehen iPhone und Android

async function seiteUebergeben() {
  const link = `${basis()}#runde=${await Logik.rundePacken(runde)}`;
  if (location.hash !== '#uebergeben') return;
  const text = `Hier ist unser Wichteln zum Weiterführen. Bitte nicht in die Gruppe schicken! ${link}`;
  const meldung = el('p', { className: 'status', role: 'status' });
  const kopieren = knopf('Link kopieren', async () => {
    try {
      await navigator.clipboard.writeText(text);
      meldung.textContent = '✓ Kopiert. Du kannst ihn jetzt zum Beispiel in eine E-Mail einfügen.';
    } catch { meldung.textContent = 'Kopieren hat nicht geklappt. Bitte nimm WhatsApp.'; }
  });
  zeige(
    el('h1', {}, 'Wichteln übergeben'),
    el('p', {}, 'Schick diesen Link an die Person, die weitermachen soll, oder an dich selbst für dein neues Handy. Namen, Wunschlisten und frühere Auslosungen kommen mit.'),
    el('p', {}, runde.lose ? 'Die Lose sind auch dabei. Schick den Link deshalb nur an diese eine Person.' : 'Schick den Link nur an diese eine Person.'),
    nochNichtOnline(),
    el('a', { className: 'knopf haupt gross', href: whatsapp(text), target: '_blank', rel: 'noopener' }, 'Mit WhatsApp schicken'),
    andereApp(() => text),
    kopieren,
    meldung,
    el('p', { className: 'hinweis' }, 'Danach bitte nur noch auf dem anderen Handy weitermachen. Änderungen hier kommen dort nicht mehr an.'),
    knopf('Zur Startseite', () => gehe(''), 'schlicht'),
  );
}

// Jemand öffnet den Link aus der Übergabe
async function seiteUebernehmen(text) {
  const neue = await Logik.rundeLesen(text);
  if (location.hash !== '#runde=' + text) return;
  if (!neue) return seiteKaputt();
  zeige(
    el('h1', {}, 'Dieses Wichteln weiterführen?'),
    neue.namen.length ? el('p', {}, `Es machen mit: ${neue.namen.join(', ')}.`) : null,
    el('p', {}, neue.lose ? 'Es ist schon ausgelost.' : 'Es ist noch nicht ausgelost.'),
    knopf('Ja, ich mache weiter', () => {
      if ((runde.namen.length || runde.frueher.length)
        && !confirm('Auf diesem Handy gibt es schon ein Wichteln. Es wird mitsamt seinen früheren Auslosungen ersetzt. Trotzdem weitermachen?')) return;
      runde = { ...neue, wuensche: Object.assign(Object.create(null), neue.wuensche) };
      sichern();
      gehe(runde.lose ? 'lose' : 'namen');
    }, 'haupt gross'),
    knopf('Nein', () => gehe(''), 'schlicht'),
  );
}

function nochNichtOnline() {
  if (/^https?:$/.test(location.protocol) && !['localhost', '127.0.0.1'].includes(location.hostname)) return null;
  return el('p', { className: 'fehler' }, 'Achtung: Die App ist noch nicht im Internet. Verschickte Links lassen sich auf anderen Handys nicht öffnen.');
}

// Teilen-Menü des Handys: Threema, Signal, E-Mail und alles andere, was installiert ist.
// text() liefert den Text oder null, wenn noch etwas fehlt.
function andereApp(text, danach = () => {}) {
  const k = knopf('Threema und andere', async () => {
    const t = text();
    if (!t) return;
    try {
      if (navigator.share) {
        await navigator.share({ text: t });
      } else {
        await navigator.clipboard.writeText(t);
        k.textContent = '✓ Kopiert. Jetzt in Threema einfügen';
        await new Promise((fertig) => { setTimeout(fertig, 2500); });
        k.textContent = 'Threema und andere';
      }
      danach();
    } catch (e) {
      if (e.name !== 'AbortError') alert('Das hat nicht geklappt. Bitte nimm WhatsApp oder SMS.');
    }
  });
  return k;
}

/* ---------- Seiten für die Person, die das Wichteln organisiert ---------- */

function neuAnfangen(personenBehalten) {
  const alt = runde;
  runde = { ...leer(), frueher: alt.frueher };
  if (alt.lose) {
    const jahr = (alt.datum || '').slice(0, 4) || String(new Date().getFullYear());
    runde.frueher = [{ titel: 'Wichteln ' + jahr, lose: alt.lose }, ...alt.frueher];
  }
  if (personenBehalten) { runde.namen = alt.namen; runde.paare = alt.paare; }
  sichern();
  gehe('namen');
}

function seiteStart() {
  const weiter = runde.namen.length > 0;
  zeige(
    el('h1', {}, 'Wichteln'),
    el('p', {}, 'Namen eintragen, auslosen, Lose per WhatsApp oder SMS verschicken. Fertig.'),
    weiter ? knopf(runde.lose ? 'Zu den Losen' : 'Weitermachen', () => gehe(runde.lose ? 'lose' : 'namen'), 'haupt gross') : null,
    runde.lose
      ? knopf('Nächstes Wichteln, gleiche Personen', () => {
        if (confirm('Neues Wichteln beginnen? Die jetzigen Lose werden gemerkt, damit niemand wieder dieselbe Person zieht. Verschickte Links funktionieren weiter.')) neuAnfangen(true);
      }) : null,
    knopf(runde.lose ? 'Nächstes Wichteln, andere Personen' : 'Neues Wichteln starten', () => {
      if (weiter && !confirm(runde.lose
        ? 'Neues Wichteln mit anderen Personen beginnen? Die jetzigen Lose werden gemerkt.'
        : 'Die eingetragenen Namen und Wunschlisten werden gelöscht. Neu anfangen?')) return;
      neuAnfangen(false);
    }, weiter ? '' : 'haupt gross'),
    weiter || runde.frueher.length ? knopf('Auf ein anderes Handy übergeben', () => gehe('uebergeben')) : null,
    knopf('Nur meine Wunschliste schreiben', () => gehe('wunschliste'), 'schlicht'),
  );
}

function seiteNamen() {
  if (!runde.begonnen) { runde.begonnen = true; sichern(); }
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const liste = el('ul', { className: 'namen' });
  const eingabe = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'words', maxLength: 40, enterKeyHint: 'done' });

  function auffrischen() {
    liste.replaceChildren(...runde.namen.map((n) => el('li', {},
      el('span', {}, n),
      el('div', { className: 'aktionen' },
        el('button', {
          type: 'button', className: 'gruen', ariaLabel: 'Wunschliste von ' + n,
          onclick: () => { if (dazu()) seiteWunschEintragen(n); },
        }, runde.wuensche[n] ? '✓ Wunschliste' : 'Wunschliste'),
        el('button', {
          type: 'button', ariaLabel: n + ' entfernen',
          onclick: () => {
            if (runde.wuensche[n] && !confirm(`${n} mitsamt der Wunschliste entfernen?`)) return;
            runde.namen = runde.namen.filter((x) => x !== n);
            runde.paare = runde.paare.filter((p) => !p.includes(n));
            delete runde.wuensche[n];
            sichern();
            auffrischen();
          },
        }, 'Entfernen')))));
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

  const einladung = `Wir wichteln! Bitte tippe auf den Link und schreib deine Wunschliste: ${basis()}#wunschliste`;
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
    el('hr'),
    el('h2', {}, 'Wunschlisten einsammeln'),
    el('p', {}, 'Schick allen eine Einladung, zum Beispiel in die Familiengruppe. Jeder schreibt seine Wunschliste und schickt sie dir zurück. Tippe dann auf den Link in der Antwort, und sie steht hier.'),
    nochNichtOnline(),
    el('a', { className: 'knopf', href: whatsapp(einladung), target: '_blank', rel: 'noopener' }, 'Einladen mit WhatsApp'),
    el('a', { className: 'knopf', href: sms(einladung) }, 'Einladen per SMS'),
    andereApp(() => einladung),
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
    knopf(runde.frueher.length ? 'Frühere Auslosungen ansehen' : 'Frühere Auslosungen eintragen', () => gehe('frueher')),
    el('p', { className: 'hinweis' }, runde.frueher.length
      ? 'Frühere Auslosungen werden beachtet: Niemand zieht wieder dieselbe Person, solange es aufgeht.'
      : 'Damit niemand wieder dieselbe Person zieht.'),
    fehler,
    knopf('Jetzt auslosen', () => {
      const ergebnis = Logik.auslosen(runde.namen, runde.paare, runde.frueher.map((f) => f.lose));
      if (!ergebnis) {
        fehler.textContent = 'So geht die Auslosung nicht auf. Geh zurück und entferne ein Paar oder nimm mehr Personen dazu.';
        return;
      }
      runde.lose = [...ergebnis.lose];
      runde.luecken = ergebnis.beachtet < runde.frueher.length;
      runde.verschickt = [];
      sichern();
      gehe('lose');
    }, 'haupt gross'),
    knopf('Zurück', () => gehe('paare'), 'schlicht'),
  );
}

function seiteFrueher() {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const auswahl = (text) => {
    const s = el('select', {}, el('option', { value: '' }, 'Bitte wählen'), ...runde.namen.map((n) => el('option', { value: n }, n)));
    return [s, el('label', {}, text, s)];
  };
  const [von, feldVon] = auswahl('Diese Person');
  const [an, feldAn] = auswahl('hat beschenkt');
  const zeile = (text, name, entfernen) => el('li', {}, el('span', {}, text),
    el('button', { type: 'button', ariaLabel: name + ' entfernen', onclick: () => { entfernen(); sichern(); seiteFrueher(); } }, 'Entfernen'));

  function dazu() {
    fehler.textContent = '';
    if (!von.value && !an.value) return true;
    if (!von.value || !an.value || von.value === an.value) {
      fehler.textContent = 'Bitte zwei verschiedene Personen auswählen.';
      return false;
    }
    let selbst = runde.frueher.find((f) => f.selbst);
    if (!selbst) {
      selbst = { titel: 'Von Hand eingetragen', selbst: true, lose: [] };
      runde.frueher.unshift(selbst);
    }
    if (!selbst.lose.some(([a, b]) => a === von.value && b === an.value)) selbst.lose.push([von.value, an.value]);
    sichern();
    return true;
  }

  zeige(
    el('h1', {}, 'Frühere Auslosungen'),
    el('p', { className: 'hinweis' }, 'Auslosungen aus dieser App merkt sich dieses Gerät von selbst. Ältere kannst du hier eintragen.'),
    runde.frueher.length ? el('ul', { className: 'namen' }, ...runde.frueher.flatMap((f) => (f.selbst
      ? f.lose.map((l) => zeile(`${l[0]} beschenkte ${l[1]}`, `${l[0]} beschenkte ${l[1]}`, () => {
        f.lose = f.lose.filter((x) => x !== l);
        if (!f.lose.length) runde.frueher = runde.frueher.filter((x) => x !== f);
      }))
      : [zeile(`${f.titel} (${f.lose.length} Personen)`, f.titel, () => { runde.frueher = runde.frueher.filter((x) => x !== f); })]))) : null,
    feldVon, feldAn,
    knopf('Eintragen', () => {
      if (!von.value && !an.value) { fehler.textContent = 'Bitte zuerst zwei Personen auswählen.'; return; }
      if (dazu()) seiteFrueher();
    }),
    fehler,
    knopf('Fertig', () => { if (dazu()) gehe('details'); }, 'haupt gross'),
  );
}

function seiteLose() {
  function karte([von, an]) {
    const link = basis() + '#los=' + Logik.losPacken({ von, an, datum: runde.datum, betrag: runde.betrag, ...runde.wuensche[an] });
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
      andereApp(() => text, merken),
      el('div', { className: 'zwei' },
        el('a', { className: 'knopf', href: sms(text), onclick: merken }, 'Per SMS'),
        knopf('Hier zeigen', () => { merken(); location.href = link; })));
    return neu;
  }

  zeige(
    el('h1', {}, 'Ausgelost! Jetzt die Lose verschicken'),
    el('p', {}, 'Tippe bei jeder Person auf einen Knopf und wähle sie dann in deinen Kontakten aus. Wer gerade neben dir sitzt, kann mit „Hier zeigen“ selbst nachsehen.'),
    nochNichtOnline(),
    runde.luecken ? el('p', { className: 'hinweis' }, 'Hinweis: Nicht alle früheren Auslosungen konnten beachtet werden. Dafür sind es zu wenige Personen.') : null,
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
    los.wuensche || los.hobbys
      ? el('section', { className: 'liste' }, el('h2', {}, `Wunschliste von ${los.an}`), ...listeZeigen(los))
      : el('p', { className: 'hinweis' }, `${los.an} hat noch keine Wunschliste geschickt.`),
    el('p', {}, 'Bitte nicht weitersagen!'),
    knopf('Los wieder verdecken', () => seiteLosZu(los), 'haupt'),
    el('hr'),
    knopf('Meine eigene Wunschliste', () => seiteWunschliste(los)),
  );
}

/* ---------- Wunschlisten ---------- */

function listeZeigen({ wuensche, hobbys }) {
  const text = (t) => el('p', { className: 'freitext' }, ...Logik.linksFinden(t).map((s) => (s.link
    ? el('a', { href: s.link, target: '_blank', rel: 'noopener noreferrer' }, s.text) : s.text)));
  return [
    wuensche ? el('h3', {}, 'Wünsche') : null, wuensche ? text(wuensche) : null,
    hobbys ? el('h3', {}, 'Hobbys und Interessen') : null, hobbys ? text(hobbys) : null,
  ];
}

// Die Eingabefelder. lesen() liefert { wuensche, hobbys } oder null und zeigt dann selbst den Fehler.
function wunschFelder(vorher = {}) {
  const fehler = el('p', { className: 'fehler', role: 'alert' });
  const wuensche = el('textarea', { value: vorher.wuensche || '', placeholder: 'zum Beispiel: Tee, ein Krimi, warme Socken' });
  const alt = (vorher.hobbys || '').split(',').map((h) => h.trim()).filter(Boolean);
  const chips = HOBBYS.map((h) => {
    const c = knopf(h, () => {
      c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
      fehlerWeg();
    }, 'chip');
    c.setAttribute('aria-pressed', String(alt.includes(h)));
    return c;
  });
  const sonst = el('input', { type: 'text', value: alt.filter((h) => !HOBBYS.includes(h)).join(', ') });
  return {
    fehler,
    teile: [
      el('label', {}, 'Das wünsche ich mir', wuensche),
      el('p', { className: 'hinweis' }, 'Schreib einfach drauflos. Du kannst auch Links aus dem Internet einfügen.'),
      el('h2', { id: 'hobbys' }, 'Das mache ich gern'),
      el('div', { className: 'chips', role: 'group', 'aria-labelledby': 'hobbys' }, ...chips),
      el('label', {}, 'Sonst noch etwas?', sonst),
      fehler,
    ],
    lesen() {
      const liste = {
        wuensche: Logik.linksKuerzen(wuensche.value.trim()),
        hobbys: [...chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.textContent), sonst.value.trim()].filter(Boolean).join(', '),
      };
      fehler.textContent = '';
      if (!liste.wuensche && !liste.hobbys) fehler.textContent = 'Bitte schreib einen Wunsch oder tippe an, was du gern machst.';
      else if (liste.wuensche.length + liste.hobbys.length > MAX_LISTE) fehler.textContent = 'Die Liste ist zu lang zum Verschicken. Bitte kürze sie etwas, oft liegt es an langen Links.';
      return fehler.textContent ? null : liste;
    },
  };
}

function listenText(liste, mitInhalt) {
  const link = `${basis()}#liste=${Logik.listePacken(liste)}`;
  if (!mitInhalt) return `Wunschliste von ${liste.name}: ${link}`;
  return [`Wunschliste von ${liste.name}`, liste.wuensche, liste.hobbys && `Macht gern: ${liste.hobbys}`, `Hier antippen: ${link}`].filter(Boolean).join('\n\n');
}

// Für alle, die mitmachen: eigene Wunschliste schreiben und verschicken.
// Mit los: nach der Auslosung, dann soll sie an alle gehen.
function seiteWunschliste(los) {
  let gemerkt = null;
  try { gemerkt = JSON.parse(localStorage.getItem(MEINE_LISTE)); } catch { /* dann eben leer */ }
  if (los && gemerkt && gemerkt.name !== los.von) gemerkt = null;
  const name = el('input', { type: 'text', autocomplete: 'given-name', maxLength: 40, value: los ? los.von : (gemerkt?.name || '') });
  const felder = wunschFelder(gemerkt || {});

  function fertigeListe() {
    const n = name.value.trim().replace(/\s+/g, ' ');
    const inhalt = felder.lesen();
    if (inhalt && !n) felder.fehler.textContent = 'Bitte trag oben deinen Namen ein.';
    if (!inhalt || !n) return null;
    const liste = { name: n, ...inhalt };
    try { localStorage.setItem(MEINE_LISTE, JSON.stringify(liste)); } catch { /* nicht schlimm */ }
    return liste;
  }
  const senden = (adresse, mitInhalt) => (e) => {
    const liste = fertigeListe();
    if (!liste) { e.preventDefault(); return; }
    e.currentTarget.href = adresse(listenText(liste, mitInhalt));
  };

  zeige(
    el('h1', {}, 'Meine Wunschliste'),
    los ? null : el('label', {}, 'Mein Name', name),
    ...felder.teile,
    el('p', {}, los
      ? 'Schick sie an alle, am besten in eure gemeinsame Gruppe. So sieht sie auch die Person, die dich beschenkt.'
      : 'Schick sie an die Person, die dich eingeladen hat.'),
    el('a', { className: 'knopf haupt gross', href: '#', target: '_blank', rel: 'noopener', onclick: senden(whatsapp, true) }, 'Mit WhatsApp schicken'),
    el('a', { className: 'knopf', href: '#', onclick: senden(sms, false) }, 'Per SMS schicken'),
    andereApp(() => { const liste = fertigeListe(); return liste && listenText(liste, true); }),
    los ? knopf('Zurück', () => seiteLosZu(los), 'schlicht') : null,
  );
}

// Für die Organisation: Liste für jemanden eintragen, zum Beispiel am Telefon
function seiteWunschEintragen(name) {
  const felder = wunschFelder(runde.wuensche[name]);
  zeige(
    el('h1', {}, `Wunschliste von ${name}`),
    ...felder.teile,
    knopf('Speichern', () => {
      const liste = felder.lesen();
      if (!liste) return;
      runde.wuensche[name] = liste;
      sichern();
      seiteNamen();
    }, 'haupt gross'),
    runde.wuensche[name] ? knopf('Wunschliste löschen', () => { delete runde.wuensche[name]; sichern(); seiteNamen(); }) : null,
    knopf('Zurück', seiteNamen, 'schlicht'),
  );
}

// Jemand öffnet den Link zu einer Wunschliste
function seiteListe(liste) {
  const inhalt = el('section', { className: 'liste' }, ...listeZeigen(liste).filter(Boolean));
  const titel = el('h1', {}, `Wunschliste von ${liste.name}`);
  if (!runde.begonnen) return zeige(titel, inhalt);

  if (runde.lose) {
    return zeige(titel, inhalt,
      el('p', {}, 'Es ist schon ausgelost. Damit die richtige Person diese Liste bekommt, ohne dass du etwas verrätst, schick sie an alle.'),
      el('a', { className: 'knopf haupt', href: whatsapp(listenText(liste, true)), target: '_blank', rel: 'noopener' }, 'Mit WhatsApp an alle schicken'),
      andereApp(() => listenText(liste, true)),
      knopf('Zu den Losen', () => gehe('lose')));
  }

  const treffer = runde.namen.find((n) => n.toLowerCase() === liste.name.toLowerCase());
  const wer = el('select', {}, el('option', { value: '' }, `${liste.name} (neu dazunehmen)`), ...runde.namen.map((n) => el('option', { value: n }, n)));
  zeige(titel, inhalt,
    treffer || !runde.namen.length ? null : el('label', {}, 'Wer ist das?', wer),
    knopf('In mein Wichteln übernehmen', () => {
      const name = treffer || wer.value || liste.name;
      if (runde.wuensche[name] && !confirm(`Von ${name} gibt es schon eine Wunschliste. Durch diese ersetzen?`)) return;
      if (!runde.namen.includes(name)) runde.namen.push(name);
      runde.wuensche[name] = { wuensche: liste.wuensche, hobbys: liste.hobbys };
      sichern();
      gehe('namen');
    }, 'haupt gross'),
    knopf('Nicht übernehmen', () => gehe('namen'), 'schlicht'));
}

function seiteKaputt() {
  zeige(
    el('h1', {}, 'Dieser Link ist unvollständig'),
    el('p', {}, 'Bitte lass dir den Link noch einmal schicken.'),
  );
}

/* ---------- Welche Seite ist dran? ---------- */

function weiche() {
  const ziel = location.hash.slice(1);
  if (ziel.startsWith('los=')) {
    const los = Logik.losLesen(ziel.slice(4));
    return los ? seiteLosZu(los) : seiteKaputt();
  }
  if (ziel.startsWith('liste=')) {
    const liste = Logik.listeLesen(ziel.slice(6));
    return liste ? seiteListe(liste) : seiteKaputt();
  }
  if (ziel.startsWith('runde=')) return seiteUebernehmen(ziel.slice(6));
  if (ziel === 'uebergeben') return seiteUebergeben();
  if (ziel === 'wunschliste') return seiteWunschliste();
  // Nach der Auslosung nicht versehentlich zurück in die Eingabe rutschen
  if (runde.lose && ['namen', 'paare', 'details', 'frueher', 'lose'].includes(ziel)) return seiteLose();
  if (ziel === 'namen') return seiteNamen();
  if (ziel === 'paare' && runde.namen.length >= 3) return seitePaare();
  if (ziel === 'details' && runde.namen.length >= 3) return seiteDetails();
  if (ziel === 'frueher' && runde.namen.length >= 3) return seiteFrueher();
  return seiteStart();
}

// Fehlermeldungen verschwinden, sobald jemand weitermacht
const fehlerWeg = () => app.querySelectorAll('.fehler[role=alert]').forEach((f) => { f.textContent = ''; });
app.addEventListener('input', fehlerWeg);
window.addEventListener('hashchange', weiche);
weiche();
