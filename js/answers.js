// From the files of a municipality to the answers of the page. Functions only: no network and no page, so they can be tested alone.
// f: the municipality's file of Italian Open Data (docs/MUNICIPALITY-FILE.md in that repository)
// k: the dashboard of Cruscotto Italia; null when it does not answer, undefined while we wait for it

const MAYBE_NONE = new Set(['may_be_none', 'nothing_recent', 'none_listed', 'not_applicable']);
// Harmonised budgets and transparency checks: the index does not look for them in any municipality yet, so they do not count.
const NOT_SEARCHED = new Set(['C02', 'C07']);

/** 'found', 'missing' (searched and not there), 'unknown', 'maybe_none' (perhaps nothing to publish); null: it does not count. */
export function status(x) {
  if (x.sources?.length) return 'found';
  if (NOT_SEARCHED.has(x.id)) return null;
  if (x.state === 'missing') return 'missing';
  return MAYBE_NONE.has(x.state) ? 'maybe_none' : 'unknown';
}

export function score(f) {
  const g = { found: [], missing: [], unknown: [], maybe_none: [] };
  for (const x of f.datasets) { const s = status(x); if (s) g[s].push(x.id); }
  const total = g.found.length + g.missing.length + g.unknown.length;
  return { ...g, total, score: total ? Math.round(100 * g.found.length / total) : 0 };
}

const num = (n, c = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: c, useGrouping: 'always' });
const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
export function euro(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${num(n / 1e9, 1)} miliardi di €`;
  if (a >= 1e6) return `${num(n / 1e6, 1)} milioni di €`;
  if (a >= 1e4) return `${num(n / 1e3)} mila €`;
  return `${num(n)} €`;
}
const MONTHS = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
const monthOf = d => { const m = /^(\d{4})-(\d\d)/.exec(d ?? ''); return m ? `${MONTHS[m[2] - 1]} ${m[1]}` : ''; };
const yearOf = p => /^\d{4}/.exec(p ?? '')?.[0] ?? '';

/** Why the municipality's site says nothing, in one sentence. */
export function siteReason(f) {
  return {
    blocked: 'Il sito del comune non lascia entrare i nostri programmi.',
    no_answer: 'Il sito del comune non risponde ai nostri programmi.',
    not_yet_read: 'Non abbiamo ancora letto il sito del comune.',
    almost_nothing: 'Dal sito del comune leggiamo quasi nulla: al nostro programma può essere sfuggito qualcosa.',
  }[f.reading?.result] ?? 'Il sito del comune si lascia leggere, ma non tutto ci è chiaro.';
}

/** Some names come all in capitals from the source: ALTAVALLE. */
export const tidyName = n => n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : n;

export function answers(f, k) {
  const D = Object.fromEntries(f.datasets.map(x => [x.id, x]));
  const kpi = k?.kpi_summary ?? {};
  const dashboardPage = t => `https://cruscotto-italia.dati.gov.it/comune.html?istat=${f.istat}#${t}`;
  const site = f.transparency_section ?? f.website;
  const sourceOf = id => D[id]?.sources?.[0];
  const countsOf = id => (D[id]?.national ?? []).reduce((o, n) => { for (const [a, b] of Object.entries(n.counts ?? {})) o[a] = (o[a] ?? 0) + b; return o; }, {});

  // When the data are not there: the same explanation for every question.
  function absent(q, id, missingText = 'Lo abbiamo cercato e non c\'è. Il comune può pubblicarlo, e un cittadino può chiederlo.') {
    const x = D[id] ?? {}, here = x.page?.url ?? x.service_page?.url ?? x.search?.section;
    if (x.state === 'missing') return { q, a: 'Cercato, non trovato', d: missingText, f: here && 'Apri la sezione del comune', u: here, s: 'missing' };
    if (x.state === 'may_be_none' || x.state === 'nothing_recent') return { q, a: x.state === 'nothing_recent' ? 'Niente di recente' : 'Qui non risulta nulla', d: x.state === 'nothing_recent' ? 'La sezione del comune elenca solo cose vecchie.' : 'La sezione del comune è vuota: forse non c\'è nulla da pubblicare.', f: here && 'Comune', u: here };
    const d = {
      section_not_found: 'Non abbiamo trovato una pagina che ne parli sul sito del comune.',
      not_recognised: 'La sezione del comune c\'è, ma non abbiamo capito che cosa contiene.',
      section_unreadable: 'La pagina del comune non si è lasciata leggere.',
      not_in_timetables: 'Non è nelle fonti raccolte finora: possono essercene altre.',
    }[x.state] ?? (x.reason || x.state === 'unreadable' ? `${siteReason(f)}${['blocked', 'no_answer'].includes(f.reading?.result) ? ' Dal tuo browser potrebbe aprirsi.' : ''}` : 'Non abbiamo ancora una fonte per questo comune.');
    const u = here ?? (id[0] === 'A' ? site : f.website);
    return { q, a: 'Non lo sappiamo', d, f: u && 'Prova sul sito del comune', u, s: 'unknown' };
  }

  // A document of the municipality: its page opens, where the rest is too.
  function ownDocument(q, id, si, d = '') {
    const x = D[id], s = x?.sources?.find(s => s.kind === 'municipality');
    if (!s) return absent(q, id);
    const u = x.page?.url ?? s.links?.[0]?.url;
    if (x.state === 'closed') return { q, a: 'C\'è, ma è chiuso', d: 'I file non si aprono ai nostri programmi. Dal tuo browser potrebbero aprirsi.', f: s.publisher, u };
    if (x.state === 'no_period') return { q, a: 'C\'è qualcosa', d: 'Non è chiaro di quale anno sia.', f: s.publisher, u };
    return { q, a: si(yearOf(x.latest)), d, f: s.publisher, u };
  }

  const r = {};
  const ab = countsOf('C01').residents ?? sourceOf('C01')?.count, income = kpi.redditi_mef;
  r.residents = ab ? { q: 'Quanti siamo?', a: plural(ab, 'abitante', 'abitanti'), d: income?.reddito_medio_eur ? `Reddito medio dichiarato: ${num(income.reddito_medio_eur)} € (${income.anno_fiscale}).` : '', f: `ISTAT, ${monthOf(sourceOf('C01')?.period)}${income?.reddito_medio_eur ? '; MEF' : ''}`, u: dashboardPage('demografia') } : absent('Quanti siamo?', 'C01');
  const employees = countsOf('C12').employees;
  r.employees = employees != null ? { q: 'Quante persone lavorano in comune?', a: plural(employees, 'dipendente', 'dipendenti'), d: `A tempo indeterminato, nel ${yearOf(sourceOf('C12')?.period)}.`, f: 'Ragioneria Generale dello Stato', u: 'https://contoannuale.rgs.mef.gov.it/' } : absent('Quante persone lavorano in comune?', 'C12');

  const elsewhere = (q, t, who) => ({ q, a: k === undefined ? 'Un momento…' : 'Si legge su Cruscotto Italia', d: k ? 'La sua scheda non riporta un numero da mostrare qui.' : '', f: who, u: dashboardPage(t) });
  const sp = kpi.siope;
  r.spending = sp?.totale_uscite_eur ? { q: 'Quanto spende il comune?', a: euro(sp.totale_uscite_eur), d: `Usciti dalla cassa nel ${sp.anno}${sp.parziale || sp.mesi_disponibili < 12 ? `, nei primi ${sp.mesi_disponibili} mesi` : ''}: circa ${num(Math.round(sp.uscite_per_abitante_eur / 10) * 10)} € per abitante.`, f: 'MEF, SIOPE', u: dashboardPage('spese') } : elsewhere('Quanto spende il comune?', 'spese', 'MEF, SIOPE');
  const an = kpi.contratti_anac;
  r.contracts = an?.n_aggiudicazioni ? { q: 'A chi affida lavori e servizi?', a: `${plural(an.n_aggiudicazioni, 'contratto', 'contratti')} in un anno`, d: `Per ${euro(an.importo_totale_eur)}${k.anac?.finestra_a ? `, fino a ${monthOf(k.anac.finestra_a)}` : ''}.`, f: 'ANAC', u: dashboardPage('contratti') } : elsewhere('A chi affida lavori e servizi?', 'contratti', 'ANAC');
  const pn = kpi.pnrr;
  r.pnrr = pn?.n_progetti ? { q: 'Che progetti ha con il PNRR?', a: plural(pn.n_progetti, 'progetto', 'progetti'), d: `Per ${euro(pn.importo_assegnato_eur)}. Conclusi: ${num(pn.n_concluso ?? 0)}.`, f: 'Italia Domani', u: dashboardPage('pnrr') } : elsewhere('Che progetti ha con il PNRR?', 'pnrr', 'Italia Domani');
  const mu = sourceOf('A36'), pm = mu?.links?.find(l => l.kind === 'page');
  r.fines = pm ? { q: 'Quanto incassa con le multe?', a: `C'è la relazione ${yearOf(mu.period)}`.trim(), d: 'L\'importo si legge nella pagina del ministero.', f: 'Ministero dell\'Interno', u: pm.url } : absent('Quanto incassa con le multe?', 'A36');
  r.budget = ownDocument('Posso leggere il bilancio?', 'A01', a => a ? `Sì, quello del ${a}` : 'Sì', 'È il bilancio di previsione: quanto il comune conta di spendere.');
  r.jobs = ownDocument('Ci sono concorsi?', 'A32', () => 'C\'è un elenco', 'Le scadenze si leggono sul sito del comune.');
  r.grants = ownDocument('Come si chiede un aiuto?', 'A27', () => 'Ci sono le regole', 'Chi può avere un contributo dal comune, e come.');
  r.rules = ownDocument('Quali regole ha il comune?', 'A28', () => 'Ci sono statuto e regolamenti');

  const ri = D.B03, sr = ri?.sources?.[0];
  // The waste company's page and the municipality's own site can also have the recycling centre, the bulky waste and the
  // notices, with or without a calendar. A year says that the page is a notice of that year.
  const wp = ri?.national?.find(n => n.counts?.waste_page && n.municipality_page);
  const WASTE = { place: 'Centro di raccolta', bulky_waste: 'Rifiuti ingombranti', notices: 'Avvisi del gestore' };
  const wasteLinks = [...new Map([...(ri?.sources ?? []).flatMap(s => s.links ?? []), ...(wp?.links ?? []), ...(ri?.service_page?.links ?? [])]
    .filter(x => x.url && WASTE[x.kind]).map(x => [x.url, { text: (x.text ?? WASTE[x.kind]) + (x.year ? ` (avviso del ${x.year})` : ''), u: x.url }])).values()];
  r.waste = sr ? { q: 'Quando passa la plastica?', a: ri.state === 'expired' ? 'C\'è un calendario vecchio' : yearOf(sr.period) ? `C'è il calendario ${yearOf(sr.period)}` : 'C\'è il calendario', d: ri.state === 'expired' ? 'Quello nuovo non l\'abbiamo trovato.' : '', links: wasteLinks, f: sr.publisher, u: (sr.links?.find(l => l.kind === 'page') ?? sr.links?.[0])?.url } : wp ? { q: 'Quando passa la plastica?', a: 'C\'è la pagina del gestore', d: 'Il calendario però non l\'abbiamo trovato.', links: wasteLinks, f: wp.publisher, u: wp.municipality_page } : { ...absent('Quando passa la plastica?', 'B03'), links: wasteLinks };
  const bu = sourceOf('B01'), counted = Number.isFinite(bu?.stops) && Number.isFinite(bu?.lines), timetable = bu?.links?.find(l => l.kind === 'timetable')?.url ?? D.B01?.page?.url;
  const operators = new Set((D.B01?.sources ?? []).filter(s => s.kind === 'timetable').map(s => s.publisher)).size;
  r.bus = bu ? { q: 'C\'è l\'autobus?', a: counted ? `${plural(bu.lines, 'linea', 'linee')}, ${plural(bu.stops, 'fermata', 'fermate')}` : 'Sì', d: [D.B01.state === 'expired' ? 'L\'orario ufficiale che conosciamo è scaduto.' : timetable ? 'Gli orari si leggono sul sito di chi fa il servizio.' : 'L\'orario ufficiale è un file che legge solo un programma.', operators === 2 ? 'Qui passa anche un altro gestore.' : operators > 2 ? `Qui passano anche altri ${operators - 1} gestori.` : ''].filter(Boolean).join(' '), f: bu.publisher, u: timetable ?? (bu.links?.find(l => l.kind === 'page') ?? bu.links?.[0])?.url } : absent('C\'è l\'autobus?', 'B01');
  const fa = countsOf('C10'), os = countsOf('C19').hospital, oss = os ? `E ${plural(os, 'ospedale', 'ospedali')}.` : '';
  r.pharmacies = sourceOf('C10') ? { q: 'Dove trovo una farmacia?', a: fa.pharmacy ? plural(fa.pharmacy, 'farmacia', 'farmacie') : plural(fa.dispensary ?? 0, 'dispensario', 'dispensari'), d: oss, f: 'Ministero della Salute', u: dashboardPage('sanita') } : { q: 'Dove trovo una farmacia?', a: 'Qui nessuna', d: `Non ce ne sono nell'elenco del ministero. ${oss}`.trim(), f: 'Ministero della Salute', u: 'https://www.dati.salute.gov.it/it/dataset/farmacie/' };
  const sc = countsOf('C11'), levels = [['nursery', 'infanzia'], ['primary', 'primarie'], ['lower_secondary', 'medie'], ['upper_secondary', 'superiori']].filter(([g]) => sc[g]), ns = levels.reduce((t, [g]) => t + sc[g], 0);
  r.schools = ns ? { q: 'Che scuole ci sono?', a: plural(ns, 'scuola', 'scuole'), d: levels.map(([g, t]) => `${t} ${num(sc[g])}`).join(', ').replace(/^./, c => c.toUpperCase()) + '. Statali e paritarie.', f: 'Ministero dell\'Istruzione', u: dashboardPage('scuole') } : { q: 'Che scuole ci sono?', a: 'Qui nessuna', d: 'Non ce ne sono negli elenchi del ministero.', f: 'Ministero dell\'Istruzione', u: 'https://dati.istruzione.it/opendata/' };
  const cb = countsOf('C13'), ev = kpi.ricarica_ev_pun?.n_totale, pieces = [cb.fuel_station && plural(cb.fuel_station, 'distributore', 'distributori'), ev && plural(ev, 'punto di ricarica', 'punti di ricarica')].filter(Boolean);
  r.fuel = { q: 'Dove faccio benzina o ricarico?', a: pieces.length ? pieces.join(', ') : 'Qui nessun distributore', d: [cb.motorway_fuel_station && `In autostrada: ${num(cb.motorway_fuel_station)}.`, !cb.fuel_station && pieces.length && 'Nessun distributore nell\'elenco del ministero.'].filter(Boolean).join(' '), f: ev ? 'MIMIT; GSE' : 'MIMIT', u: dashboardPage(cb.fuel_station ? 'carburanti' : 'pun') };
  const de = countsOf('B06'), nd = (de.defibrillator ?? 0) + (de.defibrillator_always ?? 0), su = sourceOf('B06');
  r.defibrillators = su ? { q: 'Dov\'è il defibrillatore più vicino?', a: nd ? plural(nd, 'defibrillatore', 'defibrillatori') : 'C\'è un elenco', d: de.defibrillator_always ? `Raggiungibili a ogni ora: ${num(de.defibrillator_always)}. In un'emergenza chiama il 112.` : 'In un\'emergenza chiama il 112.', f: su.publisher, u: su.links?.[0]?.url } : (a => ({ ...a, d: `${D.B06?.state === 'missing' ? 'Non abbiamo trovato un elenco pubblico.' : 'Non abbiamo ancora una fonte per questo comune.'} In un'emergenza chiama il 112.`, f: '', u: '' }))(absent('Dov\'è il defibrillatore più vicino?', 'B06'));

  const am = kpi.ambiente, ar = k?.territorio?.rifiuti?.ultimo_anno;
  r.recycling = am?.raccolta_differenziata_pct != null ? { q: 'Quanto si ricicla?', a: `${num(am.raccolta_differenziata_pct, 1)}% dei rifiuti`, d: am.rifiuti_kg_per_abitante ? `${num(am.rifiuti_kg_per_abitante)} kg di rifiuti per abitante${ar ? ` nel ${ar}` : ' in un anno'}.` : '', f: 'ISPRA', u: dashboardPage('territorio') } : sourceOf('C04') ? { q: 'Quanto si ricicla?', a: 'Si legge sul sito di ISPRA', d: '', f: 'ISPRA', u: sourceOf('C04').links?.[0]?.url } : absent('Quanto si ricicla?', 'C04');
  const zo = D.C18?.sources?.find(s => s.zones?.length)?.zones;
  r.earthquake = zo ? { q: 'È zona sismica?', a: zo.length > 1 ? `Zone ${zo.join(' e ')}` : `Zona ${zo[0]}`, d: `${zo.length > 1 ? 'Il territorio è diviso. ' : ''}Su una scala da 1, la più pericolosa, a 4.`, f: 'Protezione Civile', u: dashboardPage('territorio') } : absent('È zona sismica?', 'C18');
  const fi = kpi.banda_larga_agcom;
  r.fibre = fi?.copertura_ftth_pct != null ? { q: 'Arriva la fibra?', a: `Al ${num(fi.copertura_ftth_pct)}% delle famiglie`, d: '', f: `AGCOM, ${fi.data_rilevazione}`, u: dashboardPage('banda-larga') } : elsewhere('Arriva la fibra?', 'banda-larga', 'AGCOM');

  // Library, cemetery, town hall…: the municipality's own cards, one link for each kind.
  const pl = D.B04?.sources?.find(s => s.kind === 'municipality'), cards = (pl?.links ?? []).filter(l => l.kind === 'place' && l.text && l.url);
  r.places = pl ? { q: 'Quali luoghi pubblici ci sono?', a: cards.length ? 'Ci sono le schede' : 'C\'è un elenco', d: cards.length ? '' : 'Uffici, biblioteche, impianti sportivi e altri luoghi.', links: cards.map(l => ({ text: l.count > 1 ? `${l.text} (${num(l.count)})` : l.text, u: l.url })), f: pl.publisher, u: (pl.links?.find(l => l.kind === 'page') ?? pl.links?.[0])?.url } : absent('Quali luoghi pubblici ci sono?', 'B04');

  return [
    ['Il comune in breve', [r.residents, r.employees]],
    ['I soldi', [r.spending, r.contracts, r.pnrr, r.fines, r.budget]],
    ['Ogni giorno', [r.waste, r.bus, r.pharmacies, r.schools, r.fuel, r.places, r.defibrillators]],
    ['Regole e aiuti', [r.grants, r.jobs, r.rules]],
    ['Ambiente e territorio', [r.recycling, r.earthquake, r.fibre]],
  ];
}
