const test = require('node:test');
const assert = require('node:assert');
const { auslosen, losPacken, losLesen } = require('../logik.js');

function pruefe(namen, paare, los) {
  assert.deepStrictEqual([...los.keys()].sort(), [...namen].sort());
  assert.deepStrictEqual([...los.values()].sort(), [...namen].sort());
  for (const [von, an] of los) {
    assert.notStrictEqual(von, an);
    for (const [a, b] of paare) {
      assert.ok(!(von === a && an === b) && !(von === b && an === a));
    }
  }
}

test('jeder schenkt und bekommt genau einmal, nie an sich selbst', () => {
  const namen = ['Oma', 'Opa', 'Anna', 'Ben', 'Jörg'];
  for (let i = 0; i < 300; i++) pruefe(namen, [], auslosen(namen, []));
});

test('Paare ziehen sich nicht', () => {
  const namen = ['Oma', 'Opa', 'Anna', 'Ben'];
  const paare = [['Oma', 'Opa'], ['Anna', 'Ben']];
  for (let i = 0; i < 300; i++) pruefe(namen, paare, auslosen(namen, paare));
});

test('alle gültigen Verteilungen kommen etwa gleich oft vor', () => {
  const zahl = {};
  for (let i = 0; i < 9000; i++) {
    const k = [...auslosen(['a', 'b', 'c', 'd'], []).values()].join('');
    zahl[k] = (zahl[k] || 0) + 1;
  }
  assert.strictEqual(Object.keys(zahl).length, 9);
  for (const z of Object.values(zahl)) assert.ok(z > 800 && z < 1200, String(z));
});

test('unlösbar ergibt null', () => {
  assert.strictEqual(auslosen(['a', 'b', 'c'], [['a', 'b']]), null);
});

test('findet auch sehr seltene Lösungen', () => {
  // Nur der Ring 0-1-2-...-13-0 bleibt erlaubt.
  const namen = Array.from({ length: 14 }, (_, i) => 'p' + i);
  const paare = [];
  for (let i = 0; i < 14; i++) for (let j = i + 2; j < 14; j++) {
    if (!(i === 0 && j === 13)) paare.push([namen[i], namen[j]]);
  }
  pruefe(namen, paare, auslosen(namen, paare));
});

test('Los übersteht den Weg durch den Link, auch mit Umlauten und Emojis', () => {
  const los = { von: 'Jörg 🎅', an: 'Zoë & "Käthe"', datum: '2027-12-24', betrag: '20 €' };
  const text = losPacken(los);
  assert.match(text, /^[\w-]+$/);
  assert.deepStrictEqual(losLesen(text), los);
});

test('kaputte Links ergeben null', () => {
  for (const t of ['', '%%%', 'abc', losPacken({ von: 'A', an: 'B' }).slice(0, -3)]) {
    assert.strictEqual(losLesen(t), null);
  }
});
