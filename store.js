// The book list. It always lives on this device; sync.js copies it to other devices.
const KEY = 'my-book-tracker.books', PREFS = 'my-book-tracker.prefs';
const books = new Map(), listeners = new Set();
let prefs = {};

export function load() {
  books.clear();
  for (const b of JSON.parse(localStorage.getItem(KEY) || '[]')) books.set(b.id, b);
  prefs = JSON.parse(localStorage.getItem(PREFS) || '{}');
}
function write() { localStorage.setItem(KEY, JSON.stringify([...books.values()])); }
const tell = why => listeners.forEach(f => f(why));
export const onChange = f => listeners.add(f);

export const all = () => [...books.values()].filter(b => !b.deleted);
export const raw = () => books;
export const get = id => { const b = books.get(id); return b && !b.deleted ? b : undefined; };
export const pref = (k, v) => {
  if (v === undefined) return prefs[k];
  prefs[k] = v;
  try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* only a convenience */ }
};

export function save(book) {
  const old = books.get(book.id), now = Date.now();
  const b = { ...book, updated: Math.max(now, (old?.updated || 0) + 1) };
  b.added ||= now;
  books.set(b.id, b);
  try { write(); } catch (e) {
    old ? books.set(b.id, old) : books.delete(b.id);
    throw e;
  }
  tell('local');
  return b;
}
export const create = b => save({ id: crypto.randomUUID(), reads: [], ...b });
// Deleted books leave a marker, so another device does not bring them back.
export const remove = id => save({ ...books.get(id), deleted: true });

// Takes books from another device or a backup file; the newer copy of each book wins.
export function merge(incoming) {
  let n = 0;
  for (const b of incoming) {
    if (!b || typeof b.id !== 'string' || typeof b.title !== 'string') continue;
    const mine = books.get(b.id);
    if (mine && mine.updated >= b.updated) continue;
    books.set(b.id, b); n++;
  }
  if (n) { write(); tell('remote'); }
  return n;
}
addEventListener('storage', e => { if (e.key === KEY) { load(); tell('remote'); } });

const plain = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const fold = plain;
const titleKey = t => plain(t).split(/[:(]/)[0].replace(/^(the|a|an) /, '').replace(/[^\p{L}\p{N}]/gu, '') || plain(t).trim();
const lastName = a => plain(a).split(/,| and | & /)[0].trim().split(/\s+/).pop().replace(/[^\p{L}\p{N}]/gu, '');
// Same ISBN, or same title and author's last name (so other editions count too).
export function matches(b) {
  return all().filter(x => x.list !== 'returned' && ((b.isbn && x.isbn === b.isbn) ||
    (titleKey(x.title) === titleKey(b.title) && (!b.author || !x.author || lastName(x.author) === lastName(b.author)))));
}
