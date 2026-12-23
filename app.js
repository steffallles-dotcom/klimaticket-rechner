'use strict';
const KEY = 'klimaticket-rechner';
const $ = (id) => document.getElementById(id);
const euro = (c, digits = 2) => (c / 100).toLocaleString('de-AT', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
const round = (c) => euro(c, 0);
const plain = (c) => (c / 100).toFixed(2).replace('.', ',');
const pad = (n) => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const showDate = (iso) => iso.split('-').reverse().map(Number).join('.');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isAmount = (n) => Number.isInteger(n) && n >= 0 && n < 1e8;

const DEFAULTS = () => ({
  version: 1,
  settings: { start: null, klima: 140000, wienPass: 46100, vcPrice: 7600, vcDiscount: 50 },
  routes: [
    { id: 'linz', kind: 'out', name: 'Wien – Linz', cents: 4380, vc: true, perMonth: 0 },
    { id: 'wien', kind: 'wien', name: 'Öffis in Wien', cents: 310, vc: false, perMonth: 0 },
  ],
  trips: [], mode: 'trips', lastBackup: null,
});

// Prüft gespeicherte oder eingelesene Daten Feld für Feld
function clean(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.trips) || !Array.isArray(raw.routes)) return null;
  const d = DEFAULTS();
  const s = raw.settings || {};
  if (Calc.isDate(s.start)) d.settings.start = s.start;
  for (const k of ['klima', 'wienPass', 'vcPrice']) if (isAmount(s[k])) d.settings[k] = s[k];
  if (Number.isInteger(s.vcDiscount) && s.vcDiscount >= 0 && s.vcDiscount <= 100) d.settings.vcDiscount = s.vcDiscount;
  const base = (x) => ({ id: String(x.id || uid()), kind: x.kind === 'wien' ? 'wien' : 'out', name: String(x.name || 'Fahrt').slice(0, 60), vc: !!x.vc });
  d.routes = raw.routes.filter((r) => r && typeof r === 'object').map((r) => ({ ...base(r), cents: isAmount(r.cents) ? r.cents : null,
    perMonth: Number.isInteger(r.perMonth) && r.perMonth >= 0 ? Math.min(r.perMonth, 999) : 0 }));
  d.trips = raw.trips.filter((t) => t && isAmount(t.cents) && Calc.isDate(t.date)).map((t) => ({ ...base(t), cents: t.cents, date: t.date }));
  d.mode = raw.mode === 'plan' ? 'plan' : 'trips';
  if (Calc.isDate(raw.lastBackup)) d.lastBackup = raw.lastBackup;
  return d;
}

let loadProblem = false;
function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return DEFAULTS();
  try { const d = clean(JSON.parse(text)); if (d) return d; } catch { /* unten behandelt */ }
  localStorage.setItem(KEY + '-defekt', text); // unlesbaren Stand nicht überschreiben
  loadProblem = true;
  return DEFAULTS();
}
let db = load();
let tab = 'add';
let editing = false;
let tripDate = todayISO();
let shownDay = tripDate;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { toast('Speichern fehlgeschlagen. Bitte Speicherplatz prüfen.'); }
  render();
}

function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'onclick') n.addEventListener('click', v);
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  n.append(...children);
  return n;
}

let toastTimer;
function toast(text, undo) {
  const t = $('toast');
  t.firstElementChild.textContent = text;
  t.lastElementChild.hidden = !undo;
  t.lastElementChild.onclick = () => { t.hidden = true; undo(); };
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}

/* Fahrten */
function addTrips(route, n) {
  const added = Array.from({ length: n }, () => ({ id: uid(), kind: route.kind, name: route.name, vc: route.vc, cents: route.cents, date: tripDate }));
  const ids = new Set(added.map((t) => t.id));
  db.trips.push(...added);
  save();
  toast(`${route.name}${n > 1 ? ', hin und zurück' : ''} am ${showDate(tripDate)} eingetragen`, () => { db.trips = db.trips.filter((t) => !ids.has(t.id)); save(); });
}
function deleteTrip(trip) {
  db.trips = db.trips.filter((t) => t.id !== trip.id);
  save();
  toast(`${trip.name} gelöscht`, () => { db.trips.push(trip); save(); });
}

/* Dialog für Verbindungen */
function openRoute(route) {
  const isNew = !route;
  $('dlgtitle').textContent = isNew ? 'Eigene Verbindung' : 'Verbindung bearbeiten';
  $('r-name').value = isNew ? '' : route.name;
  $('r-price').value = route && route.cents != null ? plain(route.cents) : '';
  $('r-vc').checked = isNew || route.vc;
  $('r-vcrow').hidden = !isNew && route.kind === 'wien';
  $('r-keeprow').hidden = !isNew;
  $('r-keep').checked = true;
  $('r-error').textContent = '';
  const read = () => {
    const name = $('r-name').value.trim();
    const cents = Calc.parseEuro($('r-price').value);
    if (!name) { $('r-error').textContent = 'Bitte die Verbindung eintragen.'; return null; }
    if (cents == null) { $('r-error').textContent = 'Bitte einen Preis eintragen, z. B. 24,90.'; return null; }
    return { name, cents, vc: $('r-vc').checked };
  };
  const create = (n) => {
    const v = read();
    if (!v) return;
    const r = { id: uid(), kind: 'out', perMonth: 0, ...v };
    if ($('r-keep').checked) db.routes.push(r);
    $('routedlg').close();
    if (n) addTrips(r, n); else save();
  };
  const actions = $('r-actions');
  actions.replaceChildren();
  if (isNew) {
    actions.append(
      el('button', { class: 'primary', onclick: () => create(1) }, 'Einfache Fahrt eintragen'),
      el('button', { class: 'primary', onclick: () => create(2) }, 'Hin und zurück eintragen'));
  } else {
    actions.append(el('button', { class: 'primary', onclick: () => {
      const v = read();
      if (!v) return;
      Object.assign(route, v, { vc: route.kind === 'out' && v.vc });
      $('routedlg').close(); save();
      toast('Gespeichert. Der Preis gilt für neue Fahrten.');
    } }, 'Speichern'),
    el('button', { class: 'danger', onclick: () => {
      const at = db.routes.indexOf(route);
      db.routes.splice(at, 1);
      $('routedlg').close(); save();
      toast(`Button „${route.name}“ entfernt`, () => { db.routes.splice(at, 0, route); save(); });
    } }, 'Button entfernen'));
  }
  actions.append(el('button', { onclick: () => $('routedlg').close() }, 'Abbrechen'));
  $('routedlg').showModal();
}

/* Darstellung */
function renderAdd() {
  $('tripdate').value = tripDate;
  $('tripdate').max = todayISO();
  $('startcard').hidden = !!db.settings.start;
  $('editroutes').textContent = editing ? 'Fertig' : 'Buttons und Preise bearbeiten';
  $('routes').replaceChildren(...db.routes.map((r) => {
    const btns = el('div', { class: 'btns' });
    if (editing || r.cents == null) btns.append(el('button', { onclick: () => openRoute(r) }, editing ? 'Bearbeiten' : 'Preis eintragen'));
    else {
      btns.append(el('button', { onclick: () => addTrips(r, 1) }, r.kind === 'wien' ? '1 Fahrt' : 'Einfach'));
      btns.append(el('button', { onclick: () => addTrips(r, 2) }, r.kind === 'wien' ? '2 Fahrten' : 'Hin und zurück'));
    }
    return el('div', { class: 'route', 'data-route': r.id },
      el('div', { class: 'row' }, el('strong', {}, r.name), el('span', { class: 'muted' }, r.cents == null ? 'Preis fehlt' : euro(r.cents))), btns);
  }));
  const a = Calc.analyse(db.trips, db.settings, todayISO());
  $('summary').textContent = db.trips.length
    ? `Im laufenden Ticketjahr: ${a.now.nOut}-mal außerhalb von Wien, ${a.now.nWien}-mal in Wien.`
      + (a.counted ? ` Derzeit zahlt sich am meisten aus: ${Calc.cheapest(a.yearVariants).name}.` : '') : '';
}

// Rangliste, günstigste Variante zuerst
function ranking(list) {
  const sorted = Calc.rank(list);
  const best = sorted[0];
  const max = Math.max(sorted[sorted.length - 1].total, 1);
  return sorted.map((v, i) => {
    const fill = el('div', { class: 'fill' });
    fill.style.width = `${v.total / max * 100}%`;
    const more = v.total - best.total;
    const parts = v.fixed && v.tickets ? `${round(v.fixed)} fix + ${round(v.tickets)} Tickets` : v.fixed ? 'Fixpreis, keine weiteren Tickets' : 'nur Tickets';
    return el('div', { class: 'bar' + (i ? '' : ' best'), 'data-variant': v.id },
      el('div', { class: 'row' }, el('span', { class: 'name' }, `${i + 1}. ${v.name}`), el('span', { class: 'amount' }, round(v.total))),
      el('div', { class: 'track', 'aria-hidden': 'true' }, fill),
      el('div', { class: 'row muted' }, el('span', {}, parts), el('span', { class: 'amount' }, i ? (more ? `${round(more)} teurer` : 'gleich teuer') : 'am günstigsten')));
  });
}

// Ergebnis auf einen Blick: Sieger, Kosten, Ersparnis, Einordnung des Klimatickets
function verdict(list, note) {
  const [best, second] = Calc.rank(list);
  const klima = list.find((v) => v.id === 'klima');
  const saved = second.total - best.total;
  const out = [
    el('p', { class: 'eyebrow' }, 'Das zahlt sich am meisten aus'),
    el('p', { class: 'big' }, best.name),
    el('p', { class: 'cost' }, `${round(best.total)} im Jahr`),
    el('p', {}, saved ? `Du sparst ${round(saved)} gegenüber der zweitbesten Variante „${second.name}“.` : `Gleich teuer wie „${second.name}“.`),
  ];
  if (second !== klima && klima.total > best.total) out.push(el('p', {}, `Das Klimaticket wäre ${round(klima.total - best.total)} teurer.`));
  if (note) out.push(el('p', { class: 'muted' }, note));
  return out;
}

function renderCalc() {
  const s = db.settings;
  const planning = db.mode === 'plan';
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === db.mode));
  $('planbox').hidden = !planning;
  $('nowbox').hidden = planning;
  const a = Calc.analyse(db.trips, s, todayISO());
  let result = a, message = '', extra = '';
  if (planning) {
    $('planlist').replaceChildren(...db.routes.map((r) => {
      const step = (d) => () => { r.perMonth = Math.min(999, Math.max(0, r.perMonth + d)); save(); };
      return el('div', { class: 'item' }, el('div', {}, r.name, el('div', { class: 'muted' }, r.cents == null ? 'Preis fehlt, zählt nicht mit' : `${euro(r.cents)} pro Fahrt`)),
        el('span', { class: 'stepper' }, el('button', { 'aria-label': `${r.name} weniger`, onclick: step(-1) }, '−'),
          el('output', {}, String(r.perMonth)), el('button', { 'aria-label': `${r.name} mehr`, onclick: step(1) }, '+')));
    }));
    result = Calc.plan(db.routes, s);
    if (!result.year.nOut && !result.year.nWien) message = 'Stelle ein, wie oft du pro Monat fährst.';
  } else if (!a.elapsed) message = `Gerechnet wird ab ${showDate(a.start)}. Bis dahin kannst du unter „Planung“ rechnen.`;
  else if (!a.counted) message = 'Trage deine erste Fahrt ein, dann erscheint hier die Prognose. Unter „Planung“ kannst du schon jetzt rechnen.';
  else {
    extra = `Tag ${a.elapsed} von ${a.total}, Laufzeit bis ${showDate(a.end)}.`;
    if (!s.start) extra += ' Ohne Gültigkeitsbeginn wird ab deiner ersten Fahrt gerechnet.';
    if (a.elapsed < 30) extra += ' Die Prognose ist in den ersten 30 Tagen noch ungenau.';
  }
  $('verdict').replaceChildren(...(message ? [el('p', {}, message)] : verdict(result.yearVariants, extra)));
  $('charttitle').hidden = $('chart').hidden = !!message;
  $('charttitle').textContent = 'Alle Varianten pro Jahr';
  $('chart').replaceChildren(...(message ? [] : ranking(result.yearVariants)));

  if (!planning) {
    const klima = s.klima;
    const n = a.now;
    const value = n.out + n.wien;
    $('now').replaceChildren(el('p', {}, `${n.nOut} Fahrten außerhalb von Wien (${euro(n.out)}) und ${n.nWien} Fahrten in Wien (${euro(n.wien)}).`),
      el('p', {}, value >= klima ? `Als Einzeltickets hättest du ${euro(value)} bezahlt, der Preis des Klimatickets ist damit eingefahren.`
        : `Als Einzeltickets wären das ${euro(value)}. Bis zum Preis des Klimatickets fehlen ${euro(klima - value)}.`));
    if (a.ignored) $('now').append(el('p', { class: 'muted' }, `${a.ignored} Fahrten liegen außerhalb der Laufzeit und zählen nicht mit.`));
  }

  const ref = db.routes.find((r) => r.kind === 'out' && r.cents);
  const b = Calc.breakEven(ref, s);
  $('breakeven').replaceChildren(b
    ? el('p', {}, `Gegenüber dem Wien-Ticket ab ${b.full} einfachen Fahrten „${ref.name}“ pro Jahr zum Vollpreis, mit Vorteilscard ab ${b.card}.`)
    : el('p', {}, 'Trage zuerst den Preis einer Verbindung außerhalb von Wien ein.'));
}

function renderList() {
  const trips = db.trips.map((t, i) => [t, i]).sort((x, y) => y[0].date.localeCompare(x[0].date) || y[1] - x[1]).map((x) => x[0]);
  if (!trips.length) { $('trips').replaceChildren(el('p', {}, 'Noch keine Fahrten eingetragen.')); return; }
  const nodes = [];
  let month = '';
  for (const t of trips) {
    const m = t.date.slice(0, 7);
    if (m !== month) {
      month = m;
      nodes.push(el('h2', {}, new Date(`${m}-15T12:00`).toLocaleDateString('de-AT', { month: 'long', year: 'numeric' })));
    }
    nodes.push(el('div', { class: 'item' }, el('div', {}, t.name, el('div', { class: 'muted' }, `${showDate(t.date)}, ${euro(t.cents)}`)),
      el('button', { class: 'del', 'aria-label': `${t.name} am ${showDate(t.date)} löschen`, onclick: () => deleteTrip(t) }, 'Löschen')));
  }
  $('trips').replaceChildren(...nodes);
}

function renderSettings() {
  const s = db.settings;
  $('s-start').value = s.start || '';
  for (const k of ['klima', 'wienPass', 'vcPrice']) $('s-' + k).value = plain(s[k]);
  $('s-vcDiscount').value = s.vcDiscount;
  const known = [...$('s-vcType').options].some((o) => o.value === String(s.vcPrice));
  $('s-vcType').value = known ? String(s.vcPrice) : 'custom';
  $('lastbackup').textContent = db.lastBackup ? `Letzte Sicherung: ${showDate(db.lastBackup)}` : 'Noch keine Sicherung erstellt.';
}

function render() {
  document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + tab; });
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ add: renderAdd, calc: renderCalc, list: renderList, set: renderSettings })[tab]();
}

/* Sicherung */
async function exportData() {
  const day = todayISO();
  const file = new File([JSON.stringify({ ...db, lastBackup: day }, null, 2)], `klimaticket-${day}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      if (e.name !== 'AbortError') toast('Sicherung fehlgeschlagen.');
      return;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = el('a', { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  db.lastBackup = day;
  save();
}
async function importData(file) {
  let d = null;
  try { d = clean(JSON.parse(await file.text())); } catch { /* unten behandelt */ }
  if (!d) { toast('Diese Datei ist keine gültige Sicherung.'); return; }
  const before = db;
  const have = new Set(db.trips.map((t) => t.id));
  const fresh = d.trips.filter((t) => !have.has(t.id));
  const ids = new Set(d.routes.map((r) => r.id));
  db = { ...d, trips: [...db.trips, ...fresh], routes: [...d.routes, ...db.routes.filter((r) => !ids.has(r.id))] };
  save();
  toast(`${fresh.length} Fahrten übernommen`, () => { db = before; save(); });
}

/* Ereignisse */
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; $('toast').hidden = true; render(); scrollTo(0, 0); }));
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { db.mode = b.dataset.mode; save(); }));
$('tripdate').addEventListener('change', (e) => {
  const v = e.target.value;
  tripDate = Calc.isDate(v) && v <= todayISO() ? v : todayISO();
  render();
});
$('startsave').addEventListener('click', () => { const v = $('startquick').value; if (Calc.isDate(v)) { db.settings.start = v; save(); } });
$('newroute').addEventListener('click', () => openRoute(null));
$('editroutes').addEventListener('click', () => { editing = !editing; render(); });
$('s-start').addEventListener('change', (e) => { db.settings.start = Calc.isDate(e.target.value) ? e.target.value : null; save(); });
for (const k of ['klima', 'wienPass', 'vcPrice']) $('s-' + k).addEventListener('change', (e) => {
  const c = Calc.parseEuro(e.target.value);
  if (c == null) toast('Bitte einen Betrag eintragen, z. B. 461 oder 483,10.'); else db.settings[k] = c;
  save();
});
$('s-vcType').addEventListener('change', (e) => { if (e.target.value === 'custom') $('s-vcPrice').focus(); else { db.settings.vcPrice = Number(e.target.value); save(); } });
$('s-vcDiscount').addEventListener('change', (e) => {
  const n = Number(e.target.value);
  if (e.target.value.trim() && Number.isInteger(n) && n >= 0 && n <= 100) db.settings.vcDiscount = n; else toast('Bitte 0 bis 100 eintragen.');
  save();
});
$('export').addEventListener('click', exportData);
$('import').addEventListener('click', () => $('importfile').click());
$('importfile').addEventListener('change', (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shownDay === todayISO()) return;
  tripDate = shownDay = todayISO(); // neuer Tag: Datum wieder auf heute
  render();
});

const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
$('install').hidden = standalone || !/iPhone|iPad/.test(navigator.userAgent);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
if (loadProblem) toast('Gespeicherte Daten waren nicht lesbar. Bitte Sicherung einlesen.');
