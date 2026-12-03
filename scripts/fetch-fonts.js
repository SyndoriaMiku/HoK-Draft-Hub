// Downloads Inter (SIL OFL) TTF weights used by the Draft overlay.
// Google Fonts serves full-coverage TTFs when the UA does not advertise woff2.
const fs = require('fs');
const path = require('path');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const OUT = path.resolve(__dirname, '..', 'src', 'Assets', 'Font');

const WEIGHTS = [500, 600, 700];
const CSS_URL =
  'https://fonts.googleapis.com/css2?family=Inter:wght@' + WEIGHTS.join(';') + '&display=swap';

async function main() {
  const css = await (await fetch(CSS_URL, { headers: { 'User-Agent': UA } })).text();

  const blocks = css.split('@font-face').slice(1);
  const found = [];

  for (const block of blocks) {
    const weight = /font-weight:\s*(\d+)/.exec(block)?.[1];
    const url = /url\((https:\/\/[^)]+\.ttf)\)/.exec(block)?.[1];
    if (weight && url) found.push({ weight: Number(weight), url });
  }

  if (found.length !== WEIGHTS.length) {
    throw new Error(`expected ${WEIGHTS.length} fonts, got ${found.length}: ${JSON.stringify(found)}`);
  }

  for (const font of found) {
    const res = await fetch(font.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`download failed ${res.status} for ${font.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const file = path.join(OUT, `Inter-${font.weight}.ttf`);
    fs.writeFileSync(file, buf);
    console.log(`${path.basename(file)}  ${(buf.length / 1024).toFixed(0)} KB`);
  }
}

main().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
