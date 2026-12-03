import { boot, subscribe } from './shared/store.js';
import { findHero } from './shared/heroes.js';

const stage = document.getElementById('stage');
const body = document.getElementById('body');
const hint = document.getElementById('hint');
const modeChip = document.getElementById('mode-chip');
const counts = document.getElementById('counts');

const MODE_LABEL = { free: 'FREE', global: 'GLOBAL', fearless: 'FEARLESS' };

function heroTile(name) {
  const node = document.createElement('div');
  node.className = 'hero';
  node.title = name;

  const hero = findHero(name);
  if (hero) {
    const img = document.createElement('img');
    img.src = hero.icon;
    img.alt = name;
    node.appendChild(img);
  }

  const label = document.createElement('div');
  label.className = 'hero-name';
  label.textContent = name;
  node.appendChild(label);
  return node;
}

function group(title, heroes, sideClass) {
  const wrap = document.createElement('section');
  wrap.className = 'group' + (sideClass ? ` ${sideClass}` : '');

  const heading = document.createElement('div');
  heading.className = 'group-title';
  heading.textContent = `${title} · ${heroes.length}`;
  wrap.appendChild(heading);

  const grid = document.createElement('div');
  grid.className = 'grid';
  for (const name of heroes) grid.appendChild(heroTile(name));
  wrap.appendChild(grid);

  return wrap;
}

let lastSignature = null;

function render(state) {
  if (!state) return;

  const zoom = state.zoom || 1;
  stage.style.transform = `scale(${zoom})`;
  document.body.classList.toggle('chroma', !state.transparent);
  const series = state.series;
  modeChip.textContent = MODE_LABEL[series.mode] || series.mode.toUpperCase();
  modeChip.className = 'mode-chip ' + series.mode;

  const signature = JSON.stringify(series);
  if (signature === lastSignature) return;
  lastSignature = signature;

  const blue = series.blueLocked || [];
  const red = series.redLocked || [];
  const isFearless = series.mode === 'fearless';
  const total = isFearless ? blue.length : blue.length + red.length;

  counts.innerHTML = '';
  const countNode = document.createElement('span');
  countNode.className = 'count';
  countNode.innerHTML = `LOCKED <strong>${total}</strong>`;
  counts.appendChild(countNode);

  body.innerHTML = '';

  if (series.mode === 'free') {
    hint.textContent =
      'Chế độ FREE — không khoá tướng giữa các game. Chuyển sang GLOBAL hoặc FEARLESS trong Control Hub để bật series ban.';
    hint.style.display = '';
    body.appendChild(hint);
    return;
  }

  if (total === 0) {
    hint.textContent =
      series.mode === 'fearless'
        ? 'FEARLESS — chưa có tướng nào bị khoá. Kết thúc game đầu tiên để bắt đầu series.'
        : 'GLOBAL — chưa có tướng nào bị khoá. Kết thúc game đầu tiên để bắt đầu series.';
    hint.style.display = '';
    body.appendChild(hint);
    return;
  }

  hint.style.display = 'none';

  if (isFearless) {
    body.appendChild(group('UNAVAILABLE', blue, ''));
  } else {
    body.appendChild(group('BLUE LOCKED', blue, 'blue'));
    body.appendChild(group('RED LOCKED', red, 'red'));
  }
}

subscribe(render);
boot();
