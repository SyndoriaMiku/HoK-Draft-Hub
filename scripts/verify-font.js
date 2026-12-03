// Verifies a TTF contains the Vietnamese characters we need, using the
// font's cmap table. Guards against silently shipping a latin-only subset.
const fs = require('fs');
const path = require('path');

const SAMPLE = 'ĂÂĐÊÔƠƯăâđêôơưỆệỐốỢợỮữẶặỄễỘộỲỳ';

function readCmap(buf) {
  const numTables = buf.readUInt16BE(4);
  let cmapOffset = null;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = buf.toString('ascii', rec, rec + 4);
    if (tag === 'cmap') {
      cmapOffset = buf.readUInt32BE(rec + 8);
      break;
    }
  }
  if (cmapOffset === null) throw new Error('no cmap table');

  const numSubtables = buf.readUInt16BE(cmapOffset + 2);
  let best = null;
  for (let i = 0; i < numSubtables; i++) {
    const rec = cmapOffset + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const offset = buf.readUInt32BE(rec + 4);
    if (platform === 3 && (encoding === 1 || encoding === 10)) best = cmapOffset + offset;
    if (!best && platform === 0) best = cmapOffset + offset;
  }
  if (best === null) throw new Error('no unicode cmap subtable');

  const format = buf.readUInt16BE(best);
  if (format === 12) {
    // Segmented coverage: 64-bit groups of contiguous code points.
    const numGroups = buf.readUInt32BE(best + 12);
    const groups = [];
    for (let i = 0; i < numGroups; i++) {
      const g = best + 16 + i * 12;
      groups.push({
        start: buf.readUInt32BE(g),
        end: buf.readUInt32BE(g + 4),
      });
    }
    return (codePoint) => groups.some((g) => codePoint >= g.start && codePoint <= g.end);
  }
  if (format !== 4) throw new Error(`unsupported cmap format ${format}`);

  const segX2 = buf.readUInt16BE(best + 6);
  const endBase = best + 14;
  const startBase = endBase + segX2 + 2;
  const deltaBase = startBase + segX2;
  const rangeBase = deltaBase + segX2;

  return (codePoint) => {
    for (let s = 0; s < segX2 / 2; s++) {
      const end = buf.readUInt16BE(endBase + s * 2);
      if (codePoint > end) continue;
      const start = buf.readUInt16BE(startBase + s * 2);
      if (codePoint < start) return false;
      const delta = buf.readInt16BE(deltaBase + s * 2);
      const rangeOffset = buf.readUInt16BE(rangeBase + s * 2);
      if (rangeOffset === 0) return ((codePoint + delta) & 0xffff) !== 0;
      const glyphAddr = rangeBase + s * 2 + rangeOffset + (codePoint - start) * 2;
      if (glyphAddr + 1 >= buf.length) return false;
      const glyph = buf.readUInt16BE(glyphAddr);
      return glyph !== 0;
    }
    return false;
  };
}

const dir = path.resolve(__dirname, '..', 'src', 'Assets', 'Font');
const files = fs.readdirSync(dir).filter((f) => f.startsWith('Inter-') && f.endsWith('.ttf'));

if (!files.length) {
  console.error('no Inter fonts found');
  process.exit(1);
}

let failed = false;
for (const file of files) {
  const buf = fs.readFileSync(path.join(dir, file));
  const has = readCmap(buf);
  const missing = [...SAMPLE].filter((ch) => !has(ch.codePointAt(0)));
  if (missing.length) {
    console.log(`${file}: MISSING ${missing.join('')}`);
    failed = true;
  } else {
    console.log(`${file}: OK (${SAMPLE.length} Vietnamese glyphs present)`);
  }
}
process.exit(failed ? 1 : 0);
