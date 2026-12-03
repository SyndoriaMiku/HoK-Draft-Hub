const tauri = window.__TAURI__ || {};
const invokeRaw = tauri.core?.invoke;
const listenRaw = tauri.event?.listen;

export const hasTauri = Boolean(invokeRaw);

export function invoke(cmd, args = {}) {
  if (!invokeRaw) {
    console.warn(`[hok] no tauri runtime; dropped ${cmd}`);
    return Promise.resolve(null);
  }
  return invokeRaw(cmd, args);
}

export function listen(event, handler) {
  if (!listenRaw) return Promise.resolve(() => {});
  return listenRaw(event, (payload) => handler(payload.payload));
}

export const api = {
  getState: () => invoke('get_state'),
  getConfig: () => invoke('get_config'),
  setMode: (mode) => invoke('set_mode', { mode }),
  setBansPerSide: (bans) => invoke('set_bans_per_side', { bans }),
  updateTeams: (blueName, redName) => invoke('update_teams', { blueName, redName }),
  setLogo: (side, logo) => invoke('set_logo', { side, logo }),
  setScore: (side, score) => invoke('set_score', { side, score }),
  setPlayer: (side, slot, name) => invoke('set_player', { side, slot, name }),
  setGameLabel: (label) => invoke('set_game_label', { label }),
  setZoom: (zoom, transparent) => invoke('set_zoom', { zoom, transparent }),
  placeHero: (side, slot, kind, hero) => invoke('place_hero', { side, slot, kind, hero }),
  nextTurn: () => invoke('next_turn'),
  prevTurn: () => invoke('prev_turn'),
  swapSides: () => invoke('swap_sides'),
  swapSlots: (side, a, b) => invoke('swap_slots', { side, a, b }),
  lockGame: (winner) => invoke('lock_game', { winner }),
  undoLock: () => invoke('undo_lock'),
  resetBoard: () => invoke('reset_board'),
  resetAll: () => invoke('reset_all'),
  showWindow: (label, visible) => invoke('show_window', { label, visible }),
  quit: () => invoke('quit_app'),
  upsertCustomHero: (name, icon, pick) => invoke('upsert_custom_hero', { name, icon, pick }),
  removeCustomHero: (name) => invoke('remove_custom_hero', { name }),
  setAsset: (key, data) => invoke('set_asset', { key, data }),
  rescanHeroes: () => invoke('rescan_heroes'),
  heroesFolder: () => invoke('heroes_folder'),
};
