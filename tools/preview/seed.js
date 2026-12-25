// Preview only: sample books, added the first time the preview opens.
window.PREVIEW = true;
{
  const KEY = 'my-book-tracker.books', day = 864e5, now = Date.now();
  const ago = n => { const d = new Date(now - n * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const B = (title, author, fmt, o = {}, i = 0) => ({ title, author, isbn: '', cover: '', year: '', list: 'own', kind: /Kindle|Audio/.test(fmt) ? 'digital' : 'physical', fmt, place: '', reads: [], ...o });
  const list = [B('Pride and Prejudice', 'Jane Austen', 'Hardcover', { place: 'Living room', reads: [ago(640).slice(0, 7)], rating: 5 }), B('The Moonstone', 'Wilkie Collins', 'Paperback', { place: 'Living room', loan: { to: 'Sarah', since: ago(95), due: ago(34) }, reads: ['2019', ago(800).slice(0, 7)], rating: 5, note: 'Lend to Mom next' }),
    B('Emma', 'Jane Austen', 'Kindle'), B('Middlemarch', 'George Eliot', 'Paperback', { place: 'Bedroom' }), B('Jane Eyre', 'Charlotte Brontë', 'Kindle', { reads: ['2021-06'], rating: 4 }), B('The Age of Innocence', 'Edith Wharton', 'Audiobook'),
    B('My Ántonia', 'Willa Cather', 'Paperback', { place: 'Bedroom' }), B('To Kill a Mockingbird', 'Harper Lee', 'Hardcover', { signed: true, place: 'Office', isbn: '9780061120084', reads: [ago(20)] }), B('Little Women', 'Louisa May Alcott', 'Hardcover', { special: true, place: 'Living room', loan: { to: 'Mia', since: ago(12), due: ago(-48) } }),
    B('Anne of Green Gables', 'L. M. Montgomery', 'Paperback', { place: 'Bedroom', series: 'Anne of Green Gables', num: '1' }), B('Anne of the Island', 'L. M. Montgomery', 'Paperback', { place: 'Bedroom', series: 'Anne of Green Gables', num: '3' }),
    B('Persuasion', 'Jane Austen', 'Paperback', { list: 'wish' }), B('Dracula', 'Bram Stoker', 'Paperback', { list: 'borrowed', from: { who: 'Mia', since: ago(24), due: ago(-20) } })]
    .map((b, i) => ({ id: 'sample' + i, ...b, added: now - i * 9 * day, updated: now - i * day }));
  try { if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* starts empty */ }
}
