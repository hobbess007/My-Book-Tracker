// Shares the list between devices through the owner's own Firebase project (free plan).
import config from './firebase-config.js';
import * as store from './store.js';

export const ready = !!config;
export const state = { user: null, status: 'off' };
let fb, auth, db, off, remote = null, held = 0, tell = () => {};
const set = p => { Object.assign(state, p); tell(); };

export async function init(onState) {
  tell = onState;
  if (!ready) return;
  fb = await import('./vendor/firebase.js');
  const app = fb.initializeApp(config);
  auth = fb.getAuth(app); db = fb.getFirestore(app);
  if (config.emulator) {
    fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    window.testSignIn = t => fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(t));
  }
  fb.onAuthStateChanged(auth, u => {
    off?.(); off = null; remote = null;
    set({ user: u ? { name: u.displayName || u.email, email: u.email } : null, status: u ? 'connecting' : 'off' });
    if (u) listen(u.uid);
  });
  store.onChange(why => { if (why === 'local') push(); });
  addEventListener('online', () => { held = 0; push(); });
}
export const signIn = () => fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
export const signOut = () => fb.signOut(auth);

function listen(uid) {
  off = fb.onSnapshot(fb.collection(db, 'users', uid, 'books'), snap => {
    // An offline answer can be missing books, so it must not trigger an upload.
    if (snap.metadata.fromCache) return;
    remote = new Map(snap.docs.map(d => [d.id, d.data()]));
    store.merge(remote.values());
    push();
  }, () => { remote = null; set({ status: 'error' }); });
}

async function push() {
  if (!remote || !state.user || Date.now() < held) return;
  const uid = auth.currentUser?.uid, mine = remote;
  if (!uid) return;
  const out = [...store.raw().values()].filter(b => !(remote.get(b.id)?.updated >= b.updated));
  for (const b of out) mine.set(b.id, b);
  set({ status: out.length ? 'saving' : 'saved' });
  if (!out.length) return;
  const done = await Promise.allSettled(out.map(b =>
    fb.setDoc(fb.doc(db, 'users', uid, 'books', b.id), JSON.parse(JSON.stringify(b)))));
  let failed = out.filter((b, i) => done[i].status === 'rejected');
  if (failed.length) {
    for (const b of failed) if (mine.get(b.id) === b) mine.delete(b.id);
    // A book is also refused when another device saved a newer copy. That one is on its way here, so all is well.
    await new Promise(r => setTimeout(r, 800));
    failed = failed.filter(b => !(remote?.get(b.id)?.updated > b.updated));
  }
  if (failed.length) { held = Date.now() + 30000; setTimeout(push, 30100); set({ status: 'error' }); }
  else if (state.status === 'saving') set({ status: 'saved' });
}
