'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../calc.js');
const S = { klima: 140000, wienPass: 46100, vcPrice: 7600, vcDiscount: 50, start: '2027-01-01' };
const out = (date, cents = 4000, vc = true) => ({ date, kind: 'out', cents, vc });
const wien = (date) => ({ date, kind: 'wien', cents: 310 });
const total = (list, id) => list.find((v) => v.id === id).total;

test('Eurobeträge lesen', () => {
  assert.equal(C.parseEuro('38,50'), 3850);
  assert.equal(C.parseEuro('3.1 €'), 310);
  assert.equal(C.parseEuro('19,99'), 1999);
  for (const bad of ['', 'abc', '-5', '1,234', '1e3']) assert.equal(C.parseEuro(bad), null);
});
test('Laufzeit inkl. Schaltjahr', () => {
  assert.equal(C.periodEnd('2027-01-01'), '2027-12-31');
  assert.equal(C.periodEnd('2026-12-23'), '2027-12-22');
  assert.equal(C.analyse([], { ...S, start: '2027-06-01' }, '2027-06-01').total, 366);
  assert.equal(C.isDate('2027-02-30'), false);
});
test('Varianten und Hochrechnung', () => {
  // 73 von 365 Tagen, Faktor 5
  const trips = [out('2027-01-01'), out('2027-02-01'), out('2027-03-14', 1000, false), wien('2027-01-05'), wien('2027-01-06')];
  const a = C.analyse(trips, S, '2027-03-14');
  assert.equal(a.elapsed, 73);
  assert.equal(total(a.nowVariants, 'wien'), 46100 + 9000);
  assert.equal(total(a.yearVariants, 'klima'), 140000);
  assert.equal(total(a.yearVariants, 'wien'), 46100 + 45000);
  assert.equal(total(a.yearVariants, 'wienvc'), 46100 + 7600 + 25000);
  assert.equal(total(a.yearVariants, 'single'), 45000 + 3100);
  assert.equal(total(a.yearVariants, 'singlevc'), 7600 + 25000 + 3100);
});
test('Fahrten außerhalb der Laufzeit zählen nicht, nach Ablauf keine Hochrechnung', () => {
  const trips = [out('2026-12-31'), out('2027-05-01'), out('2028-01-01')];
  const a = C.analyse(trips, S, '2028-02-01');
  assert.equal(a.counted, 1); assert.equal(a.ignored, 2);
  assert.equal(a.year.out, 4000);
  const before = C.analyse(trips, S, '2026-12-31');
  assert.equal(before.elapsed, 0); assert.equal(before.year.out, 0);
});
test('Ohne Gültigkeitsbeginn zählt ab der ersten Fahrt', () => {
  assert.equal(C.analyse([out('2027-02-01')], { ...S, start: null }, '2027-02-10').elapsed, 10);
});
test('Planung und Gewinnschwelle', () => {
  const p = C.plan([{ ...out(), perMonth: 4 }, { ...wien(), perMonth: 40 }, { kind: 'out', cents: null, perMonth: 9 }], S);
  assert.equal(total(p.yearVariants, 'wien'), 46100 + 48 * 4000);
  assert.equal(total(p.yearVariants, 'single'), 48 * 4000 + 480 * 310);
  const b = C.breakEven(out(), S);
  // 939 € Differenz / 40 € = 23,475 -> 24; (939-76) / 20 = 43,15 -> 44
  assert.deepEqual(b, { full: 24, card: 44 });
});
test('Rangliste sortiert nach Kosten und lässt die Eingabe unverändert', () => {
  const list = C.variants({ out: 200000, outVc: 100000, wien: 12000 }, S);
  assert.deepEqual(C.rank(list).map((v) => v.id), ['singlevc', 'klima', 'wienvc', 'single', 'wien']);
  assert.equal(list[0].id, 'klima');
});
