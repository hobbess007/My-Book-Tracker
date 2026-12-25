// Reads the barcode from the camera. Uses the phone's own reader when it has one, else the bundled one.
let stream, timer, live = 0;

async function reader() {
  if ('BarcodeDetector' in window) {
    const f = await BarcodeDetector.getSupportedFormats().catch(() => []);
    if (f.includes('ean_13')) {
      const d = new BarcodeDetector({ formats: ['ean_13'] });
      return async v => (await d.detect(v)).map(x => x.rawValue);
    }
  }
  if (!window.ZXingWASM) await new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing.js'; s.onload = ok; s.onerror = () => no(new Error('reader')); document.head.append(s);
  });
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => new URL('vendor/zxing_reader.wasm', document.baseURI).href } });
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  return async v => {
    c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0);
    const r = await ZXingWASM.readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 2 });
    return r.map(b => b.text);
  };
}

const SIZE = { width: { ideal: 1920 }, height: { ideal: 1080 } };
const open = id => navigator.mediaDevices.getUserMedia({ video: { ...SIZE, ...(id ? { deviceId: { exact: id } } : { facingMode: 'environment' }) } });
const abilities = s => s.getVideoTracks()[0].getCapabilities?.() || {};
const close = s => s.getTracks().forEach(t => t.stop());
const focuses = s => { const f = abilities(s).focusMode; return !f || f.includes('continuous'); };

// Phones have several back cameras, and some of those cannot focus. Finds one that can.
async function openBest(id) {
  let s;
  try { s = await open(id); } catch (e) { if (!id) throw e; id = ''; s = await open(); }
  const first = s.getVideoTracks()[0].getSettings().deviceId;
  const cams = (await navigator.mediaDevices.enumerateDevices().catch(() => []))
    .filter(d => d.kind === 'videoinput' && /back|rear|environment/i.test(d.label)).map(d => d.deviceId);
  if (id || focuses(s)) return [s, cams];
  close(s);
  for (const c of cams.filter(c => c !== first)) {
    const t = await open(c).catch(() => null);
    if (t && focuses(t)) return [t, cams];
    if (t) close(t);
  }
  return [await open(first).catch(() => open()), cams];
}

// Sends every setting each time, because the browser forgets the ones left out.
let want = {};
const tune = more => {
  Object.assign(want, more);
  return stream?.getVideoTracks()[0].applyConstraints({ ...SIZE, advanced: Object.entries(want).map(([k, v]) => ({ [k]: v })) }).catch(() => {});
};

// Tapping the picture makes the camera focus on that spot again.
let settle;
export async function focus(x, y) {
  if (!stream) return;
  const modes = abilities(stream).focusMode || [];
  clearTimeout(settle);
  if (modes.includes('single-shot')) {
    await tune({ pointsOfInterest: [{ x, y }], focusMode: 'single-shot' });
    settle = setTimeout(() => { delete want.pointsOfInterest; if (modes.includes('continuous')) tune({ focusMode: 'continuous' }); }, 2500);
  } else if (modes.includes('continuous') && modes.includes('manual')) {
    await tune({ focusMode: 'manual' }); await tune({ focusMode: 'continuous' });
  }
}
export const torch = on => tune({ torch: on });

// Resolves with what this camera offers: { id, cams, torch }.
export async function start(video, onCode, skip, camera) {
  stop();
  const me = ++live;
  const [s, cams] = await openBest(camera);
  if (me !== live) { close(s); return null; }
  stream = s; video.srcObject = s; want = {};
  const can = abilities(s);
  if (can.focusMode?.includes('continuous')) want.focusMode = 'continuous';
  // Zoomed in, the barcode fills the picture from a distance where the camera can focus.
  if (can.zoom?.max > 1) want.zoom = Math.min(2, can.zoom.max);
  if (Object.keys(want).length) await tune();
  await video.play().catch(() => {});
  if (me !== live) return null;
  let read;
  try { read = await reader(); } catch (e) { if (me === live) stop(); throw e; }
  let last = '', other = 0, gone = 0;
  const tick = async () => {
    if (me !== live) return;
    let codes = [];
    try { if (video.readyState > 1) codes = await read(video); } catch { /* try the next frame */ }
    if (me !== live) return;
    let book = codes.find(c => /^97[89]/.test(c));
    // The book just handled is ignored until it has left the picture for a second.
    if (skip) { if (book === skip) { book = ''; codes = []; gone = 0; } else if (book || ++gone > 8) skip = ''; }
    // The same number twice in a row, so one blurry frame cannot give a wrong book.
    if (book && book === last) return onCode(book);
    last = book || '';
    if (codes.length && !book && ++other === 6) onCode('');
    timer = setTimeout(tick, 120);
  };
  tick();
  return { id: s.getVideoTracks()[0].getSettings().deviceId, cams, torch: !!can.torch };
}
export function stop() {
  live++; clearTimeout(timer); clearTimeout(settle);
  stream?.getTracks().forEach(t => t.stop()); stream = null;
}
