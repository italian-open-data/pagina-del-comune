import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { risposte, punteggio, stato, euro, bello } from '../js/risposte.js';

const leggi = n => JSON.parse(readFileSync(new URL(`esempi/${n}.json`, import.meta.url)));
const tutte = (f, k) => risposte(f, k).flatMap(([, l]) => l);
const cerca = (l, q) => l.find(r => r.q === q);

test('il punteggio è la parte dei dati cercati che si trova', () => {
  assert.equal(punteggio(leggi('cerignola').indice).voto, 40);
  const p = punteggio(leggi('stenico').indice);
  assert.deepEqual([p.voto, p.si.length, p.manca.length, p.boh.length, p.fuori.length], [79, 46, 4, 8, 4]);
});

test('chiuso, mancante e forse nulla restano cose diverse', () => {
  assert.equal(stato({ id: 'A01', state: 'unreadable', sources: [] }), 'boh');
  assert.equal(stato({ id: 'A01', state: 'missing', sources: [] }), 'manca');
  assert.equal(stato({ id: 'A35', state: 'may_be_none', sources: [] }), 'fuori');
  assert.equal(stato({ id: 'C02', state: 'not_searched', sources: [] }), null);
  assert.equal(stato({ id: 'A01', state: 'unreadable', sources: [{}] }), 'si');
});

test('un sito che non risponde non diventa una colpa del comune', () => {
  const { indice, cruscotto } = leggi('cerignola');
  const b = cerca(tutte(indice, cruscotto), 'Posso leggere il bilancio?');
  assert.equal(b.a, 'Non lo sappiamo');
  assert.match(b.d, /non risponde ai nostri programmi/);
  assert.equal(cerca(tutte(indice, cruscotto), 'Quanto spende il comune?').a, '73,8 milioni di €');
});

test('senza Cruscotto Italia la pagina risponde lo stesso', () => {
  for (const n of ['cerignola', 'stenico']) for (const k of [null, undefined]) {
    for (const r of tutte(leggi(n).indice, k)) {
      assert.ok(r.a, r.q);
      assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|\bnull\b/);
      if (r.u) assert.match(r.u, /^https?:/);
    }
  }
});

test('un comune senza nessun dato non rompe niente', () => {
  const f = { istat: '000000', name: 'Prova', datasets: [] };
  assert.equal(punteggio(f).voto, 0);
  assert.equal(tutte(f, null).length, 19);
});

test('un comune può stare in due zone sismiche', () => {
  const con = zones => cerca(tutte({ istat: '000000', name: 'Prova', datasets: [{ id: 'C18', state: 'available', sources: [{ kind: 'list', zones }] }] }, null), 'È zona sismica?').a;
  assert.deepEqual([con([2]), con([3, 4])], ['Zona 2', 'Zone 3 e 4']);
});

test('per l\'autobus si apre la pagina degli orari, non il file', () => {
  const s = { kind: 'timetable', publisher: 'Azienda', stops: 23, lines: 1, links: [{ kind: 'file', url: 'https://esempio.it/gtfs.zip' }, { kind: 'timetable', url: 'https://esempio.it/orari' }] };
  const b = cerca(tutte({ istat: '000000', name: 'Prova', datasets: [{ id: 'B01', state: 'available', sources: [s] }] }, null), 'C\'è l\'autobus?');
  assert.deepEqual([b.a, b.u], ['1 linea, 23 fermate', 'https://esempio.it/orari']);
});

test('importi e nomi', () => {
  assert.deepEqual([7807514970, 73776215, 780359, 2500, 145841].map(euro), ['7,8 miliardi di €', '73,8 milioni di €', '780 mila €', '2.500 €', '146 mila €']);
  assert.deepEqual(['ALTAVALLE', "SAN MARTINO D'ALPAGO", 'Cerignola'].map(bello), ['Altavalle', "San Martino D'Alpago", 'Cerignola']);
});
