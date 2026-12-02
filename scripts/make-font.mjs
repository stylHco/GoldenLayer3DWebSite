// Converts DejaVu Sans Bold (free licence) into a three.js typeface JSON
// containing only Latin, Greek and Cyrillic, so custom keychain/bookmark
// names can be typed in English, Ελληνικά or Русский.
import fs from 'node:fs';
import opentype from 'opentype.js';

const src = 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf';
const buf = fs.readFileSync(src);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const keep = cp => (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) ||
  (cp >= 0x370 && cp <= 0x3ff) || (cp >= 0x1f00 && cp <= 0x1fff) || (cp >= 0x400 && cp <= 0x4ff) ||
  [0x2665, 0x2605, 0x2022, 0x2019, 0x201c, 0x201d, 0x2013, 0x2014, 0x20ac].includes(cp);

const round = Math.round, scale = 100000 / ((font.unitsPerEm || 2048) * 72);
const glyphs = {};
const map = font.encoding.cmap.glyphIndexMap;
for (const key of Object.keys(map)) {
  const cp = Number(key);
  if (!keep(cp)) continue;
  const glyph = font.glyphs.get(map[key]);
  const t = { ha: round(glyph.advanceWidth * scale), x_min: round((glyph.xMin ?? 0) * scale), x_max: round((glyph.xMax ?? 0) * scale), o: '' };
  for (const c of glyph.path.commands) {
    const type = c.type.toLowerCase() === 'c' ? 'b' : c.type.toLowerCase();
    t.o += type + ' ';
    for (const [x, y] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) if (c[x] !== undefined) t.o += round(c[x] * scale) + ' ' + round(c[y] * scale) + ' ';
  }
  glyphs[String.fromCodePoint(cp)] = t;
}
const out = { glyphs, familyName: 'DejaVu Sans Bold', ascender: round(font.ascender * scale), descender: round(font.descender * scale),
  underlinePosition: font.tables.post.underlinePosition, underlineThickness: font.tables.post.underlineThickness,
  boundingBox: { xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax }, resolution: 1000 };
fs.writeFileSync('src/assets/font-bold.typeface.json', JSON.stringify(out));
console.log('font glyphs:', Object.keys(glyphs).length);
