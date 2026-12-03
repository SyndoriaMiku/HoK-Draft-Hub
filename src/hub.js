import { boot, subscribe, subscribeConfig, getConfig } from './shared/store.js';
import { api, listen } from './shared/api.js';
import { allHeroes, findHero } from './shared/heroes.js';
import { ASSET_SLOTS, assetUrl } from './shared/assets.js';
import { normaliseFolderHeroes } from './shared/folder-heroes.js';

const $ = (id) => document.getElementById(id);

let state = null;
let picker = null;
let pickerTarget = null;

const el = {
  tabs: $('tabs'),
  status: $('status'),
  turnSide: $('turn-side'),
  turnAction: $('turn-action'),
  turnCount: $('turn-count'),
  blueName: $('blue-name'),
  redName: $('red-name'),
  blueScore: $('blue-score'),
  redScore: $('red-score'),
  blueBans: $('blue-bans'),
  redBans: $('red-bans'),
  bluePicks: $('blue-picks'),
  redPicks: $('red-picks'),
  bluePlayers: $('blue-players'),
  redPlayers: $('red-players'),
  modePicker: $('mode-picker'),
  modeLockNote: $('mode-lock-note'),
  bansPicker: $('bans-picker'),
  turnPreview: $('turn-preview'),
  gameLabel: $('game-label'),
  zoomRange: $('zoom-range'),
  zoomVal: $('zoom-val'),
  transparentToggle: $('transparent-toggle'),
  blueLogoPreview: $('blue-logo-preview'),
  redLogoPreview: $('red-logo-preview'),
  seriesHead: $('series-head'),
  seriesBody: $('series-body'),
  quitModal: $('quit-modal'),
  toast: $('toast'),
};

let toastTimer = null;
function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

/* ---------- tabs ---------- */
el.tabs.addEventListener('click', (event) => {
  const button = event.target.closest('.tab');
  if (!button) return;
  for (const tab of el.tabs.querySelectorAll('.tab')) tab.classList.toggle('active', tab === button);
  for (const pane of document.querySelectorAll('.pane')) {
    pane.classList.toggle('active', pane.dataset.pane === button.dataset.tab);
  }
});

/* ---------- hero picker ---------- */
function buildPicker() {
  const node = document.createElement('div');
  node.className = 'picker';
  node.innerHTML = `
    <input class="picker-search" placeholder="Tìm tướng..." />
    <div class="picker-list"></div>
  `;
  document.body.appendChild(node);

  const search = node.querySelector('.picker-search');
  const list = node.querySelector('.picker-list');

  search.addEventListener('input', () => renderPickerList(list, search.value));
  node.addEventListener('mousedown', (event) => event.stopPropagation());

  list.addEventListener('click', (event) => {
    const item = event.target.closest('.picker-item');
    if (!item || item.classList.contains('locked')) return;
    choose(item.dataset.hero);
  });

  return { node, search, list };
}

function heroLockedReason(side, name) {
  if (!state || !pickerTarget) return null;
  const target = name.toLowerCase();
  const other = side === 'blue' ? state.red : state.blue;
  if ([...other.picks, ...other.bans].filter(Boolean).some((h) => h.toLowerCase() === target)) {
    return 'đội kia';
  }

  const own = side === 'blue' ? state.blue : state.red;
  const ownList = pickerTarget.kind === 'ban' ? own.bans : own.picks;
  const otherList = pickerTarget.kind === 'ban' ? own.picks : own.bans;
  const clash = ownList
    .filter((_, index) => index !== pickerTarget.slot)
    .concat(otherList)
    .filter(Boolean);
  if (clash.some((h) => h.toLowerCase() === target)) return 'đã chọn';

  const locked = side === 'blue' ? state.series.blueLocked : state.series.redLocked;
  if ((locked || []).some((h) => h.toLowerCase() === target)) return 'series';

  return null;
}

function renderPickerList(list, query) {
  if (!state || !pickerTarget) return;
  const q = (query || '').trim().toLowerCase();
  const heroes = allHeroes().filter((hero) => !q || hero.name.toLowerCase().includes(q));

  list.innerHTML = '';
  if (!heroes.length) {
    const empty = document.createElement('div');
    empty.className = 'picker-empty';
    empty.textContent = 'Không tìm thấy tướng.';
    list.appendChild(empty);
    return;
  }

  for (const hero of heroes) {
    const reason = heroLockedReason(pickerTarget.side, hero.name);
    const item = document.createElement('div');
    item.className = 'picker-item' + (reason ? ' locked' : '');
    item.dataset.hero = hero.name;

    const img = document.createElement('img');
    img.src = hero.icon;
    img.alt = hero.name;
    item.appendChild(img);

    const label = document.createElement('span');
    label.textContent = hero.name;
    item.appendChild(label);

    if (reason) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = reason.toUpperCase();
      item.appendChild(tag);
    }

    list.appendChild(item);
  }
}

function openPicker(target, anchor) {
  if (!picker) picker = buildPicker();
  pickerTarget = target;
  picker.search.value = '';
  renderPickerList(picker.list, '');

  const rect = anchor.getBoundingClientRect();
  const width = 260;
  let left = rect.left;
  if (left + width > window.innerWidth - 12) left = window.innerWidth - width - 12;
  let top = rect.bottom + 6;
  if (top + 320 > window.innerHeight) top = Math.max(12, rect.top - 326);

  picker.node.style.left = `${left}px`;
  picker.node.style.top = `${top}px`;
  picker.node.classList.add('show');
  picker.search.focus();
}

function closePicker() {
  if (picker) picker.node.classList.remove('show');
  pickerTarget = null;
}

function choose(heroName) {
  if (!pickerTarget) return;
  const { side, slot, kind } = pickerTarget;
  closePicker();
  api.placeHero(side, slot, kind, heroName);
}

document.addEventListener('click', (event) => {
  if (!picker || !picker.node.classList.contains('show')) return;
  if (picker.node.contains(event.target)) return;
  closePicker();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closePicker();
    hideQuitModal();
  }
});

/* ---------- board rendering ---------- */
function renderSlots(container, side, kind, items, activeSlot) {
  container.innerHTML = '';
  items.forEach((hero, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (kind === 'ban' ? ' ban-slot' : '');
    if (activeSlot === index) slot.classList.add('on-turn');

    if (hero) {
      const found = findHero(hero);
      if (found) {
        const img = document.createElement('img');
        img.src = found.icon;
        img.alt = hero;
        img.title = hero;
        slot.appendChild(img);
      } else {
        slot.textContent = hero;
      }
    } else {
      const index2 = document.createElement('span');
      index2.className = 'slot-index';
      index2.textContent = index + 1;
      slot.appendChild(index2);
    }

    slot.title = hero || `${kind} ${index + 1}`;
    slot.addEventListener('click', (event) => {
      event.stopPropagation();
      openPicker({ side, slot: index, kind }, slot);
    });
    container.appendChild(slot);
  });
}

// Typing a name must not round-trip to Rust on every keystroke. Coalesce bursts
// into one write per slot, flushing on blur so nothing is lost.
const pendingNames = new Map();
function queuePlayerName(side, slot, value) {
  const key = `${side}:${slot}`;
  const entry = pendingNames.get(key) || { side, slot, timer: null };
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    pendingNames.delete(key);
    api.setPlayer(side, slot, value);
  }, 180);
  pendingNames.set(key, entry);
}

function flushPlayerName(side, slot, value) {
  const key = `${side}:${slot}`;
  const entry = pendingNames.get(key);
  if (entry) {
    clearTimeout(entry.timer);
    pendingNames.delete(key);
  }
  api.setPlayer(side, slot, value);
}

function renderPlayers(container, side, players, picks) {
  const focusedIndex = [...container.querySelectorAll('.name-input')].findIndex(
    (input) => input === document.activeElement
  );
  // Reuse the existing inputs when the count matches: rebuilding them on every
  // keystroke destroys focus and is the main source of typing lag.
  const reuse = container.children.length === players.length;

  players.forEach((name, index) => {
    let input = reuse ? container.children[index] : null;
    if (!input) {
      input = document.createElement('input');
      input.className = 'name-input';
      input.dataset.slot = String(index);
      input.addEventListener('input', () => {
        const slot = Number(input.dataset.slot);
        queuePlayerName(side, slot, input.value);
      });
      input.addEventListener('blur', () => {
        const slot = Number(input.dataset.slot);
        flushPlayerName(side, slot, input.value);
      });
      container.appendChild(input);
    }
    if (document.activeElement !== input) input.value = name || '';
    input.placeholder = picks[index] ? picks[index] : `Player ${index + 1}`;
  });

  while (container.children.length > players.length) {
    container.lastElementChild.remove();
  }

  if (focusedIndex >= 0) {
    container.children[focusedIndex]?.focus();
  }
}

function renderBoard(snapshot) {
  const turn = snapshot.turns[snapshot.turnIndex] || null;
  const activeSide = turn ? turn.side : null;
  const activeIndex = turn ? countPlaced(snapshot, turn.side, turn.action) : -1;

  renderSlots(el.blueBans, 'blue', 'ban', snapshot.blue.bans, null);
  renderSlots(el.redBans, 'red', 'ban', snapshot.red.bans, null);
  renderSlots(
    el.bluePicks,
    'blue',
    'pick',
    snapshot.blue.picks.map((p) => p || ''),
    activeSide === 'blue' && turn.action === 'pick' ? activeIndex : null
  );
  renderSlots(
    el.redPicks,
    'red',
    'pick',
    snapshot.red.picks.map((p) => p || ''),
    activeSide === 'red' && turn.action === 'pick' ? activeIndex : null
  );

  renderPlayers(el.bluePlayers, 'blue', snapshot.blue.players, snapshot.blue.picks);
  renderPlayers(el.redPlayers, 'red', snapshot.red.players, snapshot.red.picks);

  for (const side of ['blue', 'red']) {
    const turnSlot = activeSide === side ? activeIndex : null;
    if (turnSlot === null || !turn) continue;
    const container = turn.action === 'ban' ? (side === 'blue' ? el.blueBans : el.redBans) : side === 'blue' ? el.bluePicks : el.redPicks;
    const slot = container.children[turnSlot];
    if (slot) slot.classList.add('on-turn');
  }
}

function countPlaced(snapshot, side, action) {
  const team = snapshot[side];
  const list = action === 'ban' ? team.bans : team.picks;
  return list.filter(Boolean).length;
}

/* ---------- turn strip ---------- */
function renderTurn(snapshot) {
  const turn = snapshot.turns[snapshot.turnIndex];
  if (!turn) {
    el.turnSide.textContent = '—';
    el.turnSide.className = 'turn-side';
    el.turnAction.textContent = 'DONE';
    el.turnCount.textContent = '';
    return;
  }
  const isBlue = turn.side === 'blue';
  el.turnSide.textContent = isBlue ? 'BLUE' : 'RED';
  el.turnSide.className = 'turn-side ' + turn.side;
  el.turnAction.textContent = turn.action === 'ban' ? 'BAN' : 'PICK';
  el.turnCount.textContent = `${snapshot.turnIndex + 1} / ${snapshot.turns.length}`;
}

/* ---------- setup pane ---------- */
function renderSetup(snapshot) {
  const locked = Boolean(snapshot.series.locked);
  for (const button of el.modePicker.querySelectorAll('.mode-btn')) {
    button.classList.toggle('active', button.dataset.mode === snapshot.mode);
    button.disabled = locked && button.dataset.mode !== snapshot.mode;
  }
  el.modeLockNote.textContent = locked
    ? 'Đã khoá — đã có tướng trong series. Reset toàn bộ để đổi chế độ.'
    : 'Có thể đổi chế độ cho tới khi nhập tướng đầu tiên.';

  for (const button of el.bansPicker.querySelectorAll('button')) {
    button.classList.toggle('active', Number(button.dataset.bans) === snapshot.bansPerSide);
    button.disabled = locked;
  }

  el.turnPreview.innerHTML = '';
  snapshot.turns.forEach((turn, index) => {
    const chip = document.createElement('span');
    chip.className = 'tp' + (turn.side === 'red' ? ' red' : '');
    chip.textContent = `${turn.side === 'blue' ? 'B' : 'R'}${turn.action === 'ban' ? 'X' : 'P'}${index + 1}`;
    chip.title = `${turn.side} ${turn.action} (turn ${index + 1})`;
    el.turnPreview.appendChild(chip);
  });

  if (document.activeElement !== el.gameLabel) el.gameLabel.value = snapshot.gameLabel || '';

  const zoomPercent = Math.round((snapshot.zoom || 1) * 100);
  if (document.activeElement !== el.zoomRange) el.zoomRange.value = String(zoomPercent);
  el.zoomVal.textContent = `${zoomPercent}%`;
  el.transparentToggle.checked = Boolean(snapshot.transparent);

  renderLogoPreview(el.blueLogoPreview, snapshot.blue.logo);
  renderLogoPreview(el.redLogoPreview, snapshot.red.logo);
}

function renderLogoPreview(container, logo) {
  container.innerHTML = '';
  if (logo) {
    const img = document.createElement('img');
    img.src = logo;
    container.appendChild(img);
  }
}

/* ---------- series pane ---------- */
function renderSeriesPane(snapshot) {
  const series = snapshot.series;
  const total = (series.blueLocked || []).length + (series.mode === 'fearless' ? 0 : (series.redLocked || []).length);

  el.seriesHead.innerHTML = '';
  const modeSpan = document.createElement('span');
  modeSpan.textContent = `Mode: ${series.mode.toUpperCase()}`;
  const gamesSpan = document.createElement('span');
  gamesSpan.textContent = `Games locked: ${snapshot.history.length}`;
  const totalSpan = document.createElement('span');
  totalSpan.textContent = `Heroes locked: ${total}`;
  el.seriesHead.append(modeSpan, gamesSpan, totalSpan);

  el.seriesBody.innerHTML = '';
  if (series.mode === 'free') {
    el.seriesBody.innerHTML =
      '<p class="card-note">Chế độ FREE — không có series ban. Đổi sang GLOBAL/FEARLESS trong tab Setup.</p>';
    return;
  }

  const groups =
    series.mode === 'fearless'
      ? [['UNAVAILABLE', series.blueLocked || []]]
      : [
          ['BLUE LOCKED', series.blueLocked || []],
          ['RED LOCKED', series.redLocked || []],
        ];

  for (const [title, heroes] of groups) {
    const wrap = document.createElement('div');
    const heading = document.createElement('div');
    heading.className = 'hist-group-title';
    heading.textContent = `${title} · ${heroes.length}`;
    wrap.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'hist-grid';
    for (const name of heroes) {
      const tile = document.createElement('div');
      tile.className = 'hist-hero';
      tile.title = name;
      const hero = findHero(name);
      if (hero) {
        const img = document.createElement('img');
        img.src = hero.icon;
        img.alt = name;
        tile.appendChild(img);
      }
      grid.appendChild(tile);
    }
    wrap.appendChild(grid);
    el.seriesBody.appendChild(wrap);
  }
}

/* ---------- status ---------- */
function renderStatus(snapshot) {
  el.status.innerHTML = '';
  const modeChip = document.createElement('span');
  modeChip.className = 'status-chip';
  modeChip.textContent = snapshot.mode.toUpperCase();
  const scoreChip = document.createElement('span');
  scoreChip.className = 'status-chip';
  scoreChip.textContent = `${snapshot.blue.score} — ${snapshot.red.score}`;
  const gameChip = document.createElement('span');
  gameChip.className = 'status-chip';
  gameChip.textContent = snapshot.gameLabel || 'GAME';
  el.status.append(modeChip, scoreChip, gameChip);
  if (snapshot.series.locked) {
    const lockChip = document.createElement('span');
    lockChip.className = 'status-chip warn';
    lockChip.textContent = 'MODE LOCKED';
    el.status.appendChild(lockChip);
  }
}

/* ---------- custom heroes pane ---------- */
const heroForm = {
  name: $('hero-name'),
  icon: null,
  pick: null,
  note: $('hero-form-note'),
  list: $('custom-hero-list'),
};

function setHeroNote(message, isError) {
  heroForm.note.textContent = message || '';
  heroForm.note.style.color = isError ? '#ff8f9e' : '#ffcf6e';
}

function setImagePreview(kind, dataUrl) {
  const img = $(`hero-${kind}-preview`);
  const hint = $(`hero-${kind}-hint`);
  if (dataUrl) {
    img.src = dataUrl;
    img.hidden = false;
    hint.hidden = true;
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    hint.hidden = false;
  }
}

function readImageFile(file, onReady) {
  if (!file || !file.type.startsWith('image/')) {
    setHeroNote('Tệp không phải ảnh.', true);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => onReady(String(reader.result));
  reader.onerror = () => setHeroNote('Không đọc được ảnh.', true);
  reader.readAsDataURL(file);
}

function wireImageField(kind, dragTarget) {
  const fileInput = $(`hero-${kind}-file`);
  const chooseButton = $(`hero-${kind}-choose`);

  chooseButton.addEventListener('click', () => fileInput.click());
  dragTarget.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    readImageFile(file, (dataUrl) => {
      heroForm[kind] = dataUrl;
      setImagePreview(kind, dataUrl);
      setHeroNote('');
    });
  });

  dragTarget.addEventListener('dragover', (event) => {
    event.preventDefault();
    dragTarget.classList.add('drag-over');
  });
  dragTarget.addEventListener('dragleave', () => dragTarget.classList.remove('drag-over'));
  dragTarget.addEventListener('drop', (event) => {
    event.preventDefault();
    dragTarget.classList.remove('drag-over');
    const file = event.dataTransfer?.files?.[0];
    readImageFile(file, (dataUrl) => {
      heroForm[kind] = dataUrl;
      setImagePreview(kind, dataUrl);
      setHeroNote('');
    });
  });
}

wireImageField('icon', $('hero-icon-drop'));
wireImageField('pick', $('hero-pick-drop'));

$('hero-save').addEventListener('click', () => {
  const name = heroForm.name.value.trim();
  if (!name) {
    setHeroNote('Nhập tên tướng trước.', true);
    heroForm.name.focus();
    return;
  }
  if (!heroForm.icon || !heroForm.pick) {
    setHeroNote('Cần cả hình đại diện và hình pick.', true);
    return;
  }
  api.upsertCustomHero(name, heroForm.icon, heroForm.pick);
  setHeroNote(`Đã lưu "${name}".`);
});

$('hero-reset').addEventListener('click', () => {
  heroForm.name.value = '';
  heroForm.icon = null;
  heroForm.pick = null;
  setImagePreview('icon', null);
  setImagePreview('pick', null);
  setHeroNote('');
});

function renderCustomHeroes() {
  const heroes = getConfig()?.customHeroes || [];
  heroForm.list.innerHTML = '';

  if (!heroes.length) {
    const empty = document.createElement('div');
    empty.className = 'custom-hero-empty';
    empty.textContent = 'Chưa có tướng tuỳ chỉnh nào.';
    heroForm.list.appendChild(empty);
    return;
  }

  for (const hero of heroes) {
    const row = document.createElement('div');
    row.className = 'custom-hero';

    const img = document.createElement('img');
    img.src = hero.icon;
    img.alt = hero.name;
    row.appendChild(img);

    const name = document.createElement('span');
    name.className = 'custom-hero-name';
    name.textContent = hero.name;
    row.appendChild(name);

    const remove = document.createElement('button');
    remove.className = 'btn small danger';
    remove.textContent = 'Xoá';
    remove.addEventListener('click', () => api.removeCustomHero(hero.name));
    row.appendChild(remove);

    heroForm.list.appendChild(row);
  }
}

/* ---------- folder hero pack ---------- */
const folderList = $('folder-hero-list');
const folderPath = $('heroes-folder-path');
const folderNote = $('heroes-scan-note');
let folderPathLoaded = false;

function renderFolderHeroes() {
  // Config carries raw filesystem paths; icons must go through the asset
  // protocol or the webview cannot load them.
  const heroes = normaliseFolderHeroes(getConfig()?.folderHeroes);
  folderList.innerHTML = '';

  if (!heroes.length) {
    const empty = document.createElement('div');
    empty.className = 'custom-hero-empty';
    empty.textContent = 'Thư mục trống — chưa tìm thấy ảnh tướng nào.';
    folderList.appendChild(empty);
    return;
  }

  const summary = document.createElement('div');
  summary.className = 'custom-hero-empty';
  summary.textContent = `Đã nạp ${heroes.length} tướng từ thư mục.`;
  folderList.appendChild(summary);

  for (const hero of heroes) {
    const row = document.createElement('div');
    row.className = 'custom-hero';

    const img = document.createElement('img');
    img.src = hero.icon;
    img.alt = hero.name;
    img.onerror = () => {
      img.style.opacity = '0.25';
    };
    row.appendChild(img);

    const name = document.createElement('span');
    name.className = 'custom-hero-name';
    name.textContent = hero.name;
    row.appendChild(name);

    const tag = document.createElement('span');
    tag.className = 'asset-badge';
    tag.textContent = 'THƯ MỤC';
    row.appendChild(tag);

    folderList.appendChild(row);
  }
}

$('heroes-rescan').addEventListener('click', async () => {
  if (!folderPathLoaded) {
    folderPathLoaded = true;
    const path = await api.heroesFolder();
    if (path) folderPath.textContent = path;
  }
  const count = await api.rescanHeroes();
  folderNote.textContent = `Đã quét: ${count ?? 0} tướng.`;
});

/* ---------- assets pane ---------- */
let assetListBuilt = false;

function buildAssetList() {
  if (assetListBuilt) return;
  assetListBuilt = true;

  const list = $('asset-list');
  for (const slot of ASSET_SLOTS) {
    const row = document.createElement('div');
    row.className = 'asset-row';
    row.dataset.key = slot.key;

    const preview = document.createElement('div');
    preview.className = 'asset-preview';
    row.appendChild(preview);

    const meta = document.createElement('div');
    meta.className = 'asset-meta';
    const label = document.createElement('div');
    label.className = 'asset-label';
    label.textContent = slot.label;
    const key = document.createElement('div');
    key.className = 'asset-key';
    key.textContent = slot.key;
    meta.append(label, key);
    row.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'asset-actions';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => api.setAsset(slot.key, String(reader.result));
      reader.readAsDataURL(file);
    });

    const choose = document.createElement('button');
    choose.className = 'btn small';
    choose.textContent = 'Thay ảnh';
    choose.addEventListener('click', () => fileInput.click());

    const reset = document.createElement('button');
    reset.className = 'btn small ghost';
    reset.textContent = 'Mặc định';
    reset.addEventListener('click', () => api.setAsset(slot.key, null));

    actions.append(fileInput, choose, reset);
    row.appendChild(actions);
    list.appendChild(row);
  }
}

function renderAssets() {
  buildAssetList();
  const overrides = getConfig()?.assets || {};
  for (const row of $('asset-list').children) {
    const key = row.dataset.key;
    const overridden = Boolean(overrides[key]);
    row.querySelector('.asset-preview').style.backgroundImage = `url("${assetUrl(overrides, key)}")`;

    const meta = row.querySelector('.asset-meta');
    let badge = meta.querySelector('.asset-badge');
    if (overridden && !badge) {
      badge = document.createElement('span');
      badge.className = 'asset-badge overridden';
      badge.textContent = 'ĐÃ THAY';
      meta.querySelector('.asset-label').appendChild(badge);
    } else if (!overridden && badge) {
      badge.remove();
    }
  }
}

/* ---------- main render ---------- */
// Cheap change detection: comparing a few primitives beats stringifying the
// whole snapshot (which now includes player names and history) on every push.
const seen = {
  mode: null,
  bans: null,
  turn: null,
  label: null,
  zoom: null,
  transparent: null,
  blueName: null,
  redName: null,
  blueScore: null,
  redScore: null,
  bluePicks: null,
  redPicks: null,
  blueBans: null,
  redBans: null,
  bluePlayers: null,
  redPlayers: null,
  history: null,
};

function changed(key, value) {
  const next = JSON.stringify(value);
  if (seen[key] === next) return false;
  seen[key] = next;
  return true;
}

function render(snapshot) {
  if (!snapshot) return;
  state = snapshot;

  const boardChanged =
    changed('bluePicks', snapshot.blue.picks) ||
    changed('redPicks', snapshot.red.picks) ||
    changed('blueBans', snapshot.blue.bans) ||
    changed('redBans', snapshot.red.bans) ||
    changed('bluePlayers', snapshot.blue.players) ||
    changed('redPlayers', snapshot.red.players);

  if (document.activeElement !== el.blueName) el.blueName.value = snapshot.blue.name || '';
  if (document.activeElement !== el.redName) el.redName.value = snapshot.red.name || '';
  el.blueScore.textContent = String(snapshot.blue.score);
  el.redScore.textContent = String(snapshot.red.score);

  renderTurn(snapshot);
  // Rebuilding the whole board on every keystroke is what makes the hub feel
  // sluggish while typing names, so only touch it when the board changed.
  if (boardChanged) renderBoard(snapshot);

  if (
    changed('mode', snapshot.mode) ||
    changed('bans', snapshot.bansPerSide) ||
    changed('label', snapshot.gameLabel) ||
    changed('zoom', snapshot.zoom) ||
    changed('transparent', snapshot.transparent)
  ) {
    renderSetup(snapshot);
  }

  if (changed('history', snapshot.history)) renderSeriesPane(snapshot);
  renderStatus(snapshot);
}

/** Everything driven by config rather than session state. */
function renderConfigPanes() {
  renderCustomHeroes();
  renderFolderHeroes();
  renderAssets();
}

/* ---------- events ---------- */
el.blueName.addEventListener('change', () => api.updateTeams(el.blueName.value, el.redName.value));
el.redName.addEventListener('change', () => api.updateTeams(el.blueName.value, el.redName.value));

document.querySelectorAll('[data-score]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!state) return;
    const side = button.dataset.score;
    const delta = Number(button.dataset.delta);
    const next = Math.max(0, (state[side].score || 0) + delta);
    api.setScore(side, next);
  });
});

document.querySelectorAll('[data-winner]').forEach((button) => {
  button.addEventListener('click', () => api.lockGame(button.dataset.winner));
});

$('undo-lock').addEventListener('click', () => api.undoLock());
$('reset-board').addEventListener('click', () => api.resetBoard());
$('swap-sides').addEventListener('click', () => api.swapSides());
$('next-turn').addEventListener('click', () => api.nextTurn());
$('prev-turn').addEventListener('click', () => api.prevTurn());

el.modePicker.addEventListener('click', (event) => {
  const button = event.target.closest('.mode-btn');
  if (!button || button.disabled) return;
  api.setMode(button.dataset.mode);
});

el.bansPicker.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  api.setBansPerSide(Number(button.dataset.bans));
});

el.gameLabel.addEventListener('change', () => api.setGameLabel(el.gameLabel.value));

el.zoomRange.addEventListener('input', () => {
  const value = Number(el.zoomRange.value);
  el.zoomVal.textContent = `${value}%`;
  api.setZoom(value / 100, el.transparentToggle.checked);
});

el.transparentToggle.addEventListener('change', () => {
  const zoom = Number(el.zoomRange.value) / 100;
  api.setZoom(zoom, el.transparentToggle.checked);
});

document.querySelectorAll('[data-window]').forEach((button) => {
  button.addEventListener('click', () => {
    api.showWindow(button.dataset.window, button.dataset.visible === 'true');
  });
});

/* logo import */
function wireLogo(side) {
  const fileInput = $(`${side}-logo-file`);
  const chooseButton = document.querySelector(`[data-logo="${side}"]`);
  const clearButton = document.querySelector(`[data-logo-clear="${side}"]`);

  chooseButton.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => api.setLogo(side, String(reader.result));
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  clearButton.addEventListener('click', () => api.setLogo(side, null));
}

wireLogo('blue');
wireLogo('red');

/* quit flows */
function showQuitModal() {
  el.quitModal.classList.add('show');
}
function hideQuitModal() {
  el.quitModal.classList.remove('show');
}

el.quitModal.addEventListener('click', (event) => {
  const button = event.target.closest('[data-modal]');
  if (!button) {
    if (event.target === el.quitModal) hideQuitModal();
    return;
  }
  const action = button.dataset.modal;
  hideQuitModal();
  if (action === 'quit') api.quit();
});

$('quit-clear').addEventListener('click', () => showQuitModal());
$('undo-from-series').addEventListener('click', () => api.undoLock());
$('reset-all').addEventListener('click', () => api.resetAll());

listen('quit-requested', () => showQuitModal());
listen('reject', (message) => toast(message));

subscribe(render);
subscribeConfig(() => renderConfigPanes());
boot();
