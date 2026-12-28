// Shares the list between devices through the owner's own Firebase project (free plan).
import config from './firebase-config.js';
import * as store from './store.js';

export const ready = !!config;
export const state = { user: null, status: 'off' };
let fb, auth, db, off, remote = null, held = new Map(), tell = () => {};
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
  addEventListener('online', () => { held.clear(); push(); });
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
  }, e => { remote = null; set({ status: e.code === 'permission-denied' ? 'refused' : 'error' }); });
}

async function push() {
  if (!remote || !state.user) return;
  const uid = auth.currentUser?.uid, mine = remote;
  if (!uid) return;
  // A refused book waits half a minute before it is tried again; the others go ahead.
  const out = [...store.raw().values()].filter(b => !(remote.get(b.id)?.updated >= b.updated) && !(held.get(b.id) > Date.now()));
  for (const b of out) mine.set(b.id, b);
  if (!out.length) { if (!waiting().length) set({ status: 'saved' }); return; }
  set({ status: 'saving' });
  const done = await Promise.allSettled(out.map(b =>
    fb.setDoc(fb.doc(db, 'users', uid, 'books', b.id), JSON.parse(JSON.stringify(b)))));
  const failed = out.filter((b, i) => done[i].status === 'rejected');
  for (const b of failed) {
    if (mine.get(b.id) === b) mine.delete(b.id);
    held.set(b.id, Date.now() + 30000);
  }
  if (failed.length) {
    setTimeout(push, 30100);
    // A book is also refused when another device saved a newer copy. That one is on its way here, so all is well.
    await new Promise(r => setTimeout(r, 3000));
  }
  set({ status: waiting().length ? 'error' : 'saved' });
}
// Refused books that the shared copy still lacks.
function waiting() {
  for (const id of held.keys()) if (remote?.get(id)?.updated >= store.raw().get(id)?.updated) held.delete(id);
  return [...held.keys()];
}
