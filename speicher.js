'use strict';
// Verschlüsselter Online-Speicher (Firestore).
// Jedes Dokument gehört zu einem Geheimnis, das nur im Link steht. Daraus entstehen der
// Dokumentname und der Schlüssel. Google sieht also weder Namen noch Wünsche noch Lose.
const Speicher = (() => {
  class Konflikt extends Error {}

  const zuText = (bytes) => {
    let roh = '';
    for (const b of bytes) roh += String.fromCharCode(b);
    return btoa(roh).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const zuBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));
  const utf8 = (text) => new TextEncoder().encode(text);
  const hash = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text)));

  const geheimnis = () => zuText(crypto.getRandomValues(new Uint8Array(16)));
  const kennung = async (geheim) => zuText(await hash('name:' + geheim)).slice(0, 22);
  const schluessel = async (geheim) => crypto.subtle.importKey('raw', await hash('schluessel:' + geheim), 'AES-GCM', false, ['encrypt', 'decrypt']);

  async function verschluesseln(geheim, wert) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const daten = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(geheim), utf8(JSON.stringify(wert))));
    const alles = new Uint8Array(12 + daten.length);
    alles.set(iv);
    alles.set(daten, 12);
    return zuText(alles);
  }
  async function entschluesseln(geheim, text) {
    const b = zuBytes(text);
    const daten = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await schluessel(geheim), b.slice(12));
    return JSON.parse(new TextDecoder().decode(daten));
  }

  const wurzel = () => `projects/${KONFIG.projekt}/databases/(default)/documents`;
  async function anfrage(befehl, inhalt) {
    const antwort = await fetch(`${KONFIG.adresse}/v1/${wurzel()}:${befehl}`, {
      method: 'POST',
      body: JSON.stringify(inhalt),
      keepalive: befehl === 'commit' && JSON.stringify(inhalt).length < 60000, // überlebt den Wechsel zu WhatsApp
    });
    const json = await antwort.json();
    if (antwort.ok) return json;
    const status = json.error?.status;
    if (['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED', 'NOT_FOUND'].includes(status)) throw new Konflikt(status);
    throw new Error(status || 'HTTP ' + antwort.status);
  }

  // Liest mehrere Dokumente auf einmal. Ergebnis je Geheimnis: { wert, stand } oder null.
  async function lesen(...geheimnisse) {
    if (!geheimnisse.length) return [];
    const namen = await Promise.all(geheimnisse.map(async (g) => `${wurzel()}/w/${await kennung(g)}`));
    const antwort = await anfrage('batchGet', { documents: namen });
    const gefunden = new Map(antwort.filter((a) => a.found).map((a) => [a.found.name, a.found]));
    return Promise.all(namen.map(async (n, i) => {
      const d = gefunden.get(n);
      return d ? { wert: await entschluesseln(geheimnisse[i], d.fields.d.stringValue), stand: d.updateTime } : null;
    }));
  }

  // Schreibt alles oder nichts. aufgaben: { geheim, wert (null = löschen), stand }
  // stand: Zeitstempel vom Lesen, null = darf noch nicht existieren, undefined = egal.
  async function schreiben(aufgaben) {
    const writes = await Promise.all(aufgaben.map(async ({ geheim, wert, stand }) => {
      const name = `${wurzel()}/w/${await kennung(geheim)}`;
      const w = wert === null ? { delete: name }
        : { update: { name, fields: { d: { stringValue: await verschluesseln(geheim, wert) } } } };
      if (stand !== undefined) w.currentDocument = stand === null ? { exists: false } : { updateTime: stand };
      return w;
    }));
    const antwort = await anfrage('commit', { writes });
    return antwort.writeResults.map((r) => r.updateTime);
  }

  return { geheimnis, lesen, schreiben, Konflikt };
})();
