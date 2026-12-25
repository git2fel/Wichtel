'use strict';

const HOBBYS = ['Lesen', 'Kochen', 'Backen', 'Garten', 'Musik', 'Basteln', 'Handarbeit', 'Wandern', 'Sport', 'Reisen', 'Spiele', 'Tiere'];
const MAX_LISTE = 5000;
const MAX_FOTOS = 3;
const MAX_FOTO_ZEICHEN = 148000; // passt verschlüsselt unter die Grenze in firestore.rules
const app = document.getElementById('app');

class Hinweis extends Error {} // Text, den die Person lesen soll

/* ---------- Bausteine ---------- */

// Baut ein Element. Texte landen immer als Text, nie als HTML.
function el(tag, werte = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(werte)) {
    if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kinder.flat().filter((k) => k));
  return e;
}
const h1 = (text) => el('h1', {}, text);
const p = (text, className = '') => el('p', { className }, text);

const fehlerText = (e) => {
  if (e instanceof Hinweis) return e.message;
  console.error(e);
  return 'Das hat nicht geklappt. Bitte prüfe deine Internetverbindung und versuche es noch einmal.';
};
function meldeFehler(text) {
  const feld = app.querySelector('.fehler');
  if (!feld) { if (text) alert(text); return; }
  feld.textContent = text;
  if (text) feld.scrollIntoView({ block: 'nearest' });
}
const fehlerfeld = () => el('p', { className: 'fehler', role: 'alert' });

// Führt etwas aus, sperrt solange den Knopf und zeigt Fehler verständlich an.
async function tun(k, aktion) {
  if (k?.disabled) return;
  meldeFehler('');
  if (k) k.disabled = true;
  try { await aktion(); } catch (e) { meldeFehler(fehlerText(e)); } finally { if (k) k.disabled = false; }
}
function knopf(text, aktion, className = '') {
  const k = el('button', { type: 'button', className, onclick: () => tun(k, aktion) }, text);
  return k;
}
const verweis = (text, ziel, className = '') => el('a', { className: 'knopf ' + className, href: '#' + ziel }, text);

const datumText = (iso) => {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? '' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const basis = () => location.href.split('#')[0];

// Knöpfe zum Verschicken eines Textes
function schicken(text, danach = () => {}) {
  return [
    el('a', { className: 'knopf haupt', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener', onclick: danach }, 'Mit WhatsApp schicken'),
    // Diese Form verstehen iPhone und Android
    el('a', { className: 'knopf', href: 'sms:?&body=' + encodeURIComponent(text), onclick: danach }, 'Per SMS schicken'),
    knopf('Threema und andere', async () => {
      if (navigator.share) {
        try { await navigator.share({ text }); } catch (e) {
          if (e.name === 'AbortError') return;
          throw new Hinweis('Das hat nicht geklappt. Bitte nimm WhatsApp oder SMS.');
        }
      } else {
        await navigator.clipboard.writeText(text);
        alert('Der Text ist kopiert. Du kannst ihn jetzt in Threema einfügen.');
      }
      danach();
    }),
  ];
}

function personenWahl(personen, text) {
  const s = el('select', {}, el('option', { value: '' }, 'Bitte wählen'), personen.map((x) => el('option', { value: x.id }, x.name)));
  return [s, el('label', {}, text, s)];
}
// true, wenn zwei verschiedene gewählt sind; false, wenn gar nichts gewählt ist
function zweiGewaehlt(a, b) {
  if (!a.value && !b.value) return false;
  if (!a.value || !b.value || a.value === b.value) throw new Hinweis('Bitte zwei verschiedene Personen auswählen.');
  return true;
}

/* ---------- Was dieses Handy sich merkt: nur die eigenen Links ---------- */

const MERKER = 'wichteln-links';
// admin: [{ geheim, gruppe }], ich: [geheim]
function gemerkt() {
  let m = {};
  try { m = JSON.parse(localStorage.getItem(MERKER)) || {}; } catch { /* dann eben leer */ }
  // Früher merkte sich die App nur je einen Link als Text
  const liste = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  return { admin: liste(m.admin).map((a) => (typeof a === 'string' ? { geheim: a } : a)), ich: liste(m.ich) };
}
function merkerSchreiben(m) {
  try { localStorage.setItem(MERKER, JSON.stringify(m)); } catch { /* dann hilft der Link im Chat */ }
}
function merkeAdmin(geheim, gruppe) {
  const m = gemerkt();
  if (m.admin.some((a) => a.geheim === geheim && a.gruppe === gruppe)) return;
  merkerSchreiben({ ...m, admin: [...m.admin.filter((a) => a.geheim !== geheim), { geheim, gruppe }] });
}
function merkeIch(geheim) {
  const m = gemerkt();
  if (!m.ich.includes(geheim)) merkerSchreiben({ ...m, ich: [...m.ich, geheim] });
}
function vergessen(geheimnisse) {
  const m = gemerkt();
  merkerSchreiben({ admin: m.admin.filter((a) => !geheimnisse.includes(a.geheim)), ich: m.ich.filter((g) => !geheimnisse.includes(g)) });
}

/* ---------- Daten ----------
   Admin-Dokument: alles. Daraus abgeleitet:
   - Gruppen-Dokument: Namen, Datum, Betrag (für alle, die mitmachen)
   - je Person ein eigenes Dokument mit ihrem Los (nur mit ihrem persönlichen Link lesbar)
   Wunschlisten schreibt jede Person selbst in ein eigenes Dokument der Gruppe. */

const titelVon = (w) => w.titel || 'Wichteln';
const listeVon = (gruppe, id) => `${gruppe}:${id}`;
// Jede Person hat feste Plätze für Fotos. So lassen sie sich löschen, ohne die Liste zu kennen.
const fotoVon = (gruppe, id, platz) => `${gruppe}:${id}:foto${platz}`;
const allesVon = (gruppe, id) => [listeVon(gruppe, id), ...Array.from({ length: MAX_FOTOS }, (_, i) => fotoVon(gruppe, id, i))];

function ableiten(w) {
  const dokumente = new Map();
  if (!w) return dokumente;
  dokumente.set(w.gruppe, { titel: titelVon(w), personen: w.personen.map(({ id, name }) => ({ id, name })), datum: w.datum, betrag: w.betrag, ausgelost: !!w.lose });
  const lose = new Map(w.lose || []);
  for (const x of w.personen) dokumente.set(x.geheim, { id: x.id, name: x.name, gruppe: w.gruppe, an: lose.get(x.id) || null });
  return dokumente;
}

let admin = null; // { geheim, wert, stand }

async function adminLaden(geheim) {
  const [d] = await Speicher.lesen(geheim);
  admin = d && { geheim, ...d };
  return admin?.wert;
}

// Ändert das Wichteln. Hat jemand anderes gleichzeitig etwas geändert,
// wird der neue Stand geholt und die Änderung darauf noch einmal angewendet.
async function aendern(aenderung) {
  for (let versuch = 0; versuch < 5; versuch++) {
    const { geheim, wert: alt, stand } = admin;
    const neu = structuredClone(alt);
    aenderung(neu);
    const vorher = ableiten(alt);
    const nachher = ableiten(neu);
    const aufgaben = [{ geheim, wert: neu, stand }];
    for (const [g, wert] of nachher) {
      if (JSON.stringify(vorher.get(g)) !== JSON.stringify(wert)) aufgaben.push({ geheim: g, wert });
    }
    for (const [g, wert] of vorher) {
      if (!nachher.has(g)) aufgaben.push(...[g, ...allesVon(alt.gruppe, wert.id)].map((x) => ({ geheim: x, wert: null })));
    }
    try {
      const [neuerStand] = await Speicher.schreiben(aufgaben);
      admin = { geheim, wert: neu, stand: neuerStand };
      return;
    } catch (e) {
      if (!(e instanceof Speicher.Konflikt)) throw e;
      if (!await adminLaden(geheim)) throw new Hinweis('Dieses Wichteln wurde gelöscht.');
    }
  }
  throw new Hinweis('Gerade ändert noch jemand etwas. Bitte versuche es gleich noch einmal.');
}

async function listenLaden(gruppe, personen) {
  const listen = await Speicher.lesen(...personen.map((x) => listeVon(gruppe, x.id)));
  return new Map(personen.map((x, i) => [x.id, listen[i]?.wert || null]));
}

/* ---------- Startseite ---------- */

async function seiteStart() {
  const m = gemerkt();
  const geheimnisse = [...m.admin.map((a) => a.geheim), ...m.ich];
  const gelesen = await Speicher.lesen(...geheimnisse);
  const weg = geheimnisse.filter((_, i) => !gelesen[i]);
  if (weg.length) vergessen(weg); // wurde inzwischen gelöscht

  // Je Wichteln eine Karte, auch wenn jemand Admin ist und selbst mitmacht
  const karten = new Map();
  const karte = (gruppe) => {
    if (!karten.has(gruppe)) karten.set(gruppe, { gruppe, ich: [] });
    return karten.get(gruppe);
  };
  gelesen.forEach((d, i) => {
    if (!d) return;
    const k = karte(d.wert.gruppe);
    if (i < m.admin.length) Object.assign(k, { admin: geheimnisse[i], w: d.wert });
    else k.ich.push({ ...d.wert, geheim: geheimnisse[i] });
  });
  const alle = [...karten.values()];
  const [gruppen, listen] = await Promise.all([
    Speicher.lesen(...alle.map((k) => k.gruppe)),
    Promise.all(alle.map((k) => listenLaden(k.gruppe, k.w ? k.w.personen : k.ich))),
  ]);

  return [
    h1('Wichteln'),
    alle.length ? null : p('Namen eintragen, auslosen, fertig. Jeder bekommt seinen eigenen Link.'),
    alle.length ? el('ul', {}, alle.map((k, i) => {
      const g = gruppen[i]?.wert;
      return g ? el('li', { className: 'person' },
        el('h2', {}, titelVon(g)),
        statusZeilen(k, g, listen[i]).map((t) => p(t)),
        k.admin ? verweis('Verwalten', 'admin=' + k.admin, 'haupt') : null,
        k.ich.map((x) => verweis(
          (x.an ? 'Wunschliste und Los' : 'Wunschliste') + (k.ich.length > 1 ? ` von ${x.name}` : ''),
          'ich=' + x.geheim, k.admin ? '' : 'haupt'))) : null;
    })) : null,
    verweis('Neues Wichteln starten', 'neu', alle.length ? '' : 'haupt gross'),
  ];
}

function statusZeilen({ w, ich }, g, listen) {
  const vorbei = g.ausgelost && g.datum && new Date(g.datum + 'T23:59:59') < new Date();
  const zeilen = [vorbei ? '✓ Ausgelost, die Bescherung ist vorbei' : g.ausgelost ? '✓ Ausgelost' : 'Noch nicht ausgelost'];
  if (g.datum && !vorbei) zeilen.push(`Bescherung: ${datumText(g.datum)}`);
  if (w && w.personen.length < 3) return ['Es fehlen noch Personen'];
  if (w && !vorbei) {
    const anzahl = w.personen.length;
    const eigene = ich.map((x) => x.id);
    const offen = w.personen.filter((x) => !eigene.includes(x.id) && !(w.geschickt[x.id] >= (w.lose ? 2 : 1))).length;
    zeilen.push(`${[...listen.values()].filter(Boolean).length} von ${anzahl} Wunschlisten sind da`);
    if (offen) zeilen.push(w.lose ? `${offen} von ${anzahl} wissen noch nicht Bescheid` : `${offen} von ${anzahl} haben noch keinen Link`);
  } else if (!w) {
    for (const x of ich) if (!listen.get(x.id)) zeilen.push(ich.length > 1 ? `Die Wunschliste von ${x.name} fehlt noch` : 'Deine Wunschliste fehlt noch');
  }
  return zeilen;
}

function titelFormular(ueberschrift, vorher, speichern, zurueck, knopfText = 'Weiter') {
  const titel = el('input', { type: 'text', value: vorher, maxLength: 40, autocomplete: 'off', placeholder: 'zum Beispiel: Weihnachten bei Oma' });
  const weiter = el('button', { type: 'submit', className: 'haupt gross' }, knopfText);
  return [
    h1(ueberschrift),
    el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        tun(weiter, () => {
          const t = titel.value.trim().replace(/\s+/g, ' ');
          if (!t) throw new Hinweis('Bitte gib dem Wichteln einen Namen.');
          return speichern(t);
        });
      },
    }, el('label', {}, 'Name des Wichtelns', titel), fehlerfeld(), weiter),
    verweis('Zurück', zurueck, 'schlicht'),
  ];
}

const seiteNeu = () => titelFormular('Wie soll euer Wichteln heißen?', '', async (titel) => {
  const geheim = Speicher.geheimnis();
  const wert = { titel, gruppe: Speicher.geheimnis(), personen: [], paare: [], frueher: [], datum: '', betrag: '', lose: null, luecken: false, geschickt: {} };
  await Speicher.schreiben([{ geheim, wert, stand: null }, ...[...ableiten(wert)].map(([g, x]) => ({ geheim: g, wert: x }))]);
  merkeAdmin(geheim, wert.gruppe);
  location.hash = `admin=${geheim}/namen`;
}, '');

/* ---------- Seiten für Admins ---------- */

const adminSeiten = {
  async ''(w, hier) {
    if (w.personen.length < 3) return adminSeiten.namen(w, hier);
    const listen = await listenLaden(w.gruppe, w.personen);
    const da = [...listen.values()].filter(Boolean).length;
    const stufe = w.lose ? 2 : 1;
    const eigene = gemerkt().ich;
    return [
      h1(titelVon(w)),
      verweis('Titel ändern', hier + '/titel', 'schlicht klein'),
      p(w.lose ? '✓ Ausgelost' : 'Noch nicht ausgelost', 'status'),
      p(w.lose
        ? 'Sag jetzt allen Bescheid. Jeder sieht sein Los in seinem eigenen Link.'
        : 'Schick jeder Person ihren Link. Dort schreibt sie ihre Wunschliste.'),
      w.lose && w.luecken ? p('Hinweis: Nicht alle früheren Auslosungen konnten beachtet werden. Dafür sind es zu wenige Personen.', 'hinweis') : null,
      p(`${da} von ${w.personen.length} Wunschlisten sind da.`, 'status'),
      el('ul', {}, w.personen.map((x) => {
        if (eigene.includes(x.geheim)) {
          return el('li', { className: 'person fertig' },
            el('h2', {}, `${x.name} (du)`),
            p(listen.get(x.id) ? '✓ Wunschliste da' : 'Noch keine Wunschliste', 'hinweis'),
            verweis(w.lose ? 'Meine Wunschliste und mein Los' : 'Meine Wunschliste', 'ich=' + x.geheim));
        }
        const fertig = w.geschickt[x.id] >= stufe;
        return el('li', { className: 'person' + (fertig ? ' fertig' : '') },
          el('h2', {}, x.name),
          p([fertig ? (w.lose ? '✓ Bescheid gesagt' : '✓ Link geschickt') : '', listen.get(x.id) ? '✓ Wunschliste da' : 'Noch keine Wunschliste'].filter(Boolean).join(' · '), 'hinweis'),
          verweis(fertig ? 'Noch einmal schicken' : (w.lose ? 'Bescheid sagen' : 'Link schicken'), `${hier}/person/${x.id}`, fertig ? '' : 'haupt'));
      })),
      fehlerfeld(),
      w.lose ? null : verweis('Weiter zum Auslosen', hier + '/paare', 'haupt gross'),
      w.lose ? null : verweis('Personen ändern', hier + '/namen'),
      w.lose ? null : verweis('Frühere Auslosungen', hier + '/frueher'),
      verweis('Gemeinsam verwalten', hier + '/teilen'),
      w.lose ? knopf('Nächstes Wichteln vorbereiten', async () => {
        if (!confirm('Die jetzigen Lose werden gemerkt und sind dann nicht mehr sichtbar. Mach das also erst nach der Bescherung. Jetzt weiter?')) return;
        await aendern((n) => {
          if (!n.lose) return;
          const jahr = n.datum.slice(0, 4) || String(new Date().getFullYear());
          n.frueher.unshift({ titel: 'Wichteln ' + jahr, lose: n.lose });
          Object.assign(n, { lose: null, luecken: false, datum: '', geschickt: {} });
        });
        await weiche();
      }) : null,
      w.lose ? knopf('Etwas ändern und neu auslosen', async () => {
        if (!confirm('Die jetzigen Lose gelten dann nicht mehr. Trotzdem ändern?')) return;
        await aendern((n) => {
          n.lose = null;
          for (const id in n.geschickt) n.geschickt[id] = 1;
        });
        location.hash = hier + '/namen';
      }) : null,
      verweis('Alle meine Wichteln', '', 'schlicht'),
      knopf('Wichteln löschen', async () => {
        if (!confirm('Alles wird für alle endgültig gelöscht: Namen, Wunschlisten, Lose und frühere Auslosungen. Wirklich löschen?')) return;
        const { geheim, wert } = admin;
        await Speicher.schreiben([geheim, ...ableiten(wert).keys(), ...wert.personen.flatMap((x) => allesVon(wert.gruppe, x.id))].map((g) => ({ geheim: g, wert: null })));
        vergessen([geheim, ...wert.personen.map((x) => x.geheim)]);
        location.hash = '';
      }, 'schlicht'),
    ];
  },

  titel: (w, hier) => titelFormular('Titel ändern', titelVon(w), async (titel) => {
    await aendern((n) => { n.titel = titel; });
    location.hash = hier;
  }, hier, 'Speichern'),

  namen(w, hier) {
    if (w.lose) return adminSeiten[''](w, hier);
    const eingabe = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'words', maxLength: 40, enterKeyHint: 'done' });
    const liste = el('ul', { className: 'namen' });
    const auffrischen = () => liste.replaceChildren(...admin.wert.personen.map((x) => el('li', {},
      el('span', {}, x.name),
      el('button', {
        type: 'button', ariaLabel: x.name + ' entfernen',
        onclick: (e) => tun(e.currentTarget, async () => {
          if (admin.wert.geschickt[x.id] && !confirm(`${x.name} mitsamt der Wunschliste entfernen?`)) return;
          await aendern((n) => {
            const ohne = (paare) => paare.filter((q) => !q.includes(x.id));
            n.personen = n.personen.filter((y) => y.id !== x.id);
            n.paare = ohne(n.paare);
            n.frueher = n.frueher.map((f) => (f.selbst ? { ...f, lose: ohne(f.lose) } : f)).filter((f) => f.lose.length);
            delete n.geschickt[x.id];
          });
          auffrischen();
        }),
      }, 'Entfernen'))));
    async function dazu() {
      const name = eingabe.value.trim().replace(/\s+/g, ' ');
      if (!name) return;
      const neu = { id: Speicher.geheimnis().toLowerCase(), name, geheim: Speicher.geheimnis() };
      await aendern((n) => {
        if (n.personen.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
          throw new Hinweis(`„${name}“ steht schon auf der Liste. Nimm zum Beispiel den Nachnamen dazu.`);
        }
        n.personen.push(neu);
      });
      eingabe.value = '';
      auffrischen();
    }
    const plus = el('button', { type: 'submit' }, 'Name hinzufügen');
    auffrischen();
    return [
      h1('Wer macht mit?'),
      p('Denk auch an dich selbst.', 'hinweis'),
      el('form', { onsubmit: (e) => { e.preventDefault(); tun(plus, dazu).then(() => eingabe.focus()); } },
        el('label', {}, 'Name', eingabe), plus),
      liste,
      fehlerfeld(),
      knopf('Fertig', async () => {
        await dazu();
        if (admin.wert.personen.length < 3) throw new Hinweis('Es müssen mindestens 3 Personen mitmachen.');
        location.hash = hier;
      }, 'haupt gross'),
      el('hr'),
      p('Habt ihr früher schon gewichtelt? Dann zieht niemand wieder dieselbe Person.', 'hinweis'),
      knopf('Frühere Auslosungen eintragen', async () => {
        await dazu();
        if (admin.wert.personen.length < 2) throw new Hinweis('Bitte trag zuerst die Namen ein.');
        location.hash = hier + '/frueher/namen';
      }),
    ];
  },

  person(w, hier, id) {
    const x = w.personen.find((y) => y.id === id);
    if (!x) return seiteKaputt();
    const link = `${basis()}#ich=${x.geheim}`;
    const text = w.lose
      ? `Hallo ${x.name}! „${titelVon(w)}“ ist ausgelost. Tippe hier, dann siehst du, wen du beschenkst: ${link}`
      : `Hallo ${x.name}! Wir wichteln: „${titelVon(w)}“. Das ist dein eigener Link. Hier schreibst du deine Wunschliste und siehst später, wen du beschenkst: ${link}`;
    const danach = () => {
      aendern((n) => { n.geschickt[id] = n.lose ? 2 : 1; }).then(() => { location.hash = hier; }, () => {});
    };
    return [
      h1(`Link für ${x.name}`),
      p(`Wähle danach ${x.name} in deinen Kontakten aus.`),
      fehlerfeld(),
      schicken(text, danach),
      el('hr'),
      p('Oder gib der Person kurz dein Handy. Hier trägst du auch Wünsche ein, die dir jemand am Telefon sagt.'),
      verweis('Hier öffnen', 'ich=' + x.geheim),
      el('hr'),
      knopf(`Ich bin selbst ${x.name}`, () => { merkeIch(x.geheim); location.hash = 'ich=' + x.geheim; }),
      verweis('Zurück', hier, 'schlicht'),
    ];
  },

  paare(w, hier) {
    if (w.lose) return adminSeiten[''](w, hier);
    const [a, feldA] = personenWahl(w.personen, 'Diese Person');
    const [b, feldB] = personenWahl(w.personen, 'und diese Person');
    const name = (id) => w.personen.find((x) => x.id === id)?.name;
    const dazu = async () => {
      if (!zweiGewaehlt(a, b)) return false;
      await aendern((n) => {
        if (!n.paare.some((q) => q.includes(a.value) && q.includes(b.value))) n.paare.push([a.value, b.value]);
      });
      return true;
    };
    return [
      p('Schritt 1 von 2', 'schritt'),
      h1('Wer soll sich nicht gegenseitig ziehen?'),
      p('Zum Beispiel Ehepaare. Wenn das egal ist, tippe einfach auf „Weiter“.', 'hinweis'),
      w.paare.length ? el('ul', { className: 'namen' }, w.paare.map(([x, y]) => {
        const text = `${name(x)} und ${name(y)}`;
        return el('li', {}, el('span', {}, text), el('button', {
          type: 'button', ariaLabel: text + ' entfernen',
          onclick: (e) => tun(e.currentTarget, async () => {
            await aendern((n) => { n.paare = n.paare.filter((q) => !(q[0] === x && q[1] === y)); });
            await weiche();
          }),
        }, 'Entfernen'));
      })) : null,
      feldA, feldB,
      knopf('Paar hinzufügen', async () => {
        if (!await dazu()) throw new Hinweis('Bitte zuerst zwei Personen auswählen.');
        await weiche();
      }),
      fehlerfeld(),
      knopf('Weiter', async () => { await dazu(); location.hash = hier + '/auslosen'; }, 'haupt gross'),
      verweis('Zurück', hier, 'schlicht'),
    ];
  },

  auslosen(w, hier) {
    if (w.lose) return adminSeiten[''](w, hier);
    const datum = el('input', { type: 'date', value: w.datum });
    const betrag = el('input', { type: 'text', value: w.betrag, maxLength: 30, placeholder: 'zum Beispiel 20 Euro' });
    const uebernehmen = (n) => { n.datum = datum.value; n.betrag = betrag.value.trim(); };
    return [
      p('Schritt 2 von 2', 'schritt'),
      h1('Wann und wie viel?'),
      p('Beides ist freiwillig.', 'hinweis'),
      el('label', {}, 'Tag der Bescherung', datum),
      el('label', {}, 'Ein Geschenk kostet höchstens', betrag),
      knopf(w.frueher.length ? 'Frühere Auslosungen ansehen' : 'Frühere Auslosungen eintragen', async () => {
        await aendern(uebernehmen);
        location.hash = hier + '/frueher/auslosen';
      }),
      p(w.frueher.length
        ? 'Frühere Auslosungen werden beachtet: Niemand zieht wieder dieselbe Person, solange es aufgeht.'
        : 'Damit niemand wieder dieselbe Person zieht.', 'hinweis'),
      fehlerfeld(),
      knopf('Jetzt auslosen', async () => {
        await aendern((n) => {
          if (n.lose) throw new Hinweis('Es wurde gerade schon von jemand anderem ausgelost.');
          uebernehmen(n);
          const ergebnis = Logik.auslosen(n.personen.map((x) => x.id), n.paare, n.frueher.map((f) => f.lose));
          if (!ergebnis) throw new Hinweis('So geht die Auslosung nicht auf. Geh zurück und entferne ein Paar oder nimm mehr Personen dazu.');
          n.lose = [...ergebnis.lose];
          n.luecken = ergebnis.beachtet < n.frueher.length;
        });
        location.hash = hier;
      }, 'haupt gross'),
      verweis('Zurück', hier + '/paare', 'schlicht'),
    ];
  },

  // zurueck: von welcher Seite man kam
  frueher(w, hier, zurueck) {
    const ziel = ['namen', 'auslosen'].includes(zurueck) ? `${hier}/${zurueck}` : hier;
    const [von, feldVon] = personenWahl(w.personen, 'Diese Person');
    const [an, feldAn] = personenWahl(w.personen, 'hat beschenkt');
    const name = (id) => w.personen.find((x) => x.id === id)?.name;
    const zeile = (text, entfernen) => el('li', {}, el('span', {}, text), el('button', {
      type: 'button', ariaLabel: text + ' entfernen',
      onclick: (e) => tun(e.currentTarget, async () => { await aendern(entfernen); await weiche(); }),
    }, 'Entfernen'));
    const dazu = async () => {
      if (!zweiGewaehlt(von, an)) return false;
      await aendern((n) => {
        let selbst = n.frueher.find((f) => f.selbst);
        if (!selbst) n.frueher.unshift(selbst = { titel: 'Von Hand eingetragen', selbst: true, lose: [] });
        if (!selbst.lose.some(([x, y]) => x === von.value && y === an.value)) selbst.lose.push([von.value, an.value]);
      });
      return true;
    };
    return [
      h1('Frühere Auslosungen'),
      p('Auslosungen aus dieser App werden von selbst gemerkt. Ältere kannst du hier eintragen.', 'hinweis'),
      w.frueher.length ? el('ul', { className: 'namen' }, w.frueher.flatMap((f) => (f.selbst
        ? f.lose.map(([x, y]) => zeile(`${name(x)} beschenkte ${name(y)}`, (n) => {
          const s = n.frueher.find((g) => g.selbst);
          if (s) s.lose = s.lose.filter((l) => !(l[0] === x && l[1] === y));
          n.frueher = n.frueher.filter((g) => g.lose.length);
        }))
        : [zeile(`${f.titel} (${f.lose.length} Personen)`, (n) => {
          const i = n.frueher.findIndex((g) => JSON.stringify(g) === JSON.stringify(f));
          if (i >= 0) n.frueher.splice(i, 1);
        })]))) : null,
      feldVon, feldAn,
      knopf('Eintragen', async () => {
        if (!await dazu()) throw new Hinweis('Bitte zuerst zwei Personen auswählen.');
        await weiche();
      }),
      fehlerfeld(),
      knopf('Fertig', async () => { await dazu(); location.hash = ziel; }, 'haupt gross'),
    ];
  },

  teilen(w, hier) {
    return [
      h1('Gemeinsam verwalten'),
      p('Das ist freiwillig. Wer diesen Link hat, kann alles mitverwalten, genau wie du. Schick ihn auch dir selbst, dann kannst du auf jedem Handy weitermachen.'),
      p('Schick ihn nur an Personen, denen du vertraust. Wer hier Admin ist, kann auch fremde Lose öffnen.'),
      fehlerfeld(),
      schicken(`Hier kannst du „${titelVon(w)}“ mitverwalten. Bitte nicht weiterschicken: ${basis()}#${hier}`),
      verweis('Zurück', hier, 'schlicht'),
    ];
  },
};

/* ---------- Seiten für alle, die mitmachen ---------- */

function linkKnopf(link) {
  const { name, shop } = Logik.linkBeschriften(link);
  return el('a', { className: 'link', href: link, target: '_blank', rel: 'noopener noreferrer' },
    el('strong', {}, name || 'Geschenk ansehen'), el('span', {}, shop));
}

// Text mit Links: Jeder Link wird zu einem Knopf an seiner Stelle.
const freitext = (text) => el('div', { className: 'freitext' }, Logik.linksFinden(text).map((s) => (
  s.link ? linkKnopf(s.link) : s.text.trim() && el('p', {}, s.text.trim()))));

/* Fotos: eigenes Dokument je Foto, geladen erst, wenn es ins Bild kommt.
   Eintrag in der Liste: { platz, version } */
const fotoSpeicher = new Map();
const fotoSchluessel = (gruppe, id, f) => `${fotoVon(gruppe, id, f.platz)}:${f.version}`;
const sichtbar = new IntersectionObserver((eintraege) => {
  for (const e of eintraege) if (e.isIntersecting) { sichtbar.unobserve(e.target); e.target.laden(); }
}, { rootMargin: '300px' });

function fotoZeigen(gruppe, id, f) {
  const rahmen = el('div', { className: 'foto' });
  const zeigen = (daten) => rahmen.replaceChildren(el('img', { src: daten, alt: 'Foto zum Wunsch' }));
  const merk = fotoSchluessel(gruppe, id, f);
  if (fotoSpeicher.has(merk)) { zeigen(fotoSpeicher.get(merk)); return rahmen; }
  rahmen.append(p('Foto wird geladen …', 'hinweis'));
  rahmen.laden = async () => {
    try {
      const [d] = await Speicher.lesen(fotoVon(gruppe, id, f.platz));
      if (!/^data:image\/jpeg;base64,/.test(d?.wert)) throw new Error('Foto fehlt');
      fotoSpeicher.set(merk, d.wert);
      zeigen(d.wert);
    } catch { rahmen.replaceChildren(p('Das Foto konnte nicht geladen werden.', 'hinweis')); }
  };
  sichtbar.observe(rahmen);
  return rahmen;
}

// Verkleinert ein Bild, bis es in den Speicher passt. Ort und andere Zusatzdaten fallen dabei weg.
async function fotoVerkleinern(datei) {
  const adresse = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = adresse;
    try { await bild.decode(); } catch { throw new Hinweis('Dieses Bild lässt sich nicht öffnen. Mach am besten einen Screenshot davon und nimm den.'); }
    for (const seite of [1400, 1100, 850, 650, 450]) {
      const mass = Math.min(1, seite / Math.max(bild.naturalWidth, bild.naturalHeight));
      const flaeche = el('canvas', { width: Math.max(1, Math.round(bild.naturalWidth * mass)), height: Math.max(1, Math.round(bild.naturalHeight * mass)) });
      const stift = flaeche.getContext('2d');
      stift.fillStyle = '#fff';
      stift.fillRect(0, 0, flaeche.width, flaeche.height);
      stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
      for (const guete of [0.82, 0.68, 0.55]) {
        const daten = flaeche.toDataURL('image/jpeg', guete);
        if (daten.length <= MAX_FOTO_ZEICHEN) return daten;
      }
    }
    throw new Hinweis('Dieses Bild ist zu groß. Bitte nimm ein anderes.');
  } finally { URL.revokeObjectURL(adresse); }
}

function listeZeigen(liste, gruppe, id) {
  if (!liste) return [p('Noch keine Wunschliste.', 'hinweis')];
  return [
    liste.wuensche || liste.fotos?.length ? el('h3', {}, 'Wünsche') : null,
    liste.wuensche ? freitext(liste.wuensche) : null,
    ...(liste.fotos || []).map((f) => fotoZeigen(gruppe, id, f)),
    liste.hobbys ? [el('h3', {}, 'Hobbys und Interessen'), freitext(liste.hobbys)] : null,
  ].flat();
}

const ichSeiten = {
  ''({ ich, gruppe, listen }, hier) {
    const liste = listen.get(ich.id);
    const datum = gruppe.datum && datumText(gruppe.datum);
    const verwaltet = gemerkt().admin.find((a) => a.gruppe === ich.gruppe);
    return [
      p(titelVon(gruppe), 'schritt'),
      h1(`Hallo ${ich.name}!`),
      ich.an ? [p('Es ist ausgelost. Pass auf, dass niemand mitschaut.'), verweis('Los öffnen', hier + '/los', 'haupt gross')]
        : p('Es ist noch nicht ausgelost. Schreib schon einmal deine Wunschliste. Später siehst du über denselben Link, wen du beschenkst.'),
      datum ? p(`Bescherung: ${datum}`) : null,
      gruppe.betrag ? p(`Ein Geschenk kostet höchstens: ${gruppe.betrag}`) : null,
      el('section', { className: 'liste' }, el('h2', {}, 'Meine Wunschliste'), listeZeigen(liste, ich.gruppe, ich.id)),
      verweis(liste ? 'Wunschliste ändern' : 'Wunschliste schreiben', hier + '/wunsch', ich.an || liste ? '' : 'haupt gross'),
      verweis('Alle Wunschlisten ansehen', hier + '/alle'),
      verwaltet ? verweis('Zurück zum Verwalten', 'admin=' + verwaltet.geheim, 'schlicht') : null,
      verweis('Startseite und eigenes Wichteln starten', '', 'schlicht'),
    ];
  },

  los({ ich, gruppe, listen }, hier) {
    const an = gruppe.personen.find((x) => x.id === ich.an);
    if (!an) return ichSeiten['']({ ich, gruppe, listen }, hier);
    const liste = listen.get(an.id);
    return [
      h1(`${ich.name}, das ist dein Los`),
      el('p', { className: 'los' }, 'Du beschenkst', el('strong', {}, an.name)),
      el('section', { className: 'liste' }, el('h2', {}, `Wunschliste von ${an.name}`), listeZeigen(liste, ich.gruppe, an.id)),
      p('Bitte nicht weitersagen!'),
      verweis('Los wieder verdecken', hier, 'haupt'),
    ];
  },

  async alle({ ich, gruppe }, hier) {
    const listen = await listenLaden(ich.gruppe, gruppe.personen);
    return [
      h1('Alle Wunschlisten'),
      gruppe.personen.map((x) => el('section', { className: 'liste' }, el('h2', {}, x.name), listeZeigen(listen.get(x.id), ich.gruppe, x.id))),
      verweis('Zurück', hier, 'haupt'),
    ];
  },

  wunsch({ ich, listen }, hier) {
    const vorher = listen.get(ich.id) || { wuensche: '', hobbys: '' };
    const wuensche = el('textarea', { value: vorher.wuensche, placeholder: 'zum Beispiel: Tee, ein Krimi, warme Socken' });
    const vorschau = el('div', { className: 'freitext' });
    const vorschauen = () => vorschau.replaceChildren(...Logik.linksFinden(Logik.linksKuerzen(wuensche.value)).filter((x) => x.link).map((x) => linkKnopf(x.link)));
    wuensche.addEventListener('input', vorschauen);
    // Eingefügte Links gleich kürzen, damit die Liste lesbar bleibt
    wuensche.addEventListener('paste', () => setTimeout(() => {
      const kurz = Logik.linksKuerzen(wuensche.value);
      if (kurz === wuensche.value) return;
      const vomEnde = wuensche.value.length - wuensche.selectionEnd;
      wuensche.value = kurz;
      wuensche.selectionEnd = wuensche.selectionStart = Math.max(0, kurz.length - vomEnde);
      vorschauen();
    }));
    vorschauen();

    // neu: Bilddaten, die noch nicht gespeichert sind
    let fotos = (vorher.fotos || []).map((f) => ({ ...f }));
    const galerie = el('div', { className: 'freitext' });
    const waehler = el('input', {
      type: 'file', accept: 'image/*', multiple: true, className: 'versteckt',
      onchange: () => tun(null, async () => {
        const dateien = [...waehler.files];
        waehler.value = '';
        for (const datei of dateien) {
          const platz = Array.from({ length: MAX_FOTOS }, (_, i) => i).find((i) => !fotos.some((f) => f.platz === i));
          if (platz === undefined) throw new Hinweis(`Es passen höchstens ${MAX_FOTOS} Fotos auf die Liste.`);
          fotos.push({ platz, version: Speicher.geheimnis(), neu: await fotoVerkleinern(datei) });
          galerieZeigen();
        }
      }),
    });
    const fotoKnopf = el('label', { className: 'knopf' }, 'Foto oder Screenshot hinzufügen', waehler);
    function galerieZeigen() {
      galerie.replaceChildren(...fotos.map((f) => {
        if (f.neu) fotoSpeicher.set(fotoSchluessel(ich.gruppe, ich.id, f), f.neu);
        return el('div', {}, fotoZeigen(ich.gruppe, ich.id, f),
          knopf('Foto entfernen', () => { fotos = fotos.filter((x) => x !== f); galerieZeigen(); }, 'schlicht'));
      }));
      fotoKnopf.hidden = fotos.length >= MAX_FOTOS;
    }
    galerieZeigen();

    const alt = vorher.hobbys.split(',').map((h) => h.trim()).filter(Boolean);
    const gewaehlt = new Set(alt.filter((h) => HOBBYS.includes(h)));
    const chips = HOBBYS.map((h) => {
      const c = el('button', {
        type: 'button', className: 'chip', 'aria-pressed': String(gewaehlt.has(h)),
        onclick: () => {
          if (!gewaehlt.delete(h)) gewaehlt.add(h);
          c.setAttribute('aria-pressed', String(gewaehlt.has(h)));
          meldeFehler('');
        },
      }, h);
      return c;
    });
    const sonst = el('input', { type: 'text', value: alt.filter((h) => !HOBBYS.includes(h)).join(', ') });
    return [
      h1('Meine Wunschliste'),
      el('label', {}, 'Das wünsche ich mir', wuensche),
      p('Schreib einfach drauflos. Du kannst auch Links aus dem Internet einfügen.', 'hinweis'),
      vorschau,
      galerie,
      fotoKnopf,
      el('h2', { id: 'hobbys' }, 'Das mache ich gern'),
      el('div', { className: 'chips', role: 'group', 'aria-labelledby': 'hobbys' }, chips),
      el('label', {}, 'Sonst noch etwas?', sonst),
      fehlerfeld(),
      knopf('Speichern', async () => {
        const liste = {
          wuensche: Logik.linksKuerzen(wuensche.value.trim()),
          hobbys: [...HOBBYS.filter((h) => gewaehlt.has(h)), sonst.value.trim()].filter(Boolean).join(', '),
          fotos: fotos.map(({ platz, version }) => ({ platz, version })),
        };
        if (liste.wuensche.length + liste.hobbys.length > MAX_LISTE) throw new Hinweis('Die Liste ist zu lang. Bitte kürze sie etwas.');
        const leer = !liste.wuensche && !liste.hobbys && !fotos.length;
        if (leer && !listen.get(ich.id)) throw new Hinweis('Bitte schreib einen Wunsch oder tippe an, was du gern machst.');
        await Speicher.schreiben([
          { geheim: listeVon(ich.gruppe, ich.id), wert: leer ? null : liste },
          ...fotos.filter((f) => f.neu).map((f) => ({ geheim: fotoVon(ich.gruppe, ich.id, f.platz), wert: f.neu })),
          ...(vorher.fotos || []).filter((f) => !fotos.some((x) => x.platz === f.platz)).map((f) => ({ geheim: fotoVon(ich.gruppe, ich.id, f.platz), wert: null })),
        ]);
        location.hash = hier;
      }, 'haupt gross'),
      p('Alle, die mitwichteln, können deine Liste in der App sehen.', 'hinweis'),
      verweis('Zurück', hier, 'schlicht'),
    ];
  },
};

const seiteKaputt = () => [
  h1('Hier ist nichts zu finden'),
  p('Der Link ist unvollständig, oder dieses Wichteln gibt es nicht mehr. Bitte lass dir den Link noch einmal schicken.'),
  verweis('Zur Startseite', '', 'schlicht'),
];

/* ---------- Welche Seite ist dran? ---------- */

async function seiteFinden() {
  if (location.hash === '#neu') return seiteNeu();
  const [, art, geheim, unterseite = '', id] = location.hash.match(/^#(admin|ich)=([\w-]{22})(?:\/(\w*)(?:\/([\w-]+))?)?$/) || [];
  if (!art) return location.hash.length > 1 ? seiteKaputt() : seiteStart();
  const hier = `${art}=${geheim}`;

  if (art === 'admin') {
    const w = await adminLaden(geheim);
    if (!w) return seiteKaputt();
    merkeAdmin(geheim, w.gruppe);
    return Object.hasOwn(adminSeiten, unterseite) ? adminSeiten[unterseite](w, hier, id) : seiteKaputt();
  }

  const [ich] = await Speicher.lesen(geheim);
  if (!ich) return seiteKaputt();
  // Beides zugleich laden: Gruppe und die Wunschlisten, die auf den eigenen Seiten vorkommen
  const [[gruppe], listen] = await Promise.all([
    Speicher.lesen(ich.wert.gruppe),
    listenLaden(ich.wert.gruppe, [ich.wert.id, ich.wert.an].filter(Boolean).map((id) => ({ id }))),
  ]);
  if (!gruppe) return seiteKaputt();
  // Admins öffnen auch Links anderer. Die merkt sich ihr Handy nur nach „Ich bin selbst …“.
  if (!gemerkt().admin.some((a) => a.gruppe === ich.wert.gruppe)) merkeIch(geheim);
  return Object.hasOwn(ichSeiten, unterseite) ? ichSeiten[unterseite]({ ich: ich.wert, gruppe: gruppe.wert, listen }, hier) : seiteKaputt();
}

let lauf = 0;
async function weiche(still = false) {
  const nummer = ++lauf;
  // Knöpfe der alten Seite dürfen nicht mehr auf das nächste Wichteln wirken
  if (!still) app.inert = true;
  // Erst nach kurzer Wartezeit, damit es bei schneller Verbindung nicht flackert
  const warten = still ? 0 : setTimeout(() => app.replaceChildren(p('Einen Moment …', 'hinweis')), 400);
  let teile;
  try { teile = await seiteFinden(); } catch (e) {
    if (still && nummer === lauf) return;
    teile = [h1('Keine Verbindung'), p(fehlerText(e)), knopf('Noch einmal versuchen', () => weiche(), 'haupt gross')];
  } finally { clearTimeout(warten); }
  if (nummer !== lauf) return; // inzwischen wurde eine andere Seite geöffnet
  app.replaceChildren(...teile.flat().filter(Boolean));
  app.inert = false;
  if (still) return;
  window.scrollTo(0, 0);
  const titel = app.querySelector('h1');
  titel.tabIndex = -1;
  titel.focus({ preventScroll: true }); // Vorleseprogramme lesen so die neue Seite vor
}

app.addEventListener('input', () => meldeFehler(''));
window.addEventListener('hashchange', () => weiche());
// Zurück aus WhatsApp oder nach einer Pause: neue Wunschlisten und Lose zeigen,
// aber nur auf Seiten ohne Eingabefelder.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && /^(#(admin|ich)=.*)?$/.test(location.hash) && !app.querySelector('input, textarea, select')) weiche(true);
});
weiche();
