// Cuts the GL monogram out of the studio logo (gold on black) and turns the
// black into transparency so it sits on both the dark and light theme.
import fs from 'node:fs';
import { PNG } from 'pngjs';

const src = PNG.sync.read(fs.readFileSync('scripts/logo-source.png'));
const crop = { x: 450, y: 170, w: 680, h: 720 };

function cut(scaleDown) {
  const w = Math.round(crop.w / scaleDown), h = Math.round(crop.h / scaleDown);
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let sy = 0; sy < scaleDown; sy++) for (let sx = 0; sx < scaleDown; sx++) {
      const px = crop.x + Math.floor(x * scaleDown + sx), py = crop.y + Math.floor(y * scaleDown + sy);
      const i = (py * src.width + px) * 4;
      const R = src.data[i], G = src.data[i + 1], B = src.data[i + 2];
      const alpha = Math.min(1, Math.max(0, (Math.max(R, G, B) - 28) / 150));
      if (alpha > 0) { r += R / Math.max(alpha, .35) * alpha; g += G / Math.max(alpha, .35) * alpha; b += B / Math.max(alpha, .35) * alpha; }
      a += alpha; n++;
    }
    const o = (y * w + x) * 4;
    const k = a > 0 ? 1 / a : 0;
    out.data[o] = Math.min(255, r * k); out.data[o + 1] = Math.min(255, g * k); out.data[o + 2] = Math.min(255, b * k);
    out.data[o + 3] = Math.round(255 * a / n);
  }
  return PNG.sync.write(out);
}
fs.writeFileSync('public/brand/logo-mark.png', cut(1));
fs.writeFileSync('public/brand/logo-mark-small.png', cut(4));
fs.writeFileSync('public/favicon.png', cut(10));
console.log('logo written');
