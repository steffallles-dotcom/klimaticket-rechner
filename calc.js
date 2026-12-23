'use strict';
// Reine Rechenlogik ohne DOM. Alle Beträge in Cent, alle Daten als "JJJJ-MM-TT".
(function (root) {
  const DAY = 86400000;
  const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);

  function isDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) && toISO(toUTC(s)) === s;
  }

  // Letzter Gültigkeitstag eines Jahrestickets, z. B. 2027-01-01 -> 2027-12-31
  function periodEnd(start) {
    const [y, m, d] = start.split('-').map(Number);
    return toISO(Date.UTC(y + 1, m - 1, d) - DAY);
  }

  // "38,50" oder "38.50" -> 3850; ungültig -> null
  function parseEuro(text) {
    const s = String(text).replace(/[€\s]/g, '').replace(',', '.');
    if (!/^\d{1,5}(\.\d{1,2})?$/.test(s)) return null;
    return Math.round(parseFloat(s) * 100);
  }

  const withCard = (item, discount) => item.vc ? Math.round(item.cents * (100 - discount) / 100) : item.cents;

  // Kosten der fünf Varianten aus Ticketsummen
  function variants(sum, s) {
    const list = [
      { id: 'klima', name: 'Klimaticket Ö', fixed: s.klima, tickets: 0 },
      { id: 'wien', name: 'Wien-Ticket + Einzeltickets', fixed: s.wienPass, tickets: sum.out },
      { id: 'wienvc', name: 'Wien-Ticket + Vorteilscard', fixed: s.wienPass + s.vcPrice, tickets: sum.outVc },
      { id: 'single', name: 'Nur Einzeltickets', fixed: 0, tickets: sum.out + sum.wien },
      { id: 'singlevc', name: 'Einzeltickets + Vorteilscard', fixed: s.vcPrice, tickets: sum.outVc + sum.wien },
    ];
    list.forEach((v) => { v.total = v.fixed + v.tickets; });
    return list;
  }

  function sumTrips(trips, s) {
    const sum = { out: 0, outVc: 0, wien: 0, nOut: 0, nWien: 0 };
    for (const t of trips) {
      if (t.kind === 'wien') { sum.wien += t.cents; sum.nWien++; }
      else { sum.out += t.cents; sum.outVc += withCard(t, s.vcDiscount); sum.nOut++; }
    }
    return sum;
  }

  const scale = (sum, f) => {
    const r = {};
    for (const k in sum) r[k] = Math.round(sum[k] * f);
    return r;
  };

  // Hochrechnung: Summe im Gültigkeitszeitraum bis heute, linear auf die ganze Laufzeit
  function analyse(trips, s, today) {
    const first = trips.reduce((m, t) => (!m || t.date < m ? t.date : m), null);
    const start = s.start || (first && first < today ? first : today);
    const end = periodEnd(start);
    const total = daysBetween(start, end) + 1;
    const elapsed = Math.max(0, Math.min(total, daysBetween(start, today) + 1));
    const last = today < end ? today : end;
    const counted = trips.filter((t) => t.date >= start && t.date <= last);
    const now = sumTrips(counted, s);
    const year = scale(now, elapsed ? total / elapsed : 0);
    return { start, end, total, elapsed, counted: counted.length, ignored: trips.length - counted.length,
      now, year, nowVariants: variants(now, s), yearVariants: variants(year, s) };
  }

  // Planung: Fahrten pro Monat je Verbindung, mal 12
  function plan(routes, s) {
    const trips = { out: 0, outVc: 0, wien: 0, nOut: 0, nWien: 0 };
    for (const r of routes) {
      const n = (r.perMonth || 0) * 12;
      if (!n || r.cents == null) continue;
      const one = sumTrips([r], s);
      for (const k in trips) trips[k] += one[k] * n;
    }
    return { year: trips, yearVariants: variants(trips, s) };
  }

  const rank = (list) => [...list].sort((a, b) => a.total - b.total);
  const cheapest = (list) => rank(list)[0];

  // Ab wie vielen einfachen Fahrten pro Jahr ist das Klimaticket günstiger als Wien-Ticket + Tickets?
  function breakEven(route, s) {
    if (!route || !route.cents) return null;
    const n = (gap, price) => (gap < 0 ? 0 : Math.floor(gap / price) + 1);
    return {
      full: n(s.klima - s.wienPass, route.cents),
      card: n(s.klima - s.wienPass - s.vcPrice, withCard(route, s.vcDiscount)),
    };
  }

  const api = { isDate, periodEnd, parseEuro, withCard, variants, sumTrips, analyse, plan, rank, cheapest, breakEven, daysBetween };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof self !== 'undefined' ? self : this);
