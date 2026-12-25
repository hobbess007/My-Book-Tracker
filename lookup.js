// Finds books in Open Library (free, no key). It is sometimes slow, so every request is retried.
const OL = 'https://openlibrary.org';
const wait = ms => new Promise(r => setTimeout(r, ms));

async function ask(url, signal) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)].filter(Boolean)) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (signal?.aborted || i === 2 || !navigator.onLine) throw e;
      await wait(1100 * (i + 1));
    }
  }
}

// Returns a 13-digit ISBN, or '' when the digits are not a valid ISBN.
export function isbn13(text) {
  const s = (text || '').toUpperCase().replace(/[^0-9X]/g, '');
  const check = d => (10 - [...d].reduce((n, c, i) => n + c * (i % 2 ? 3 : 1), 0) % 10) % 10;
  if (/^97[89]\d{10}$/.test(s)) return check(s.slice(0, 12)) === +s[12] ? s : '';
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((n, c, i) => n + (c === 'X' ? 10 : +c) * (10 - i), 0);
    if (sum % 11) return '';
    const d = '978' + s.slice(0, 9);
    return d + check(d);
  }
  return '';
}

export async function byIsbn(isbn, signal) {
  const d = (await ask(`${OL}/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, signal))['ISBN:' + isbn];
  if (!d) return null;
  return {
    isbn, title: d.title, author: (d.authors || []).map(a => a.name).join(', '),
    year: (d.publish_date || '').match(/\d{4}/)?.[0] || '', cover: (d.cover?.medium || '').replace('http:', 'https:'),
  };
}

const series = d => ({ series: d?.series_name?.[0] || '', num: d?.series_position?.[0] || '' });
// { series, num }, or null when Open Library lists no series for the book.
export async function seriesOf(b) {
  const find = b.isbn ? 'isbn=' + b.isbn : `title=${encodeURIComponent(b.title)}&author=${encodeURIComponent((b.author || '').split(',')[0])}`;
  if (!b.isbn && !b.author) return null;
  const s = series((await ask(`${OL}/search.json?limit=1&fields=series_name,series_position&${find}`)).docs[0]);
  return s.series ? s : null;
}

export async function byTitle(q, signal) {
  const u = `${OL}/search.json?limit=12&fields=title,author_name,cover_i,first_publish_year,series_name,series_position&q=${encodeURIComponent(q)}`;
  return (await ask(u, signal)).docs.map(d => ({
    ...series(d),
    title: d.title, author: (d.author_name || []).slice(0, 2).join(', '), year: String(d.first_publish_year || ''),
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
  }));
}
