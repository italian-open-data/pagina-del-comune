import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answers, score, status, euro, tidyName } from '../js/answers.js';

const read = n => JSON.parse(readFileSync(new URL(`examples/${n}.json`, import.meta.url)));
const all = (f, k) => answers(f, k).flatMap(([, l]) => l);
const pick = (l, q) => l.find(r => r.q === q);

test('the score is the share of the datasets searched for that can be found', () => {
  assert.equal(score(read('cerignola').index).score, 40);
  const p = score(read('stenico').index);
  assert.deepEqual([p.score, p.found.length, p.missing.length, p.unknown.length, p.maybe_none.length], [79, 46, 4, 8, 4]);
});

test('closed, missing and perhaps nothing stay different things', () => {
  assert.equal(status({ id: 'A01', state: 'unreadable', sources: [] }), 'unknown');
  assert.equal(status({ id: 'A01', state: 'missing', sources: [] }), 'missing');
  assert.equal(status({ id: 'A35', state: 'may_be_none', sources: [] }), 'maybe_none');
  assert.equal(status({ id: 'C02', state: 'not_searched', sources: [] }), null);
  assert.equal(status({ id: 'A01', state: 'unreadable', sources: [{}] }), 'found');
});

test('a site that does not answer does not become a fault of the municipality', () => {
  const { index, dashboard } = read('cerignola');
  const b = pick(all(index, dashboard), 'Posso leggere il bilancio?');
  assert.equal(b.a, 'Non lo sappiamo');
  assert.match(b.d, /non risponde ai nostri programmi/);
  assert.equal(pick(all(index, dashboard), 'Quanto spende il comune?').a, '73,8 milioni di €');
});

test('without Cruscotto Italia the page still answers', () => {
  for (const n of ['cerignola', 'stenico']) for (const k of [null, undefined]) {
    for (const r of all(read(n).index, k)) {
      assert.ok(r.a, r.q);
      assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|\bnull\b/);
      if (r.u) assert.match(r.u, /^https?:/);
    }
  }
});

test('a municipality without any data breaks nothing', () => {
  const f = { istat: '000000', name: 'Prova', datasets: [] };
  assert.equal(score(f).score, 0);
  assert.equal(all(f, null).length, 20);
});

test('a municipality can be in two earthquake zones', () => {
  const having = zones => pick(all({ istat: '000000', name: 'Prova', datasets: [{ id: 'C18', state: 'available', sources: [{ kind: 'list', zones }] }] }, null), 'È zona sismica?').a;
  assert.deepEqual([having([2]), having([3, 4])], ['Zona 2', 'Zone 3 e 4']);
});

test('for the bus the page of the timetable opens, not the file', () => {
  const s = { kind: 'timetable', publisher: 'Azienda', stops: 23, lines: 1, links: [{ kind: 'file', url: 'https://example.com/gtfs.zip' }, { kind: 'timetable', url: 'https://example.com/timetable' }] };
  const b = pick(all({ istat: '000000', name: 'Prova', datasets: [{ id: 'B01', state: 'available', sources: [s] }] }, null), 'C\'è l\'autobus?');
  assert.deepEqual([b.a, b.u], ['1 linea, 23 fermate', 'https://example.com/timetable']);
});

test('each place of the municipality opens its own card', () => {
  const ask = links => pick(all({ istat: '000000', name: 'Prova', datasets: [{ id: 'B04', state: 'available', sources: [{ kind: 'municipality', publisher: 'Comune di Prova', links }] }] }, null), 'Quali luoghi pubblici ci sono?');
  const page = { kind: 'page', url: 'https://esempio.it/luoghi' };
  const r = ask([page, { kind: 'place', place: 'library', text: 'Biblioteca', url: 'https://esempio.it/biblioteca' }, { kind: 'place', place: 'sports', text: 'Impianti sportivi', count: 4, url: 'https://esempio.it/sport' }]);
  assert.deepEqual(r.links, [{ text: 'Biblioteca', u: 'https://esempio.it/biblioteca' }, { text: 'Impianti sportivi (4)', u: 'https://esempio.it/sport' }]);
  assert.equal(r.u, page.url);
  assert.deepEqual([ask([page]).a, ask([page]).links], ['C\'è un elenco', []]);
});

test('the waste company gives the recycling centre and its notices, with or without a calendar', () => {
  const ask = b03 => pick(all({ istat: '000000', name: 'Prova', datasets: [{ id: 'B03', ...b03 }] }, null), 'Quando passa la plastica?');
  const extra = [{ kind: 'place', place: 'recycling_centre', text: 'Centro di raccolta', url: 'https://esempio.it/centro' }, { kind: 'notices', url: 'https://esempio.it/avvisi' }];
  const links = [{ text: 'Centro di raccolta', u: 'https://esempio.it/centro' }, { text: 'Avvisi del gestore', u: 'https://esempio.it/avvisi' }];
  const withCalendar = ask({ state: 'available', sources: [{ kind: 'list', publisher: 'Gestore', period: '2027', links: [{ kind: 'page', url: 'https://esempio.it/comune' }, ...extra] }] });
  assert.deepEqual([withCalendar.a, withCalendar.u, withCalendar.links], ['C\'è il calendario 2027', 'https://esempio.it/comune', links]);
  const without = ask({ state: 'section_not_found', sources: [], national: [{ publisher: 'Gestore', municipality_page: 'https://esempio.it/comune', counts: { waste_page: 1 }, links: extra }] });
  assert.deepEqual([without.a, without.u, without.links], ['C\'è la pagina del gestore', 'https://esempio.it/comune', links]);
});

test('the waste links of the municipality\'s own site show even without a calendar, each once', () => {
  const ask = b03 => pick(all({ istat: '000000', name: 'Prova', datasets: [{ id: 'B03', ...b03 }] }, null), 'Quando passa la plastica?');
  const own = [{ kind: 'place', place: 'recycling_centre', text: 'Centro di raccolta', url: 'https://esempio.it/centro' }, { kind: 'bulky_waste', text: 'Ingombranti', year: 2025, url: 'https://esempio.it/ingombranti' }];
  const links = [{ text: 'Centro di raccolta', u: 'https://esempio.it/centro' }, { text: 'Ingombranti (avviso del 2025)', u: 'https://esempio.it/ingombranti' }];
  const without = ask({ state: 'section_not_found', sources: [], service_page: { links: own } });
  assert.deepEqual([without.a, without.links], ['Non lo sappiamo', links]);
  assert.deepEqual(ask({ state: 'available', sources: [{ kind: 'municipality', publisher: 'Comune', links: [{ kind: 'page', url: 'https://esempio.it/cal' }, ...own] }], service_page: { links: own } }).links, links);
});

test('amounts and names', () => {
  assert.deepEqual([7807514970, 73776215, 780359, 2500, 145841].map(euro), ['7,8 miliardi di €', '73,8 milioni di €', '780 mila €', '2.500 €', '146 mila €']);
  assert.deepEqual(['ALTAVALLE', "SAN MARTINO D'ALPAGO", 'Cerignola'].map(tidyName), ['Altavalle', "San Martino D'Alpago", 'Cerignola']);
});
