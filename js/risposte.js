// Dai file di un comune alle risposte della pagina. Solo funzioni: niente rete e niente pagina, così si provano da sole.
// f: il file del comune di Italian Open Data (docs/it/FILE-DEL-COMUNE.md in quel repository)
// k: la scheda di Cruscotto Italia; null se non risponde, undefined finché la aspettiamo

const FORSE_NULLA = new Set(['may_be_none', 'nothing_recent', 'none_listed', 'not_applicable']);
// Bilanci armonizzati e controlli di trasparenza: l'indice non li cerca ancora per nessun comune, quindi non contano.
const NON_CERCATI = new Set(['C02', 'C07']);

/** 'si' c'è, 'manca' cercato e non trovato, 'boh' non lo sappiamo, 'fuori' forse non c'è nulla da pubblicare; null: non conta. */
export function stato(x) {
  if (x.sources?.length) return 'si';
  if (NON_CERCATI.has(x.id)) return null;
  if (x.state === 'missing') return 'manca';
  return FORSE_NULLA.has(x.state) ? 'fuori' : 'boh';
}

export function punteggio(f) {
  const g = { si: [], manca: [], boh: [], fuori: [] };
  for (const x of f.datasets) { const s = stato(x); if (s) g[s].push(x.id); }
  const totale = g.si.length + g.manca.length + g.boh.length;
  return { ...g, totale, voto: totale ? Math.round(100 * g.si.length / totale) : 0 };
}

const num = (n, c = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: c, useGrouping: 'always' });
const plur = (n, uno, molti) => `${num(n)} ${n === 1 ? uno : molti}`;
export function euro(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${num(n / 1e9, 1)} miliardi di €`;
  if (a >= 1e6) return `${num(n / 1e6, 1)} milioni di €`;
  if (a >= 1e4) return `${num(n / 1e3)} mila €`;
  return `${num(n)} €`;
}
const MESI = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
const mese = d => { const m = /^(\d{4})-(\d\d)/.exec(d ?? ''); return m ? `${MESI[m[2] - 1]} ${m[1]}` : ''; };
const anno = p => /^\d{4}/.exec(p ?? '')?.[0] ?? '';

/** Perché il sito non dice niente, in una frase. */
export function motivo(f) {
  return {
    blocked: 'Il sito del comune non lascia entrare i nostri programmi.',
    no_answer: 'Il sito del comune non risponde ai nostri programmi.',
    not_yet_read: 'Non abbiamo ancora letto il sito del comune.',
    almost_nothing: 'Dal sito del comune leggiamo quasi nulla: al nostro programma può essere sfuggito qualcosa.',
  }[f.reading?.result] ?? 'Il sito del comune si lascia leggere, ma non tutto ci è chiaro.';
}

/** Qualche nome arriva tutto in maiuscolo dalla fonte: ALTAVALLE. */
export const bello = n => n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : n;

export function risposte(f, k) {
  const D = Object.fromEntries(f.datasets.map(x => [x.id, x]));
  const kpi = k?.kpi_summary ?? {};
  const scheda = t => `https://cruscotto-italia.dati.gov.it/comune.html?istat=${f.istat}#${t}`;
  const sito = f.transparency_section ?? f.website;
  const fonte = id => D[id]?.sources?.[0];
  const conta = id => (D[id]?.national ?? []).reduce((o, n) => { for (const [a, b] of Object.entries(n.counts ?? {})) o[a] = (o[a] ?? 0) + b; return o; }, {});

  // Quando il dato non c'è: la stessa spiegazione per tutte le domande.
  function assente(q, id, manca = 'Lo abbiamo cercato e non c\'è. Il comune può pubblicarlo, e un cittadino può chiederlo.') {
    const x = D[id] ?? {}, qui = x.page?.url ?? x.service_page?.url ?? x.search?.section;
    if (x.state === 'missing') return { q, a: 'Cercato, non trovato', d: manca, f: qui && 'Apri la sezione del comune', u: qui, s: 'manca' };
    if (x.state === 'may_be_none' || x.state === 'nothing_recent') return { q, a: x.state === 'nothing_recent' ? 'Niente di recente' : 'Qui non risulta nulla', d: x.state === 'nothing_recent' ? 'La sezione del comune elenca solo cose vecchie.' : 'La sezione del comune è vuota: forse non c\'è nulla da pubblicare.', f: qui && 'Comune', u: qui };
    const d = {
      section_not_found: 'Non abbiamo trovato una pagina che ne parli sul sito del comune.',
      not_recognised: 'La sezione del comune c\'è, ma non abbiamo capito che cosa contiene.',
      section_unreadable: 'La pagina del comune non si è lasciata leggere.',
      not_in_timetables: 'Non è nelle fonti raccolte finora: possono essercene altre.',
    }[x.state] ?? (x.reason || x.state === 'unreadable' ? `${motivo(f)}${['blocked', 'no_answer'].includes(f.reading?.result) ? ' Dal tuo browser potrebbe aprirsi.' : ''}` : 'Non abbiamo ancora una fonte per questo comune.');
    const u = qui ?? (id[0] === 'A' ? sito : f.website);
    return { q, a: 'Non lo sappiamo', d, f: u && 'Prova sul sito del comune', u, s: 'boh' };
  }

  // Un documento del comune: si apre la sua pagina, dove c'è anche il resto.
  function documento(q, id, si, d = '') {
    const x = D[id], s = x?.sources?.find(s => s.kind === 'municipality');
    if (!s) return assente(q, id);
    const u = x.page?.url ?? s.links?.[0]?.url;
    if (x.state === 'closed') return { q, a: 'C\'è, ma è chiuso', d: 'I file non si aprono ai nostri programmi. Dal tuo browser potrebbero aprirsi.', f: s.publisher, u };
    if (x.state === 'no_period') return { q, a: 'C\'è qualcosa', d: 'Non è chiaro di quale anno sia.', f: s.publisher, u };
    return { q, a: si(anno(x.latest)), d, f: s.publisher, u };
  }

  const r = {};
  const ab = conta('C01').residents ?? fonte('C01')?.count, red = kpi.redditi_mef;
  r.abitanti = ab ? { q: 'Quanti siamo?', a: plur(ab, 'abitante', 'abitanti'), d: red?.reddito_medio_eur ? `Reddito medio dichiarato: ${num(red.reddito_medio_eur)} € (${red.anno_fiscale}).` : '', f: `ISTAT, ${mese(fonte('C01')?.period)}${red?.reddito_medio_eur ? '; MEF' : ''}`, u: scheda('demografia') } : assente('Quanti siamo?', 'C01');
  const dip = conta('C12').employees;
  r.dipendenti = dip != null ? { q: 'Quante persone lavorano in comune?', a: plur(dip, 'dipendente', 'dipendenti'), d: `A tempo indeterminato, nel ${anno(fonte('C12')?.period)}.`, f: 'Ragioneria Generale dello Stato', u: 'https://contoannuale.rgs.mef.gov.it/' } : assente('Quante persone lavorano in comune?', 'C12');

  const altrove = (q, t, chi) => ({ q, a: k === undefined ? 'Un momento…' : 'Si legge su Cruscotto Italia', d: k ? 'La sua scheda non riporta un numero da mostrare qui.' : '', f: chi, u: scheda(t) });
  const sp = kpi.siope;
  r.spesa = sp?.totale_uscite_eur ? { q: 'Quanto spende il comune?', a: euro(sp.totale_uscite_eur), d: `Usciti dalla cassa nel ${sp.anno}${sp.parziale || sp.mesi_disponibili < 12 ? `, nei primi ${sp.mesi_disponibili} mesi` : ''}: circa ${num(Math.round(sp.uscite_per_abitante_eur / 10) * 10)} € per abitante.`, f: 'MEF, SIOPE', u: scheda('spese') } : altrove('Quanto spende il comune?', 'spese', 'MEF, SIOPE');
  const an = kpi.contratti_anac;
  r.contratti = an?.n_aggiudicazioni ? { q: 'A chi affida lavori e servizi?', a: `${plur(an.n_aggiudicazioni, 'contratto', 'contratti')} in un anno`, d: `Per ${euro(an.importo_totale_eur)}${k.anac?.finestra_a ? `, fino a ${mese(k.anac.finestra_a)}` : ''}.`, f: 'ANAC', u: scheda('contratti') } : altrove('A chi affida lavori e servizi?', 'contratti', 'ANAC');
  const pn = kpi.pnrr;
  r.pnrr = pn?.n_progetti ? { q: 'Che progetti ha con il PNRR?', a: plur(pn.n_progetti, 'progetto', 'progetti'), d: `Per ${euro(pn.importo_assegnato_eur)}. Conclusi: ${num(pn.n_concluso ?? 0)}.`, f: 'Italia Domani', u: scheda('pnrr') } : altrove('Che progetti ha con il PNRR?', 'pnrr', 'Italia Domani');
  const mu = fonte('A36'), pm = mu?.links?.find(l => l.kind === 'page');
  r.multe = pm ? { q: 'Quanto incassa con le multe?', a: `C'è la relazione ${anno(mu.period)}`.trim(), d: 'L\'importo si legge nella pagina del ministero.', f: 'Ministero dell\'Interno', u: pm.url } : assente('Quanto incassa con le multe?', 'A36');
  r.bilancio = documento('Posso leggere il bilancio?', 'A01', a => a ? `Sì, quello del ${a}` : 'Sì', 'È il bilancio di previsione: quanto il comune conta di spendere.');
  r.concorsi = documento('Ci sono concorsi?', 'A32', () => 'C\'è un elenco', 'Le scadenze si leggono sul sito del comune.');
  r.aiuti = documento('Come si chiede un aiuto?', 'A27', () => 'Ci sono le regole', 'Chi può avere un contributo dal comune, e come.');
  r.regole = documento('Quali regole ha il comune?', 'A28', () => 'Ci sono statuto e regolamenti');

  const ri = D.B03, sr = ri?.sources?.[0];
  r.rifiuti = sr ? { q: 'Quando passa la plastica?', a: ri.state === 'expired' ? 'C\'è un calendario vecchio' : anno(sr.period) ? `C'è il calendario ${anno(sr.period)}` : 'C\'è il calendario', d: ri.state === 'expired' ? 'Quello nuovo non l\'abbiamo trovato.' : '', f: sr.publisher, u: (sr.links?.find(l => l.kind === 'page') ?? sr.links?.[0])?.url } : assente('Quando passa la plastica?', 'B03');
  const bu = fonte('B01'), contati = Number.isFinite(bu?.stops) && Number.isFinite(bu?.lines), orari = bu?.links?.find(l => l.kind === 'timetable')?.url ?? D.B01?.page?.url;
  const gestori = new Set((D.B01?.sources ?? []).filter(s => s.kind === 'timetable').map(s => s.publisher)).size;
  r.bus = bu ? { q: 'C\'è l\'autobus?', a: contati ? `${plur(bu.lines, 'linea', 'linee')}, ${plur(bu.stops, 'fermata', 'fermate')}` : 'Sì', d: [D.B01.state === 'expired' ? 'L\'orario ufficiale che conosciamo è scaduto.' : orari ? 'Gli orari si leggono sul sito di chi fa il servizio.' : 'L\'orario ufficiale è un file che legge solo un programma.', gestori === 2 ? 'Qui passa anche un altro gestore.' : gestori > 2 ? `Qui passano anche altri ${gestori - 1} gestori.` : ''].filter(Boolean).join(' '), f: bu.publisher, u: orari ?? (bu.links?.find(l => l.kind === 'page') ?? bu.links?.[0])?.url } : assente('C\'è l\'autobus?', 'B01');
  const fa = conta('C10'), os = conta('C19').hospital, oss = os ? `E ${plur(os, 'ospedale', 'ospedali')}.` : '';
  r.farmacie = fonte('C10') ? { q: 'Dove trovo una farmacia?', a: fa.pharmacy ? plur(fa.pharmacy, 'farmacia', 'farmacie') : plur(fa.dispensary ?? 0, 'dispensario', 'dispensari'), d: oss, f: 'Ministero della Salute', u: scheda('sanita') } : { q: 'Dove trovo una farmacia?', a: 'Qui nessuna', d: `Non ce ne sono nell'elenco del ministero. ${oss}`.trim(), f: 'Ministero della Salute', u: 'https://www.dati.salute.gov.it/it/dataset/farmacie/' };
  const sc = conta('C11'), gradi = [['nursery', 'infanzia'], ['primary', 'primarie'], ['lower_secondary', 'medie'], ['upper_secondary', 'superiori']].filter(([g]) => sc[g]), ns = gradi.reduce((t, [g]) => t + sc[g], 0);
  r.scuole = ns ? { q: 'Che scuole ci sono?', a: plur(ns, 'scuola', 'scuole'), d: gradi.map(([g, t]) => `${t} ${num(sc[g])}`).join(', ').replace(/^./, c => c.toUpperCase()) + '. Statali e paritarie.', f: 'Ministero dell\'Istruzione', u: scheda('scuole') } : { q: 'Che scuole ci sono?', a: 'Qui nessuna', d: 'Non ce ne sono negli elenchi del ministero.', f: 'Ministero dell\'Istruzione', u: 'https://dati.istruzione.it/opendata/' };
  const cb = conta('C13'), ev = kpi.ricarica_ev_pun?.n_totale, pezzi = [cb.fuel_station && plur(cb.fuel_station, 'distributore', 'distributori'), ev && plur(ev, 'punto di ricarica', 'punti di ricarica')].filter(Boolean);
  r.carburante = { q: 'Dove faccio benzina o ricarico?', a: pezzi.length ? pezzi.join(', ') : 'Qui nessun distributore', d: [cb.motorway_fuel_station && `In autostrada: ${num(cb.motorway_fuel_station)}.`, !cb.fuel_station && pezzi.length && 'Nessun distributore nell\'elenco del ministero.'].filter(Boolean).join(' '), f: ev ? 'MIMIT; GSE' : 'MIMIT', u: scheda(cb.fuel_station ? 'carburanti' : 'pun') };
  const de = conta('B06'), nd = (de.defibrillator ?? 0) + (de.defibrillator_always ?? 0), su = fonte('B06');
  r.dae = su ? { q: 'Dov\'è il defibrillatore più vicino?', a: nd ? plur(nd, 'defibrillatore', 'defibrillatori') : 'C\'è un elenco', d: de.defibrillator_always ? `Raggiungibili a ogni ora: ${num(de.defibrillator_always)}. In un'emergenza chiama il 112.` : 'In un\'emergenza chiama il 112.', f: su.publisher, u: su.links?.[0]?.url } : (a => ({ ...a, d: `${D.B06?.state === 'missing' ? 'Non abbiamo trovato un elenco pubblico.' : 'Non abbiamo ancora una fonte per questo comune.'} In un'emergenza chiama il 112.`, f: '', u: '' }))(assente('Dov\'è il defibrillatore più vicino?', 'B06'));

  const am = kpi.ambiente, ar = k?.territorio?.rifiuti?.ultimo_anno;
  r.riciclo = am?.raccolta_differenziata_pct != null ? { q: 'Quanto si ricicla?', a: `${num(am.raccolta_differenziata_pct, 1)}% dei rifiuti`, d: am.rifiuti_kg_per_abitante ? `${num(am.rifiuti_kg_per_abitante)} kg di rifiuti per abitante${ar ? ` nel ${ar}` : ' in un anno'}.` : '', f: 'ISPRA', u: scheda('territorio') } : fonte('C04') ? { q: 'Quanto si ricicla?', a: 'Si legge sul sito di ISPRA', d: '', f: 'ISPRA', u: fonte('C04').links?.[0]?.url } : assente('Quanto si ricicla?', 'C04');
  const zo = D.C18?.sources?.find(s => s.zones?.length)?.zones;
  r.sisma = zo ? { q: 'È zona sismica?', a: zo.length > 1 ? `Zone ${zo.join(' e ')}` : `Zona ${zo[0]}`, d: `${zo.length > 1 ? 'Il territorio è diviso. ' : ''}Su una scala da 1, la più pericolosa, a 4.`, f: 'Protezione Civile', u: scheda('territorio') } : assente('È zona sismica?', 'C18');
  const fi = kpi.banda_larga_agcom;
  r.fibra = fi?.copertura_ftth_pct != null ? { q: 'Arriva la fibra?', a: `Al ${num(fi.copertura_ftth_pct)}% delle famiglie`, d: '', f: `AGCOM, ${fi.data_rilevazione}`, u: scheda('banda-larga') } : altrove('Arriva la fibra?', 'banda-larga', 'AGCOM');

  return [
    ['Il comune in breve', [r.abitanti, r.dipendenti]],
    ['I soldi', [r.spesa, r.contratti, r.pnrr, r.multe, r.bilancio]],
    ['Ogni giorno', [r.rifiuti, r.bus, r.farmacie, r.scuole, r.carburante, r.dae]],
    ['Regole e aiuti', [r.aiuti, r.concorsi, r.regole]],
    ['Ambiente e territorio', [r.riciclo, r.sisma, r.fibra]],
  ];
}
