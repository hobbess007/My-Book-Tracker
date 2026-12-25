// Preview only: pretends to scan, because preview pages cannot use the camera.
import { CATALOG } from './lookup.js';
let timer, n = 0;
export async function start(video, onCode) {
  stop();
  video.insertAdjacentHTML('afterend', '<svg viewBox="0 0 120 70" width="52%" style="position:relative;background:#fff;border-radius:3px"><g fill="#111">' + [8, 12, 18, 22, 29, 33, 38, 45, 49, 54, 60, 64, 71, 76, 81, 85, 92, 97, 103, 108].map((x, i) => `<rect x="${x}" y="9" width="${1 + (i * 7) % 3}" height="52"/>`).join('') + '</g></svg>');
  timer = setTimeout(() => onCode(CATALOG[n++ % 8].isbn), 1600);
}
export function stop() { clearTimeout(timer); }
