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

export async function start(video, onCode, skip) {
  stop();
  const me = ++live;
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  if (me !== live) { s.getTracks().forEach(t => t.stop()); return; }
  stream = s; video.srcObject = s;
  await video.play().catch(() => {});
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
}
export function stop() {
  live++; clearTimeout(timer);
  stream?.getTracks().forEach(t => t.stop()); stream = null;
}
