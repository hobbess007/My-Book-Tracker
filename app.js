import * as store from './store.js';
import * as look from './lookup.js';
import * as scan from './scan.js';
import * as sync from './sync.js';

const $ = s => document.querySelector(s);
const main = $('#main'), side = $('#side'), nav = $('#nav'), dlg = $('#dlg'), toastEl = $('#toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wide = matchMedia('(min-width: 900px)');
const FORMATS = { physical: ['Paperback', 'Hardcover', 'Other'], digital: ['Kindle', 'Audiobook', 'Other ebook'] };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------- dates (kept as 2026, 2026-12 or 2026-12-25, always local) ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const plusMonths = n => { const d = new Date(), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
const show = s => {
  if (!s) return 'Date not known';
  const [y, m, d] = s.split('-');
  return d ? `${MONTHS[m - 1].slice(0, 3)} ${+d}, ${y}` : m ? `${MONTHS[m - 1]} ${y}` : y;
};
const lastRead = b => [...(b.reads || [])].sort().pop();
const late = d => d && d < today();

// ---------- pieces ----------
const COLORS = [['#7b2d43', '#f7dfcc'], ['#23404f', '#f0d489'], ['#c9d3b8', '#2a3a2b'], ['#d98f4e', '#2b1d12'], ['#39335a', '#e0daf5'], ['#e6b8b0', '#5b1f2a'], ['#1f5a52', '#f1e4c3'], ['#dcb253', '#3b2a10']];
const cover = (b, big = '') => {
  const [bg, fg] = COLORS[[...b.title].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % COLORS.length];
  const img = /^https:/.test(b.cover || '') ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : '';
  return `<span class="cover ${big}" style="background:${bg};color:${fg}" aria-hidden="true"><b>${esc(b.title)}</b><small>${esc((b.author || '').split(',')[0])}</small>${img}</span>`;
};
// A cover picture that is missing or offline gives way to the drawn cover under it.
document.addEventListener('error', e => { if (e.target.matches?.('.cover img')) e.target.remove(); }, true);

const status = b => b.list === 'borrowed' ? `From ${b.from.who}` : b.loan ? `Loaned to ${b.loan.to}` : b.kind === 'digital' ? b.fmt : 'At home';
const tile = (b, ser) => `<a class="tile" href="#book-${b.id}" ${route.id === b.id ? 'aria-current="true"' : ''}>${cover(b)}<span class="name">${esc(b.title)}</span>${ser && b.series ? `<span class="st ser">${esc(inSeries(b))}</span>` : ''}<span class="st ${b.loan ? 'out' : ''}">${esc(status(b))}</span></a>`;
const line = (b, note, warn) => `<a class="line" href="#book-${b.id}">${cover(b)}<span><b>${esc(b.title)}</b><span>${esc(b.author)}</span><span class="${warn ? 'warn' : 'soft'}">${esc(note)}</span></span></a>`;
const seg = (name, opts, val) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-a="${name}" data-v="${esc(v)}" aria-pressed="${v === val}">${esc(t)}</button>`).join('')}</div>`;
const options = (list, val) => list.map(x => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('');
const datalist = (id, items) => `<datalist id="${id}">${[...new Set(items.filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
const places = () => store.all().filter(b => b.list === 'own').map(b => b.place);
const people = () => store.all().flatMap(b => [b.loan?.to, b.from?.who]);

const monthYear = (m, y) => `<div class="two"><label class="f">Month<select id="d-m"><option value="">Not sure</option>${MONTHS.map((t, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}" ${v === m ? 'selected' : ''}>${t}</option>`; }).join('')}</select></label><label class="f">Year<select id="d-y"><option value="">Not sure</option>${Array.from({ length: 70 }, (_, i) => String(new Date().getFullYear() - i)).map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>`;
const when = () => (val('d-y') && val('d-m') ? `${val('d-y')}-${val('d-m')}` : val('d-y'));
const inSeries = b => (b.series ? `${b.series}${b.num ? `, book ${b.num}` : ''}` : '');
const sameSeries = (a, b) => !!a.series && store.fold(a.series) === store.fold(b.series);
const byNum = (a, b) => (parseFloat(a.num) || 1e6) - (parseFloat(b.num) || 1e6) || a.title.localeCompare(b.title);
const seriesFields = (id, b) => `<div class="two series"><label class="f">Series (if any)<input id="${id}series" list="all-series" value="${esc(b.series)}" autocomplete="off"></label><label class="f">Book number<input id="${id}num" inputmode="decimal" value="${esc(b.num)}" autocomplete="off"></label></div>${datalist('all-series', store.all().map(x => x.series))}`;
const extras = b => [b.special && 'Special edition', b.signed && 'Signed'].filter(Boolean);

let toastTimer;
function toast(text, undo) {
  toastEl.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Undo</button>' : ''}`;
  toastEl.className = 'on';
  if (undo) toastEl.querySelector('button').onclick = () => { toastEl.className = ''; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.className = ''; }, undo ? 7000 : 3500);
}
function keep(b) {
  try { return store.save(b); } catch { toast('This could not be saved. The device may be out of space.'); return null; }
}

// ---------- pages ----------
let route = { page: 'library' }, q = '', filter = 'all', only = '', pick = null;
const TABS = [['library', 'Library'], ['loans', 'Loans'], ['wishlist', 'Wishlist'], ['next', 'Next read']];

function readRoute() {
  const h = location.hash.slice(1) || 'library';
  route = h.startsWith('book-') ? { page: 'book', id: h.slice(5) } : { page: ['loans', 'wishlist', 'next', 'add', 'settings'].includes(h) ? h : 'library' };
}
let under = 'library';
function render(top) {
  // Turning the phone redraws the page, so keep what was typed for the new book.
  if (add.found && main.querySelector('[data-a=addit]')) grab();
  if (route.page !== 'add') { scan.stop(); add.live = false; }
  if (route.page !== 'book') under = route.page;
  const split = wide.matches && route.page === 'book';
  const page = split ? (under === 'add' ? 'library' : under) : route.page;
  const lates = store.all().filter(b => late(b.loan?.due) || (b.list === 'borrowed' && late(b.from.due))).length;
  nav.innerHTML = TABS.map(([id, t]) => `<a href="#${id}" ${page === id ? 'aria-current="page"' : ''}>${t}${id === 'loans' && lates ? `<i aria-label="${lates} overdue">${lates}</i>` : ''}</a>`).join('') + '<a class="plus" href="#add">Add a book</a>';
  document.body.dataset.page = page;
  document.body.classList.toggle('split', split);
  main.innerHTML = page === 'book' ? bookPage(route.id) : PAGES[page]();
  side.innerHTML = split ? bookPage(route.id, true) : '';
  if (page === 'library') grid();
  if (page === 'add') addReady();
  if (top) { if (!split) scrollTo(0, 0); side.scrollTop = 0; }
}

const head = (t, extra = '') => `<header><h1>${t}</h1>${extra}</header>`;
function syncPart() {
  const s = sync.state;
    const words = { connecting: 'Connecting', saving: 'Saving changes', saved: 'Everything is shared', refused: 'The shared copy refused this account. The database rules may not be published yet. Changes are safe on this device.', error: 'Can’t reach the shared copy right now. Changes are safe on this device and will be sent later.' };
    return '<h2>Phone and tablet</h2>'
      + (!sync.ready ? '<p>Sharing between devices isn’t set up yet, so the books are only on this device.</p>'
        : s.user ? `<p>Signed in as <b>${esc(s.user.email || s.user.name)}</b>.</p><p class="soft">${words[s.status] || ''}</p><button class="btn line-btn" data-a="signout">Sign out on this device</button>`
          : '<p>Sign in with the same Google account on each device and they’ll show the same books.</p><button class="btn" data-a="signin">Sign in with Google</button>');
}
const PAGES = {
  library() {
    const own = store.all().filter(b => b.list === 'own'), gear = '<a class="quiet" href="#settings">Settings</a>';
    if (!own.length) return head('My library', gear) + `<div class="empty"><h2>Start with one shelf</h2><p>Scan the barcode on the back of each book and it fills in the title, author and cover.</p><a class="btn" href="#add">Add the first book</a></div>`;
    const rooms = [...new Set(places().filter(Boolean))].sort(), sort = store.pref('sort') || 'title', room = rooms.includes(store.pref('room')) ? store.pref('room') : '';
    const dues = store.all().filter(b => late(b.loan?.due));
    return head('My library', gear)
      + (dues.length ? `<a class="slip note" href="#loans">${dues.length === 1 ? `<b>${esc(dues[0].title)}</b> has been with ${esc(dues[0].loan.to)} since ${show(dues[0].loan.since)}.` : `<b>${dues.length} loaned books</b> are past their return date.`}</a>` : '')
      + `<input id="q" type="search" placeholder="Search ${own.length} book${own.length === 1 ? '' : 's'}" aria-label="Search the library" value="${esc(q)}">`
      + seg('filter', [['all', 'All'], ['home', 'At home'], ['out', 'Loaned'], ['digital', 'Digital']], filter)
      + `<div class="sort"><select id="sort" aria-label="Sort by">${[['title', 'By title'], ['author', 'By author'], ['added', 'Newest first'], ['read', 'Last read first'], ['series', 'By series']].map(([v, t]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      + (rooms.length ? `<select id="room" aria-label="Shelf"><option value="">Every shelf</option>${options(rooms, room)}</select>` : '')
      + `<select id="only" aria-label="Show only">${[['', 'Read or not'], ['unread', 'Not read'], ['read', 'Read'], ['special', 'Special editions'], ['signed', 'Signed']].map(([v, t]) => `<option value="${v}" ${v === only ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div id="grid"></div>`;
  },
  loans() {
    const out = store.all().filter(b => b.loan), inn = store.all().filter(b => b.list === 'borrowed'), back = store.all().filter(b => b.list === 'returned');
    const by = f => (a, b) => (f(a) || '9').localeCompare(f(b) || '9');
    const when = x => (late(x.due) ? `Was due ${show(x.due)}` : x.due ? `Due ${show(x.due)}` : `Since ${show(x.since)}`);
    return head('Loans') + '<h2>Out on loan</h2>'
      + (out.length ? out.sort(by(b => b.loan.due)).map(b => line(b, `${b.loan.to}. ${when(b.loan)}`, late(b.loan.due))).join('') : '<p class="soft">Every book is home. To loan one out, open it and tap “Loan it out”.</p>')
      + '<h2>Borrowed from others</h2>'
      + (inn.length ? inn.sort(by(b => b.from.due)).map(b => line(b, `From ${b.from.who}. ${when(b.from)}`, late(b.from.due))).join('') : '<p class="soft">Nothing borrowed. When you add a book, choose “Borrowed” to track it here.</p>')
      + (back.length ? `<details><summary>Given back (${back.length})</summary>${back.map(b => line(b, `Was from ${b.from.who}`)).join('')}</details>` : '');
  },
  wishlist() {
    const w = store.all().filter(b => b.list === 'wish').sort((a, b) => b.added - a.added);
    return head('Wishlist') + (w.length ? w.map(b => line(b, b.note || `Added ${show(iso(new Date(b.added)))}`)).join('') : '<div class="empty"><h2>Nothing wished for yet</h2><p>Add a book and choose “Wishlist”. When you buy it, one tap moves it to the library.</p><a class="btn" href="#add">Add a book</a></div>');
  },
  next() {
    const pool = nextPool();
    if (!pool.length) return head('Next read') + '<div class="empty"><h2>Nothing to pick from yet</h2><p>Books you have at home and haven’t read in the past year will show up here.</p></div>';
    if (!pool.some(b => b.id === pick)) pick = choose(pool);
    const b = store.get(pick), r = lastRead(b);
    return head('Next read') + `<div class="pick">${cover(b, 'big')}<h2>${esc(b.title)}</h2><p>${esc(b.author)}</p><p class="soft">${b.reads?.length ? (r ? `You last read it in ${show(r.slice(0, 7))}.` : 'You read it a while ago.') : 'You haven’t marked this one as read.'} ${b.kind === 'digital' ? esc(b.fmt) : b.place ? 'Look on: ' + esc(b.place) : 'It’s at home'}.</p><a class="btn" href="#book-${b.id}">Open this book</a>${pool.length > 1 ? '<button class="btn line-btn" data-a="another">Pick another</button>' : ''}</div>`;
  },
  add: () => addPage(),
  settings() {
    return head('Settings', '<a class="quiet" href="#library">Library</a>') + `<section id="sync">${syncPart()}</section>`
      + '<h2>Backup</h2><p>Save a file with every book in it. Keep it somewhere safe, like Google Drive.</p><button class="btn line-btn" data-a="backup">Save a backup file</button><label class="btn line-btn">Load a backup file<input id="restore" type="file" accept=".json,application/json" hidden></label>'
      + `<h2>Series</h2><p>Look up the series for books that don’t have one yet. Keep the app open while it checks.</p><button class="btn line-btn" data-a="fill" ${filling ? 'disabled' : ''}>${filling || 'Find series for my books'}</button>`
      + '<p class="soft credit">Book details come from Open Library.</p>';
  },
};

function grid() {
  const box = $('#grid'); if (!box) return;
  const words = store.fold(q).split(/\s+/).filter(Boolean), room = $('#room')?.value || '', sort = store.pref('sort') || 'title';
  const t = b => store.fold(b.title).replace(/^(the|a|an) /, ''), ln = b => store.fold((b.author || '').split(',')[0]).split(' ').pop();
  const by = { title: (a, b) => t(a).localeCompare(t(b)), author: (a, b) => ln(a).localeCompare(ln(b)) || t(a).localeCompare(t(b)), added: (a, b) => b.added - a.added, read: (a, b) => (lastRead(b) || '').localeCompare(lastRead(a) || '') || t(a).localeCompare(t(b)), series: (a, b) => !a.series - !b.series || t({ title: a.series || '' }).localeCompare(t({ title: b.series || '' })) || (a.series ? byNum(a, b) : t(a).localeCompare(t(b))) }[sort];
  const list = store.all().filter(b => b.list === 'own' && (!room || b.place === room) && (!only || (only === 'unread' ? !b.reads?.length : only === 'read' ? b.reads?.length : b[only]))
    && (filter === 'all' || (filter === 'out' ? b.loan : filter === 'digital' ? b.kind === 'digital' : b.kind === 'physical' && !b.loan))
    && words.every(w => store.fold([b.title, b.author, b.isbn, b.loan?.to, b.note, b.series, ...extras(b)].join(' ')).includes(w))).sort(by);
  box.innerHTML = list.length ? list.map(b => tile(b, sort === 'series')).join('') : `<p class="soft none">${q ? `No books match “${esc(q)}”.` : 'No books here.'}</p>`;
}

function nextPool() {
  const y = new Date(); y.setFullYear(y.getFullYear() - 1);
  return store.all().filter(b => (b.list === 'own' || b.list === 'borrowed') && !b.loan && !((lastRead(b) || '') > iso(y)));
}
// Unread books and the ones read longest ago come up most often.
function choose(pool, not) {
  const list = pool.filter(b => b.id !== not).sort((a, b) => (a.reads?.length ? lastRead(a) || '1' : '0').localeCompare(b.reads?.length ? lastRead(b) || '1' : '0'));
  return list[Math.floor(Math.random() ** 2 * list.length)]?.id;
}

// The other books she has in the series, and any numbers missing in between.
function seriesList(b) {
  const set = store.all().filter(x => sameSeries(x, b) && x.list !== 'returned').sort(byNum);
  if (!b.series || (set.length < 2 && !(b.num > 1))) return '';
  const have = new Set(set.filter(x => x.list !== 'wish').map(x => +x.num)), gaps = [];
  for (let i = 1; i < Math.min(Math.max(0, ...have), 100); i++) if (!have.has(i)) gaps.push(i);
  return `<h2 class="serh">${esc(b.series)}</h2>${gaps.length ? `<p class="warn">Not in your library: book ${gaps.join(', ')}</p>` : ''}`
    + set.filter(x => x.id !== b.id).map(x => line(x, `${x.num ? `Book ${x.num}. ` : ''}${x.list === 'wish' ? 'On your wishlist' : status(x)}`)).join('');
}

function bookPage(id, panel) {
  const b = store.get(id);
  if (!b) return `<header><a class="quiet" href="#library">Library</a></header><p>This book isn’t in the library any more.</p>`;
  const reads = (b.reads || []).map((d, i) => [d, i]).sort((x, y) => y[0].localeCompare(x[0]));
  const slip = (title, rows, btn) => `<section class="slip"><h2>${title}</h2><dl>${rows.filter(r => r[1]).map(([k, v, w]) => `<div><dt>${k}</dt><dd class="${w ? 'warn' : ''}">${esc(v)}</dd></div>`).join('')}</dl></section>${btn}`;
  return `<header><a class="quiet" href="#${under}">${panel ? 'Close' : '‹ ' + (TABS.find(t => t[0] === under)?.[1] || 'Library')}</a><button class="quiet" data-a="edit">Edit</button></header>
  <div class="top">${cover(b, 'big')}<div><h1>${esc(b.title)}</h1><p>${esc(b.author)}</p>${b.series ? `<p class="ser">${esc(inSeries(b))}</p>` : ''}<p class="soft">${[b.fmt, ...extras(b), b.kind === 'physical' && b.list === 'own' ? b.place : '', b.year && `Published ${b.year}`].filter(Boolean).map(esc).join('<br>')}</p></div></div>`
  + (b.list === 'wish' ? '<p class="tag">On your wishlist</p><button class="btn" data-a="bought">I have it now</button>' : '')
  + (b.list === 'returned' ? `<p class="tag">Given back to ${esc(b.from.who)}</p>` : '')
  + (b.list === 'borrowed' ? slip('Borrowed', [['From', b.from.who], ['Since', show(b.from.since)], ['Return by', b.from.due && show(b.from.due), late(b.from.due)]], '<button class="btn" data-a="gaveback">I gave it back</button>') : '')
  + (b.loan ? slip('Loaned', [['To', b.loan.to], ['Since', show(b.loan.since)], ['Due back', b.loan.due && show(b.loan.due), late(b.loan.due)]], '<button class="btn" data-a="returned">Mark as returned</button>')
    : b.list === 'own' && b.kind === 'physical' ? '<button class="btn" data-a="loan">Loan it out</button>' : '')
  + (b.list === 'wish' ? '' : `<dl class="facts"><div><dt>Last read</dt><dd>${reads.length ? show(reads[0][0]) : 'Not yet'}</dd></div>
    <div><dt>Times read</dt><dd>${reads.length}</dd></div>
    <div><dt>My rating</dt><dd class="stars">${[1, 2, 3, 4, 5].map(n => `<button data-a="rate" data-v="${n}" aria-label="${n} of 5" aria-pressed="${n <= (b.rating || 0)}">★</button>`).join('')}</dd></div></dl>
    <button class="btn line-btn" data-a="read">${reads.length ? 'I read it again' : 'I read it'}</button>`)
  + `<label class="f">Notes<textarea id="note" data-id="${b.id}" rows="3" placeholder="Anything worth remembering">${esc(b.note)}</textarea></label>`
  + seriesList(b)
  + (reads.length ? `<details><summary>Every time I read it</summary><ul>${reads.map(([d, i]) => `<li>${show(d)}<button class="quiet" data-a="unread" data-v="${i}">Remove</button></li>`).join('')}</ul></details>` : '')
  + '<button class="quiet del" data-a="delete">Remove this book</button>';
}

// ---------- adding ----------
const add = { mode: 'scan', found: null, results: null, msg: '', busy: false, live: false, q: '' };
let asking = null;
const dupText = b => ({ own: `You already own this${b.kind === 'digital' ? ` on ${b.fmt}` : `: ${[b.fmt, ...extras(b).map(x => x.toLowerCase()), b.loan ? `loaned to ${b.loan.to}` : b.place].filter(Boolean).join(', ')}`}.`, wish: 'This is on your wishlist.', borrowed: `You’re borrowing this from ${b.from?.who}.` })[b.list];

const others = f => { const n = store.all().filter(b => sameSeries(b, f) && b.list === 'own').length; return n ? ` You have ${n} other${n === 1 ? '' : 's'} in this series.` : ''; };
function addPage() {
  const f = add.found, d = f && store.matches(f), owned = d?.some(b => b.list === 'own');
  let body = '';
  if (f) {
    const L = f.list, K = f.kind;
    body = `<div class="found">${cover(f)}<div><h2>${esc(f.title)}</h2><p>${esc(f.author)}</p>${d.map(b => `<p class="warn">${esc(dupText(b))}</p>`).join('') || `<p class="good">You don’t have this one.${others(f)}</p>`}</div></div>`
      + seg('list', [['own', 'I own it'], ['wish', 'Wishlist'], ['borrowed', 'Borrowed']], L)
      + (L === 'wish' ? '' : seg('kind', [['physical', 'Physical'], ['digital', 'Digital']], K)
        + seg('fmt', FORMATS[K].map(x => [x, x]), f.fmt)
        + (L === 'own' && K === 'physical' ? `<div class="seg" role="group" aria-label="Edition">${[['special', 'Special edition'], ['signed', 'Signed']].map(([k, t]) => `<button data-a="flag" data-v="${k}" aria-pressed="${!!f[k]}">${f[k] ? '✓ ' : ''}${t}</button>`).join('')}</div>` : '')
        + '<p class="ask">Have you read it?</p>' + seg('isread', [['no', 'Not yet'], ['yes', 'Yes']], f.read)
        + (f.read === 'yes' ? '<p class="soft">When did you last read it? A guess is fine.</p>' + monthYear(f.m, f.y) : '')
        + (L === 'borrowed' ? `<label class="f">From<input id="who" list="people" value="${esc(f.who)}" autocomplete="off"></label>` : K === 'physical' ? `<label class="f">Room or shelf<input id="place" list="rooms" value="${esc(f.place)}" autocomplete="off"></label>` : '')
        + (L === 'borrowed' ? `<label class="f">Return by (optional)<input id="due" type="date" value="${esc(f.due)}"></label>` : ''))
      + seriesFields('', f) + datalist('rooms', places()) + datalist('people', people())
      + `<button class="btn" data-a="addit">${L === 'wish' ? 'Add to wishlist' : L === 'borrowed' ? 'Add borrowed book' : owned ? 'Add this copy too' : 'Add to library'}</button><button class="btn line-btn" data-a="skip">${add.mode === 'scan' || add.back ? 'Skip and keep scanning' : 'Go back'}</button>`;
  } else if (add.mode === 'scan') {
    body = `<div class="cam"><video id="cam" playsinline muted></video><u></u>${add.live ? '' : '<button class="btn" data-a="camera">Turn on the camera</button>'}</div><p class="soft">${add.busy ? 'Got it. Looking up the book…' : 'Hold the phone about 8 inches from the barcode on the back cover. If it looks blurry, tap the picture to refocus.'}</p>`;
  } else if (add.mode === 'hand') {
    body = `<form id="hand"><label class="f">Title<input id="h-title" required value="${esc(add.q)}"></label><label class="f">Author<input id="h-author"></label><label class="f">ISBN (optional)<input id="h-isbn" inputmode="numeric" value="${esc(add.isbn)}"></label><button class="btn">Continue</button></form>`;
  } else {
    const t = add.mode === 'title';
    body = `<form id="find"><label class="f">${t ? 'Title, author, or both' : 'The number by the barcode'}<input id="find-q" type="${t ? 'search' : 'text'}" ${t ? '' : 'inputmode="text" autocomplete="off"'} value="${esc(add.q)}" required></label><button class="btn" ${add.busy ? 'disabled' : ''}>${add.busy ? 'Looking…' : 'Find it'}</button></form>`
      + (add.results || []).map((r, i) => `<button class="line" data-a="choose" data-v="${i}">${cover(r)}<span><b>${esc(r.title)}</b><span>${esc(r.author)}${r.year ? `, ${esc(r.year)}` : ''}</span>${r.series ? `<span class="soft">${esc(inSeries(r))}</span>` : ''}${store.matches(r).slice(0, 1).map(b => `<span class="warn">${esc(dupText(b))}</span>`).join('')}</span></button>`).join('');
  }
  return head('Add a book', '<a class="quiet" href="#library">Done</a>')
    + (f ? '' : seg('mode', [['scan', 'Scan'], ['title', 'Title'], ['isbn', 'ISBN'], ['hand', 'By hand']], add.mode))
    + (add.msg ? `<p class="slip note">${esc(add.msg)}</p>` : '') + body;
}
const redraw = () => { if (route.page === 'add') render(); };
function addReady() {
  if (add.mode === 'scan' && !add.found && add.live && !add.busy) camera();
  else scan.stop();
}
async function camera() {
  try {
    const box = $('.cam'), got = await scan.start($('#cam'), code => {
      if (!code) { add.msg = 'That looks like the store’s barcode. Try the one that starts with 978, or type the ISBN instead.'; return redraw(); }
      navigator.vibrate?.(60); add.last = code; isbnLookup(code);
    }, add.last, store.pref('camera'));
    if (got && box.isConnected) {
      add.cams = got;
      box.insertAdjacentHTML('beforeend', `<span class="tools">${got.torch ? '<button data-a="torch" aria-pressed="false">Light</button>' : ''}${got.cams.length > 1 ? '<button data-a="lens">Switch camera</button>' : ''}</span>`);
    }
  } catch (e) {
    add.live = false;
    add.msg = e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in the browser’s site settings, or type the ISBN instead.' : 'The camera didn’t start. You can type the ISBN instead.';
    redraw();
  }
}
const setup = b => {
  const kind = store.pref('kind') || 'physical';
  return { ...b, list: 'own', kind, fmt: store.pref('fmt-' + kind) || FORMATS[kind][0], place: store.pref('place') || '', who: '', due: '', special: false, signed: false, read: 'no', m: '', y: '' };
};
async function finding(work, miss) {
  asking?.abort(); const me = asking = new AbortController();
  Object.assign(add, { busy: true, msg: '', results: null }); redraw();
  try {
    const r = await work(me.signal);
    if (me !== asking) return;
    add.busy = false;
    if (!r || r.length === 0) miss(true); else if (Array.isArray(r)) add.results = r; else { add.found = setup(r); findSeries(add.found); }
  } catch {
    if (me !== asking) return;
    add.busy = false; miss(false);
  }
  redraw();
}
// The series comes from a second, slower search, so it fills in a moment later, even if the book was already added.
async function findSeries(f) {
  const s = await look.seriesOf(f).catch(() => null);
  if (!s) return;
  if (f.savedAs) { const b = store.get(f.savedAs); if (b && !b.series) keep({ ...b, ...s }); return; }
  if (add.found === f) grab();
  if (f.series) return;
  Object.assign(f, s);
  if (add.found !== f || route.page !== 'add') return;
  // Only these boxes change, so typing in another one is not interrupted.
  $('#series').value = s.series; $('#num').value = s.num;
  const good = $('.found .good'); if (good) good.textContent = `You don’t have this one.${others(f)}`;
}
let filling = '';
async function fillSeries() {
  const todo = store.all().filter(b => !b.series);
  let n = 0, missed = 0;
  for (const [i, b] of todo.entries()) {
    filling = `Checking ${i + 1} of ${todo.length}`; showFilling();
    try {
      const s = await look.seriesOf(b), now = s && store.get(b.id);
      if (now && !now.series) { keep({ ...now, ...s }); n++; }
    } catch { if (++missed === 5) break; }
    await new Promise(r => setTimeout(r, 1100));
  }
  filling = ''; showFilling();
  toast(missed >= 5 ? 'Open Library isn’t answering. Try again later.' : `Found a series for ${n} book${n === 1 ? '' : 's'}${missed ? `. ${missed} got no answer` : ''}`);
}
const showFilling = () => { const b = $('[data-a=fill]'); if (b) { b.disabled = !!filling; b.textContent = filling || 'Find series for my books'; } };
function isbnLookup(isbn) {
  add.isbn = isbn;
  return finding(s => look.byIsbn(isbn, s), none => {
    const had = store.matches({ isbn, title: '' })[0];
    if (had) { add.found = setup({ isbn, title: had.title, author: had.author, cover: had.cover, year: had.year }); return; }
if (add.mode === 'scan') add.back = true;
    if (none) Object.assign(add, { mode: 'hand', q: '', msg: 'Open Library doesn’t have this book. Type the title and it will be saved with its ISBN.' });
    else Object.assign(add, { mode: 'isbn', q: isbn, msg: 'Open Library didn’t answer. Tap “Find it” to try again, or add the book by hand.' });
  });
}

// After a scanned book needed typing, go back to the camera for the next one.
function rescan() { if (add.back) Object.assign(add, { mode: 'scan', back: false, q: '' }); }

const ACT = {
  filter(v) { filter = v; render(); },
  mode(v) { add.back = false; asking?.abort(); asking = null; Object.assign(add, { mode: v, results: null, msg: '', busy: false, q: '', isbn: v === 'hand' ? add.isbn : '', live: v === 'scan' && add.live }); render(); },
  camera() { add.live = true; add.msg = ''; render(); },
  torch() { const b = $('[data-a=torch]'), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); scan.torch(on); },
  // Remembers the camera that was switched to, for next time.
  lens() { const { id, cams } = add.cams; store.pref('camera', cams[(cams.indexOf(id) + 1) % cams.length]); render(); },
  list(v) { grab(); add.found.list = v; render(); },
  fmt(v) { grab(); add.found.fmt = v; render(); },
  flag(v) { grab(); add.found[v] = !add.found[v]; render(); },
  isread(v) { grab(); add.found.read = v; render(); },
  kind(v) { grab(); Object.assign(add.found, { kind: v, fmt: store.pref('fmt-' + v) || FORMATS[v][0] }); render(); },
  choose(v) { add.found = setup(add.results[v]); render(true); },
  skip() { add.found = null; add.msg = ''; rescan(); render(); },
  addit() {
    grab();
    const f = add.found, due = f.due;
    if (f.list === 'borrowed' && !f.who) { toast('Who did you borrow it from?'); $('#who').focus(); return; }
    const b = { title: f.title, author: f.author || '', isbn: f.isbn || '', year: f.year || '', cover: f.cover || '', series: f.series || '', num: f.series ? f.num || '' : '', list: f.list, kind: f.kind, fmt: f.fmt, place: f.list === 'own' && f.kind === 'physical' ? f.place : '' };
    if (f.list === 'own' && f.kind === 'physical') Object.assign(b, { special: f.special, signed: f.signed });
    if (f.list !== 'wish' && f.read === 'yes') b.reads = [f.y && f.m ? `${f.y}-${f.m}` : f.y];
    if (f.list === 'borrowed') b.from = { who: f.who, since: today(), due };
    const wished = f.list !== 'wish' && store.matches(f).find(x => x.list === 'wish');
    try { f.savedAs = (wished && f.list === 'own' ? store.save({ ...wished, ...b }) : store.create(b)).id; } catch { toast('This could not be saved. The device may be out of space.'); return; }
    if (f.list !== 'wish') { store.pref('kind', f.kind); store.pref('fmt-' + f.kind, f.fmt); if (b.place) store.pref('place', b.place); }
    navigator.storage?.persist?.();
    toast(`Added ${f.title}`);
    Object.assign(add, { found: null, results: null, msg: '', q: '', isbn: '' }); rescan(); render(true);
  },
  another() { pick = choose(nextPool(), pick); render(); },
  loan() {
    form('Loan it out', `<label class="f">Who is it going to?<input id="d-to" list="people" required autocomplete="off"></label>${datalist('people', people())}<label class="f">Since<input id="d-since" type="date" required value="${today()}"></label><label class="f">Due back (optional)<input id="d-due" type="date" value="${plusMonths(2)}"></label>`, 'Save loan',
      b => ({ ...b, loan: { to: val('d-to'), since: val('d-since'), due: val('d-due') } }));
  },
  returned() { change(b => ({ ...b, loan: null }), 'Welcome home'); },
  gaveback() { change(b => ({ ...b, list: 'returned' }), 'Given back'); },
  bought() { const k = store.pref('kind') || 'physical'; if (change(b => ({ ...b, list: 'own', kind: k, fmt: store.pref('fmt-' + k) || FORMATS[k][0], place: '' }), 'Moved to your library')) ACT.edit(); },
  rate(v) { change(b => ({ ...b, rating: b.rating === +v ? 0 : +v })); },
  read() {
    form('When did you finish it?', `<button type="button" class="btn line-btn" data-a="readtoday">Today</button><p class="soft">Or pick a month. A guess is fine.</p>${monthYear('', String(new Date().getFullYear()))}`, 'Save',
      b => ({ ...b, reads: [...(b.reads || []), when()] }));
  },
  readtoday() { dlg.close(); change(b => ({ ...b, reads: [...(b.reads || []), today()] }), 'Marked as read today'); },
  unread(v) { change(b => ({ ...b, reads: b.reads.filter((_, i) => i !== +v) })); },
  edit() {
    const b = store.get(route.id), fm = k => options(FORMATS[k], b.fmt);
    form('Edit book', `<label class="f">Title<input id="d-title" required value="${esc(b.title)}"></label><label class="f">Author<input id="d-author" value="${esc(b.author)}"></label>${seriesFields('d-', b)}<label class="f">ISBN<input id="d-isbn" value="${esc(b.isbn)}"></label>`
      + (b.list === 'wish' ? '' : `<div class="two"><label class="f">Format<select id="d-fmt"><optgroup label="Physical">${fm('physical')}</optgroup><optgroup label="Digital">${fm('digital')}</optgroup></select></label>${b.list === 'own' ? `<label class="f">Room or shelf<input id="d-place" list="rooms" value="${esc(b.place)}" autocomplete="off"></label>${datalist('rooms', places())}` : ''}</div>${b.list === 'own' ? `<div class="two">${[['special', 'Special edition'], ['signed', 'Signed']].map(([k, t]) => `<label class="check"><input type="checkbox" id="d-${k}" ${b[k] ? 'checked' : ''}>${t}</label>`).join('')}</div>` : ''}`), 'Save',
    x => {
      const fmt = val('d-fmt') || x.fmt, kind = FORMATS.digital.includes(fmt) ? 'digital' : 'physical';
      const on = k => kind === 'physical' && !!document.getElementById(k)?.checked;
      return { ...x, special: on('d-special'), signed: on('d-signed'), series: val('d-series'), num: val('d-series') ? val('d-num') : '', title: val('d-title'), author: val('d-author'), isbn: look.isbn13(val('d-isbn')) || val('d-isbn'), fmt, kind: x.list === 'wish' ? x.kind : kind, place: kind === 'digital' ? '' : val('d-place'), loan: kind === 'digital' ? null : x.loan ?? null };
    });
  },
  delete() {
    const b = store.get(route.id); store.remove(b.id); location.hash = under;
    toast(`Removed ${b.title}`, () => { keep({ ...b, updated: undefined }); render(); });
  },
  fill() { if (!filling) fillSeries(); },
  cancel() { dlg.close(); },
  async signin() { try { await sync.signIn(); } catch (e) { if (!/closed|cancelled/.test(e.code)) toast(e.code === 'auth/popup-blocked' ? 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.' : `Sign-in didn’t work. Check the connection and try again. (${e.code || e.message})`); } },
  signout() { sync.signOut(); },
  backup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'my-book-tracker', books: store.all() }, null, 1)], { type: 'application/json' }));
    a.download = `my-library-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
const val = id => (document.getElementById(id)?.value || '').trim();
function grab() { const f = add.found; for (const [k, id] of [['place', 'place'], ['who', 'who'], ['due', 'due'], ['series', 'series'], ['num', 'num'], ['m', 'd-m'], ['y', 'd-y']]) if (document.getElementById(id)) f[k] = val(id); }
function change(fn, msg) { const b = store.get(route.id), ok = b && keep(fn(b)); if (ok && msg) toast(msg); return ok; }
let onSave = null;
function form(title, body, ok, fn) {
  onSave = fn;
  dlg.innerHTML = `<form id="dform"><h2>${title}</h2>${body}<button class="btn">${ok}</button><button type="button" class="btn line-btn" data-a="cancel">Cancel</button></form>`;
  dlg.showModal();
}

// ---------- events ----------
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (t) ACT[t.dataset.a](t.dataset.v);
  else if (e.target.id === 'cam') { const r = e.target.getBoundingClientRect(); scan.focus((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'dform') { const fn = onSave, b = store.get(route.id), next = b && fn(b); dlg.close(); if (next) keep(next); }
  if (e.target.id === 'hand') { add.found = setup({ title: val('h-title'), author: val('h-author'), isbn: look.isbn13(val('h-isbn')), cover: '', year: '' }); add.msg = ''; render(true); findSeries(add.found); }
  if (e.target.id === 'find') {
    add.q = val('find-q');
    if (add.mode === 'isbn') {
      const n = look.isbn13(add.q);
      if (n) isbnLookup(n); else { add.msg = 'That number isn’t a complete ISBN. It should have 13 digits, or 10 on older books.'; render(); }
    } else finding(s => look.byTitle(add.q, s), none => { add.msg = none ? 'No books found. Check the spelling, or add it by hand.' : 'Open Library didn’t answer. Try again in a minute, or add it by hand.'; });
  }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; grid(); } });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'only') { only = t.value; grid(); }
  if (t.id === 'sort' || t.id === 'room') { store.pref(t.id, t.value); grid(); }
  if (t.id === 'note') { const b = store.get(t.dataset.id); if (b) keep({ ...b, note: t.value.trim() }); }
  if (t.id === 'restore' && t.files[0]) {
    try { const n = store.merge(JSON.parse(await t.files[0].text()).books); toast(n ? `Loaded ${n} book${n === 1 ? '' : 's'}` : 'Those books are already here'); } catch { toast('That file isn’t a library backup.'); }
  }
});
store.onChange(() => {
  // A change from the other device must not wipe out what is being typed or scanned here.
  if (route.page === 'add' || route.page === 'settings' || dlg.open || ['note'].includes(document.activeElement?.id)) return;
  if (document.activeElement?.id === 'q') return grid();
  render();
});
dlg.addEventListener('close', () => { if (route.page !== 'add') render(); });
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); readRoute(); render(true); });
wide.addEventListener('change', () => render());
document.addEventListener('visibilitychange', () => { if (document.hidden) scan.stop(); else if (route.page === 'add') addReady(); });

try { store.load(); } catch { toast('The saved list could not be read.'); }
readRoute(); render();
sync.init(() => { const box = $('#sync'); if (box) box.innerHTML = syncPart(); }).catch(() => {});
if ('serviceWorker' in navigator && !window.PREVIEW) navigator.serviceWorker.register('sw.js').catch(() => {});
