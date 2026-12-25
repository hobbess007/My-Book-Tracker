// Preview only: a small built-in list stands in for Open Library, which preview pages cannot reach.
export { isbn13 } from './lookup-real.js';
export const CATALOG = [
  ['9780735219090', 'Where the Crawdads Sing', 'Delia Owens', '2018'], ['9780062315007', 'The Alchemist', 'Paulo Coelho', '2014'], ['9780525559474', 'The Midnight Library', 'Matt Haig', '2020'],
  ['9780593099322', 'Dune', 'Frank Herbert', '2019'], ['9780061120084', 'To Kill a Mockingbird', 'Harper Lee', '2006'], ['9780385547345', 'Lessons in Chemistry', 'Bonnie Garmus', '2022'],
  ['9780593321201', 'Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', '2022'], ['9780316769488', 'The Catcher in the Rye', 'J. D. Salinger', '1991'], ['', 'Emma', 'Jane Austen', '1815'], ['', 'Anne of Avonlea', 'L. M. Montgomery', '1909'], ['', 'Persuasion', 'Jane Austen', '1817'],
].map(([isbn, title, author, year]) => ({ isbn, title, author, year, cover: '', series: '', num: '' }));
const SERIES = { Dune: ['Dune', '1'], 'Anne of Avonlea': ['Anne of Green Gables', '2'] };
for (const b of CATALOG) if (SERIES[b.title]) [b.series, b.num] = SERIES[b.title];
const pause = () => new Promise(r => setTimeout(r, 600));
export async function byIsbn(isbn) { await pause(); const b = CATALOG.find(b => b.isbn === isbn); return b ? { ...b, series: '', num: '' } : null; }
export async function seriesOf(f) { await pause(); const b = CATALOG.find(b => b.title === f.title); return b?.series ? { series: b.series, num: b.num } : null; }
export async function byTitle(q) { await pause(); const w = q.toLowerCase().split(/\s+/); return CATALOG.filter(b => w.every(x => (b.title + ' ' + b.author).toLowerCase().includes(x))); }
