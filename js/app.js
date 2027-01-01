import { CATALOG, GENERIC } from './catalog.js';
import { answers, score, siteReason, tidyName } from './answers.js';

const INDEX = 'https://italian-open-data.github.io/italian-open-data/data/municipalities/';
const DASHBOARD = 'https://cruscotto-italia.dati.gov.it/data/dashboard/';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const url = u => /^https?:\/\//i.test(u ?? '') ? esc(u) : '';
const nameOf = id => CATALOG[id]?.[0] ?? id;
const LABEL = { found: 'C\'è', missing: 'Manca: cercato e non trovato', unknown: 'Non lo sappiamo', maybe_none: 'Forse qui non c\'è nulla da pubblicare' };

// ---- search
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let municipalities, matches = [], chosen = -1;
const loadList = () => municipalities ??= fetch('data/municipalities.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(l => l.map(([i, n, p]) => ({ i, n: tidyName(n), p, c: plain(n) }))).catch(e => { municipalities = undefined; throw e; });
async function suggest() {
  const q = plain($('query').value);
  let l = [];
  try { if (q) l = await loadList(); } catch { $('msg').textContent = 'L\'elenco dei comuni non si è caricato. Riprova tra poco.'; return; }
  if (q !== plain($('query').value)) return;
  const rank = c => c.c === q ? 0 : c.c.startsWith(q) ? 1 : ` ${c.c}`.includes(` ${q}`) ? 2 : 9;
  matches = q ? l.map(c => [rank(c), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1]) : [];
  chosen = -1; renderList();
  $('msg').textContent = q && !matches.length ? 'Nessun comune con questo nome.' : '';
}
function renderList() {
  const u = $('suggestions');
  u.innerHTML = matches.map((c, i) => `<li id="o${i}" role="option" aria-selected="${i === chosen}" data-i="${c.i}">${esc(c.n)} <span>${esc(c.p)}</span></li>`).join('');
  u.hidden = !matches.length;
  $('query').setAttribute('aria-expanded', String(!!matches.length));
  if (chosen >= 0) $('query').setAttribute('aria-activedescendant', `o${chosen}`); else $('query').removeAttribute('aria-activedescendant');
}
function closeList() { matches = []; chosen = -1; renderList(); }
function goTo(i) { closeList(); $('query').value = ''; $('query').blur(); if (location.hash === `#${i}`) loadFromHash(); else location.hash = i; }
$('query').addEventListener('input', suggest);
$('query').addEventListener('focus', () => loadList().catch(() => {}));
$('query').addEventListener('keydown', e => {
  if (e.key === 'Escape') return closeList();
  if (!matches.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  chosen = (chosen + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
  renderList();
});
$('suggestions').addEventListener('pointerdown', e => { const l = e.target.closest('li'); if (l) { e.preventDefault(); goTo(l.dataset.i); } });
$('search').addEventListener('submit', async e => {
  e.preventDefault();
  if (chosen < 0) await suggest();
  const c = matches[Math.max(chosen, 0)];
  if (c) goTo(c.i);
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#cerca')) closeList(); });

// ---- the data, asked of the sources when the page opens
async function municipalityFile(i, signal) {
  const r = await fetch(`${INDEX}${i}.json.gz`, { signal: signal });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
async function dashboard(i, signal) {
  try {
    const r = await fetch(`${DASHBOARD}${i}.json`, { signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : signal });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// ---- the page
const card = r => `<div class="${{ missing: 'is-missing', unknown: 'is-unknown' }[r.s] ?? ''}"><p class="q">${esc(r.q)}</p><p class="a">${esc(r.a)}</p>${r.d ? `<p class="d">${esc(r.d)}</p>` : ''}${r.links?.length ? `<p class="d links">${r.links.map(l => url(l.u) ? `<a href="${url(l.u)}">${esc(l.text)}</a>` : esc(l.text)).join(' ')}</p>` : ''}${r.f ? `<p class="f">${r.s ? '' : 'Fonte: '}${url(r.u) ? `<a href="${url(r.u)}">${esc(r.f)}</a>` : esc(r.f)}</p>` : ''}</div>`;
const renderAnswers = (f, k) => { $('qa').innerHTML = answers(f, k).map(([t, l]) => `<section class="group"><h3>${esc(t)}</h3><div class="qa">${l.map(card).join('')}</div></section>`).join(''); };
const list = l => `<ul>${l.map(i => `<li>${esc(nameOf(i))}</li>`).join('')}</ul>`;

function render(f) {
  const p = score(f), site = url(f.transparency_section) || url(f.website);
  document.title = `${f.name}: i dati del comune`;
  $('name').textContent = f.name;
  $('where').textContent = [f.province, f.region].filter(Boolean).join(', ');
  $('score').textContent = p.score;
  $('why').textContent = siteReason(f);
  const wall = [...p.found.map(i => [i, 'found']), ...p.missing.map(i => [i, 'missing']), ...p.unknown.map(i => [i, 'unknown'])];
  $('wall').innerHTML = wall.map(([i, s]) => `<button type="button" class="${s}" data-t="${esc(nameOf(i))}. ${LABEL[s]}." aria-label="${esc(nameOf(i))}. ${LABEL[s]}."><svg viewBox="0 0 24 24" aria-hidden="true">${CATALOG[i]?.[1] ?? GENERIC}</svg></button>`).join('');
  $('tip').textContent = 'Ogni icona è un dato. Toccane una per sapere quale.';
  $('key').innerHTML = [['found', p.found.length, 'c\'è', 'ci sono'], ['missing', p.missing.length, 'manca', 'mancano'], ['unknown', p.unknown.length, 'non lo sappiamo', 'non lo sappiamo']].map(([s, n, one, many]) => `<span><i class="${s}"></i>${n} ${n === 1 ? one : many}</span>`).join('');
  $('lack').innerHTML = `<div><h3>Mancano: ${p.missing.length}</h3>${p.missing.length ? `<p>Li abbiamo cercati e non ci sono.</p>${list(p.missing)}<p class="act">Il comune può pubblicarli. Quelli obbligatori per legge <a href="https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2013-03-14;33~art5">chiunque può chiederli</a>, gratis e senza dare un motivo.</p>` : '<p>Nessuna mancanza certa.</p>'}</div>
<div><h3>Non lo sappiamo: ${p.unknown.length}</h3><p>${esc(siteReason(f))} Non trovarli qui non vuol dire che il comune non li abbia pubblicati.</p>${list(p.unknown)}${site ? `<p class="act"><a href="${site}">Prova ad aprire tu il sito del comune</a></p>` : ''}</div>`;
  $('calc').textContent = `Cerchiamo ${p.total} dati. Per ${f.name} ne troviamo ${p.found.length}: ${p.found.length} su ${p.total} fa ${p.score} su 100. Ogni dato pesa uguale.`;
  $('not-counted').textContent = p.maybe_none.length ? `Non contano i dati per cui qui forse non c'è nulla da pubblicare: ${p.maybe_none.map(nameOf).join(', ')}.` : '';
  $('game').href = `https://italian-open-data.github.io/comuni-in-pixel/#${f.istat}`;
  $('details').href = `https://italian-open-data.github.io/italian-open-data/municipalities/${f.istat}.html`;
  const u = f.reading?.last_attempt?.slice(0, 10).split('-').reverse().join('/');
  $('last-read').textContent = u ? `Ultima lettura del sito del comune: ${u}.` : '';
}
const point = e => { const b = e.target.closest('button'); if (!b) return; for (const o of $('wall').children) o.classList.toggle('on', o === b); $('tip').textContent = b.dataset.t; };
for (const e of ['pointerover', 'focusin', 'click']) $('wall').addEventListener(e, point);

let request;
function setView(v) { document.body.dataset.view = v; }
async function loadFromHash() {
  request?.abort(); request = new AbortController();
  const s = request.signal, i = location.hash.slice(1);
  if (!/^\d{6}$/.test(i)) { document.title = 'La pagina del comune'; setView('home'); return; }
  setView('waiting'); $('notice').textContent = 'Chiedo i dati alle fonti…';
  try {
    const k = dashboard(i, s), f = await municipalityFile(i, s);
    if (s.aborted) return;
    if (!f) { setView('error'); $('notice').textContent = 'Non conosciamo questo comune. Cercalo per nome qui sopra.'; return; }
    f.name = tidyName(f.name); render(f); renderAnswers(f); $('progress').textContent = 'Arrivano i numeri di Cruscotto Italia…'; setView('municipality'); scrollTo(0, 0);
    const d = await k;
    if (s.aborted) return;
    $('progress').textContent = d ? '' : 'Cruscotto Italia ora non risponde: per alcune domande c\'è solo il link.';
    renderAnswers(f, d);
  } catch (e) {
    if (s.aborted) return;
    setView('error'); $('notice').textContent = 'I dati non sono arrivati. Controlla la connessione e ricarica la pagina.';
  }
}

// the rosette: pleats, white circle and two ribbons
{
  const P = 28, w = Math.PI / P, pt = (r, a) => `${(100 + r * Math.cos(a)).toFixed(1)},${(99 + r * Math.sin(a)).toFixed(1)}`;
  let g = '';
  for (let i = 0; i < P; i++) { const a = 2 * i * w; g += `<path d="M${pt(66, a - w)}L${pt(92, a - w)}L${pt(98, a)}L${pt(66, a)}Z" fill="#1763c6"/><path d="M${pt(66, a)}L${pt(98, a)}L${pt(92, a + w)}L${pt(66, a + w)}Z" fill="#083a7d"/>`; }
  $('rosette').innerHTML = `<path d="M62 150L38 238L62 226L78 246L104 160Z" fill="#083a7d"/><path d="M138 150L162 238L138 226L122 246L96 160Z" fill="#0b4da2"/>${g}<circle cx="100" cy="99" r="70" fill="#ffd23f"/><circle cx="100" cy="99" r="63" fill="#fff"/>`;
}
addEventListener('hashchange', loadFromHash);
loadFromHash();
