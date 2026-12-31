import { CATALOGO, GENERICA } from './catalogo.js';
import { risposte, punteggio, motivo, bello } from './risposte.js';

const INDICE = 'https://italian-open-data.github.io/italian-open-data/data/municipalities/';
const CRUSCOTTO = 'https://cruscotto-italia.dati.gov.it/data/dashboard/';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = u => /^https?:\/\//i.test(u ?? '') ? esc(u) : '';
const nome = id => CATALOGO[id]?.[0] ?? id;
const ETICHETTA = { si: 'C\'è', manca: 'Manca: cercato e non trovato', boh: 'Non lo sappiamo', fuori: 'Forse qui non c\'è nulla da pubblicare' };

// ---- la ricerca
const piano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let comuni, trovati = [], scelto = -1;
const elenco = () => comuni ??= fetch('dati/comuni.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(l => l.map(([i, n, p]) => ({ i, n: bello(n), p, c: piano(n) }))).catch(e => { comuni = undefined; throw e; });
async function suggerisci() {
  const q = piano($('nome').value);
  let l = [];
  try { if (q) l = await elenco(); } catch { $('msg').textContent = 'L\'elenco dei comuni non si è caricato. Riprova tra poco.'; return; }
  if (q !== piano($('nome').value)) return;
  const voto = c => c.c === q ? 0 : c.c.startsWith(q) ? 1 : ` ${c.c}`.includes(` ${q}`) ? 2 : 9;
  trovati = q ? l.map(c => [voto(c), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1]) : [];
  scelto = -1; disegnaElenco();
  $('msg').textContent = q && !trovati.length ? 'Nessun comune con questo nome.' : '';
}
function disegnaElenco() {
  const u = $('lista');
  u.innerHTML = trovati.map((c, i) => `<li id="o${i}" role="option" aria-selected="${i === scelto}" data-i="${c.i}">${esc(c.n)} <span>${esc(c.p)}</span></li>`).join('');
  u.hidden = !trovati.length;
  $('nome').setAttribute('aria-expanded', String(!!trovati.length));
  if (scelto >= 0) $('nome').setAttribute('aria-activedescendant', `o${scelto}`); else $('nome').removeAttribute('aria-activedescendant');
}
function chiudi() { trovati = []; scelto = -1; disegnaElenco(); }
function vai(i) { chiudi(); $('nome').value = ''; $('nome').blur(); if (location.hash === `#${i}`) apri(); else location.hash = i; }
$('nome').addEventListener('input', suggerisci);
$('nome').addEventListener('focus', () => elenco().catch(() => {}));
$('nome').addEventListener('keydown', e => {
  if (e.key === 'Escape') return chiudi();
  if (!trovati.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  scelto = (scelto + (e.key === 'ArrowDown' ? 1 : -1) + trovati.length) % trovati.length;
  disegnaElenco();
});
$('lista').addEventListener('pointerdown', e => { const l = e.target.closest('li'); if (l) { e.preventDefault(); vai(l.dataset.i); } });
$('cerca').addEventListener('submit', async e => {
  e.preventDefault();
  if (scelto < 0) await suggerisci();
  const c = trovati[Math.max(scelto, 0)];
  if (c) vai(c.i);
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#cerca')) chiudi(); });

// ---- i dati, chiesti alle fonti quando si apre la pagina
async function comune(i, segnale) {
  const r = await fetch(`${INDICE}${i}.json.gz`, { signal: segnale });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
async function cruscotto(i, segnale) {
  try {
    const r = await fetch(`${CRUSCOTTO}${i}.json`, { signal: AbortSignal.any ? AbortSignal.any([segnale, AbortSignal.timeout(30000)]) : segnale });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// ---- la pagina
const carta = r => `<div class="${{ manca: 'no', boh: 'un' }[r.s] ?? ''}"><p class="q">${esc(r.q)}</p><p class="a">${esc(r.a)}</p>${r.d ? `<p class="d">${esc(r.d)}</p>` : ''}${r.f ? `<p class="f">${r.s ? '' : 'Fonte: '}${url(r.u) ? `<a href="${url(r.u)}">${esc(r.f)}</a>` : esc(r.f)}</p>` : ''}</div>`;
const disegnaRisposte = (f, k) => { $('qa').innerHTML = risposte(f, k).map(([t, l]) => `<section class="grp"><h3>${esc(t)}</h3><div class="qa">${l.map(carta).join('')}</div></section>`).join(''); };
const lista = l => `<ul>${l.map(i => `<li>${esc(nome(i))}</li>`).join('')}</ul>`;

function disegna(f) {
  const p = punteggio(f), sito = url(f.transparency_section) || url(f.website);
  document.title = `${f.name}: i dati del comune`;
  $('h').textContent = f.name;
  $('dove').textContent = [f.province, f.region].filter(Boolean).join(', ');
  $('n').textContent = p.voto;
  $('why').textContent = motivo(f);
  const muro = [...p.si.map(i => [i, 'si']), ...p.manca.map(i => [i, 'manca']), ...p.boh.map(i => [i, 'boh'])];
  $('wall').innerHTML = muro.map(([i, s]) => `<button type="button" class="${s}" data-t="${esc(nome(i))}. ${ETICHETTA[s]}." aria-label="${esc(nome(i))}. ${ETICHETTA[s]}."><svg viewBox="0 0 24 24" aria-hidden="true">${CATALOGO[i]?.[1] ?? GENERICA}</svg></button>`).join('');
  $('tip').textContent = 'Ogni icona è un dato. Toccane una per sapere quale.';
  $('key').innerHTML = [['si', p.si.length, 'c\'è', 'ci sono'], ['manca', p.manca.length, 'manca', 'mancano'], ['boh', p.boh.length, 'non lo sappiamo', 'non lo sappiamo']].map(([s, n, uno, molti]) => `<span><i class="${s}"></i>${n} ${n === 1 ? uno : molti}</span>`).join('');
  $('lack').innerHTML = `<div><h3>Mancano: ${p.manca.length}</h3>${p.manca.length ? `<p>Li abbiamo cercati e non ci sono.</p>${lista(p.manca)}<p class="act">Il comune può pubblicarli. Quelli obbligatori per legge <a href="https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2013-03-14;33~art5">chiunque può chiederli</a>, gratis e senza dare un motivo.</p>` : '<p>Nessuna mancanza certa.</p>'}</div>
<div><h3>Non lo sappiamo: ${p.boh.length}</h3><p>${esc(motivo(f))} Non trovarli qui non vuol dire che il comune non li abbia pubblicati.</p>${lista(p.boh)}${sito ? `<p class="act"><a href="${sito}">Prova ad aprire tu il sito del comune</a></p>` : ''}</div>`;
  $('calc').textContent = `Cerchiamo ${p.totale} dati. Per ${f.name} ne troviamo ${p.si.length}: ${p.si.length} su ${p.totale} fa ${p.voto} su 100. Ogni dato pesa uguale.`;
  $('fuori').textContent = p.fuori.length ? `Non contano i dati per cui qui forse non c'è nulla da pubblicare: ${p.fuori.map(nome).join(', ')}.` : '';
  $('dettagli').href = `https://italian-open-data.github.io/italian-open-data/municipalities/${f.istat}.html`;
  const u = f.reading?.last_attempt?.slice(0, 10).split('-').reverse().join('/');
  $('letto').textContent = u ? `Ultima lettura del sito del comune: ${u}.` : '';
}
const indica = e => { const b = e.target.closest('button'); if (!b) return; for (const o of $('wall').children) o.classList.toggle('on', o === b); $('tip').textContent = b.dataset.t; };
for (const e of ['pointerover', 'focusin', 'click']) $('wall').addEventListener(e, indica);

let giro;
function vista(v) { document.body.dataset.vista = v; }
async function apri() {
  giro?.abort(); giro = new AbortController();
  const s = giro.signal, i = location.hash.slice(1);
  if (!/^\d{6}$/.test(i)) { document.title = 'La pagina del comune'; vista('inizio'); return; }
  vista('attesa'); $('avviso').textContent = 'Chiedo i dati alle fonti…';
  try {
    const k = cruscotto(i, s), f = await comune(i, s);
    if (s.aborted) return;
    if (!f) { vista('errore'); $('avviso').textContent = 'Non conosciamo questo comune. Cercalo per nome qui sopra.'; return; }
    f.name = bello(f.name); disegna(f); disegnaRisposte(f); $('stato').textContent = 'Arrivano i numeri di Cruscotto Italia…'; vista('comune'); scrollTo(0, 0);
    const d = await k;
    if (s.aborted) return;
    $('stato').textContent = d ? '' : 'Cruscotto Italia ora non risponde: per alcune domande c\'è solo il link.';
    disegnaRisposte(f, d);
  } catch (e) {
    if (s.aborted) return;
    vista('errore'); $('avviso').textContent = 'I dati non sono arrivati. Controlla la connessione e ricarica la pagina.';
  }
}

// la coccarda: pieghe, cerchio bianco e due nastri
{
  const P = 28, w = Math.PI / P, pt = (r, a) => `${(100 + r * Math.cos(a)).toFixed(1)},${(99 + r * Math.sin(a)).toFixed(1)}`;
  let g = '';
  for (let i = 0; i < P; i++) { const a = 2 * i * w; g += `<path d="M${pt(66, a - w)}L${pt(92, a - w)}L${pt(98, a)}L${pt(66, a)}Z" fill="#1763c6"/><path d="M${pt(66, a)}L${pt(98, a)}L${pt(92, a + w)}L${pt(66, a + w)}Z" fill="#083a7d"/>`; }
  $('ros').innerHTML = `<path d="M62 150L38 238L62 226L78 246L104 160Z" fill="#083a7d"/><path d="M138 150L162 238L138 226L122 246L96 160Z" fill="#0b4da2"/>${g}<circle cx="100" cy="99" r="70" fill="#ffd23f"/><circle cx="100" cy="99" r="63" fill="#fff"/>`;
}
addEventListener('hashchange', apri);
apri();
