import { boot, subscribe } from './shared/store.js';
import { listen } from './shared/api.js';
import { findHero } from './shared/heroes.js';

const stage = document.getElementById('stage');
const el = {
  blueName: document.getElementById('blue-name'),
  redName: document.getElementById('red-name'),
  blueScore: document.getElementById('blue-score'),
  redScore: document.getElementById('red-score'),
  gameLabel: document.getElementById('game-label'),
  arrow: document.getElementById('arrow'),
  blueBans: document.getElementById('blue-bans'),
  redBans: document.getElementById('red-bans'),
  bluePicks: document.getElementById('blue-picks'),
  redPicks: document.getElementById('red-picks'),
  blueNames: document.getElementById('blue-names'),
  redNames: document.getElementById('red-names'),
  blueLogo: document.getElementById('blue-logo'),
  redLogo: document.getElementById('red-logo'),
  toast: document.getElementById('toast'),
};

const previous = new Map();
// Last rendered hero per slot, so only the slot that actually changed animates.
const slotState = new Map();
let toastTimer = null;

function pad2(value) {
  return String(Math.max(0, Number(value) || 0)).padStart(2, '0');
}

function heroArt(name, size) {
  const hero = findHero(name);
  if (!hero) return null;
  return size === 'icon' ? hero.icon : hero.pick;
}

/**
 * Reconciles a slot container against `next`, animating only the slots whose
 * hero changed. Animations are restarted by removing the class, forcing a
 * reflow, then re-adding it.
 */
function renderSlots(container, next, { kind, artSize }) {
  const key = container.id;
  const prev = slotState.get(key) || [];
  const unchanged =
    prev.length === next.length && prev.every((value, index) => value === next[index]);
  if (unchanged) return;
  slotState.set(key, next);

  while (container.children.length < next.length) {
    const slot = document.createElement('div');
    slot.className = kind === 'ban' ? 'ban-slot empty' : 'pick-slot empty';
    container.appendChild(slot);
  }
  while (container.children.length > next.length) {
    container.lastElementChild.remove();
  }

  const enterClass = kind === 'ban' ? 'ban-enter' : 'pick-enter';

  next.forEach((hero, index) => {
    const slot = container.children[index];
    const previousHero = prev[index] || null;
    if (previousHero === hero) return;

    slot.innerHTML = '';
    slot.classList.remove(enterClass);
    slot.classList.toggle('empty', !hero);
    slot.dataset.hero = hero || '';

    if (!hero) return;

    const src = heroArt(hero, artSize);
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = hero;
      if (kind === 'ban') img.title = hero;
      slot.appendChild(img);
    }

    // Force a reflow so the animation restarts even on a reused node.
    void slot.offsetWidth;
    slot.classList.add(enterClass);
  });
}

function renderBans(container, bans) {
  renderSlots(container, bans.map((b) => b || null), { kind: 'ban', artSize: 'icon' });
}

function renderPicks(container, picks) {
  renderSlots(container, picks.map((p) => p || null), { kind: 'pick', artSize: 'pick' });
}

function renderNames(container, players, side, activeSide) {
  const key = container.id;
  const signature = JSON.stringify([players, activeSide]);
  if (previous.get(key) === signature) return;
  previous.set(key, signature);

  container.innerHTML = '';
  const onTurn = activeSide === side;
  for (const player of players) {
    const node = document.createElement('div');
    node.className = 'name' + (onTurn ? ' on-turn' : '');
    node.textContent = player || '';
    container.appendChild(node);
  }
}

function renderLogo(container, logo) {
  const key = container.id;
  if (previous.get(key) === (logo || '')) return;
  previous.set(key, logo || '');
  container.innerHTML = '';
  if (logo) {
    const img = document.createElement('img');
    img.src = logo;
    container.appendChild(img);
  }
}

function applyZoom(zoom) {
  // The window is resized by Rust and the art bar is scaled to match, so the
  // bar always fills the client area exactly.
  stage.style.transform = `scale(${zoom})`;
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
}

function render(state) {
  if (!state) return;

  applyZoom(state.zoom || 1);
  document.body.classList.toggle('chroma', !state.transparent);

  el.blueName.textContent = state.blue.name || 'Blue Side';
  el.redName.textContent = state.red.name || 'Red Side';
  el.blueScore.textContent = pad2(state.blue.score);
  el.redScore.textContent = pad2(state.red.score);
  el.gameLabel.textContent = state.gameLabel || '';

  const turn = state.turns[state.turnIndex] || null;
  const activeSide = turn ? turn.side : null;

  if (turn) {
    const prefix = activeSide === 'blue' ? 'left' : 'right';
    const suffix = turn.action === 'ban' ? 'banning' : 'picking';
    const next = `Assets/Other/${prefix}${suffix}.gif`;
    if (el.arrow.dataset.src !== next) {
      el.arrow.dataset.src = next;
      el.arrow.src = next;
    }
    el.arrow.classList.remove('hidden');
  } else {
    el.arrow.classList.add('hidden');
  }

  renderBans(el.blueBans, state.blue.bans);
  renderBans(el.redBans, state.red.bans);
  renderPicks(el.bluePicks, state.blue.picks);
  renderPicks(el.redPicks, state.red.picks);
  renderNames(el.blueNames, state.blue.players, 'blue', activeSide);
  renderNames(el.redNames, state.red.players, 'red', activeSide);
  renderLogo(el.blueLogo, state.blue.logo);
  renderLogo(el.redLogo, state.red.logo);
}

listen('reject', (message) => showToast(message));
subscribe(render);
boot();
