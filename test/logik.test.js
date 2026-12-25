const test = require('node:test');
const assert = require('node:assert');
const { auslosen, linksKuerzen, linkBeschriften, linksFinden } = require('../logik.js');
const ziehen = (...a) => auslosen(...a).lose;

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
  for (let i = 0; i < 300; i++) pruefe(namen, [], ziehen(namen, []));
});

test('Paare ziehen sich nicht', () => {
  const namen = ['Oma', 'Opa', 'Anna', 'Ben'];
  const paare = [['Oma', 'Opa'], ['Anna', 'Ben']];
  for (let i = 0; i < 300; i++) pruefe(namen, paare, ziehen(namen, paare));
});

test('alle gültigen Verteilungen kommen etwa gleich oft vor', () => {
  const zahl = {};
  for (let i = 0; i < 9000; i++) {
    const k = [...ziehen(['a', 'b', 'c', 'd'], []).values()].join('');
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
  pruefe(namen, paare, ziehen(namen, paare));
});

test('frühere Paarungen wiederholen sich nicht', () => {
  const namen = ['Oma', 'Opa', 'Anna', 'Ben', 'Cem'];
  const alt = [['oma', 'Anna'], ['Opa', 'Ben'], ['Anna', 'Cem'], ['Weg', 'Oma']];
  for (let i = 0; i < 300; i++) {
    const { lose, beachtet } = auslosen(namen, [['Oma', 'Opa']], [alt]);
    pruefe(namen, [['Oma', 'Opa']], lose);
    assert.strictEqual(beachtet, 1);
    assert.ok(lose.get('Oma') !== 'Anna' && lose.get('Opa') !== 'Ben' && lose.get('Anna') !== 'Cem');
  }
});

test('geht es nicht auf, fällt die älteste Runde zuerst weg', () => {
  const links = [['a', 'b'], ['b', 'c'], ['c', 'a']];
  const rechts = [['a', 'c'], ['c', 'b'], ['b', 'a']];
  const { lose, beachtet } = auslosen(['a', 'b', 'c'], [], [links, rechts]);
  assert.strictEqual(beachtet, 1);
  assert.strictEqual(lose.get('a'), 'c');
});

test('Links werden erkannt und Amazon-Links gekürzt', () => {
  assert.strictEqual(
    linksKuerzen('Das: https://www.amazon.de/Tolles-Buch/dp/3423282738/ref=sr_1_1?keywords=x&qid=1 bitte'),
    'Das: https://www.amazon.de/Tolles-Buch/dp/3423282738 bitte');
  assert.deepStrictEqual(linksFinden('Buch (www.a.de/x). Tee'), [
    { text: 'Buch (' }, { text: 'www.a.de/x', link: 'https://www.a.de/x' }, { text: '). Tee' }]);
  assert.deepStrictEqual(linksFinden('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }]);
});

test('Werbeanhängsel verschwinden, alles andere bleibt', () => {
  assert.strictEqual(linksKuerzen('https://a.de/x?id=5&utm_source=n&utm_medium=m&farbe=rot'), 'https://a.de/x?id=5&farbe=rot');
  assert.strictEqual(linksKuerzen('https://a.de/x?gclid=abc'), 'https://a.de/x');
  assert.strictEqual(linksKuerzen('https://a.de/x?a=1&fbclid=z#oben'), 'https://a.de/x?a=1#oben');
  assert.strictEqual(linksKuerzen('https://a.de/x?a=1'), 'https://a.de/x?a=1');
});

test('Links bekommen eine lesbare Beschriftung', () => {
  assert.deepStrictEqual(linkBeschriften('https://www.amazon.de/K%C3%BCchen-Waage-digital/dp/B0ABCDEFGH'), { name: 'Küchen Waage digital', shop: 'amazon.de' });
  assert.deepStrictEqual(linkBeschriften('https://amzn.eu/d/abc123'), { name: null, shop: 'amzn.eu' });
  assert.deepStrictEqual(linkBeschriften('https://%%'), { name: null, shop: 'https://%%' });
});
