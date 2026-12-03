import { api, listen } from './api.js';
import { setCustomHeroes } from './heroes.js';
import { applyAssetOverrides } from './assets.js';
import { normaliseFolderHeroes } from './folder-heroes.js';

let current = null;
let config = null;
const subscribers = new Set();
const configSubscribers = new Set();

export function subscribe(fn) {
  subscribers.add(fn);
  if (current) fn(current);
  return () => subscribers.delete(fn);
}

export function subscribeConfig(fn) {
  configSubscribers.add(fn);
  return () => configSubscribers.delete(fn);
}

export function getConfig() {
  return config;
}

/**
 * Config (custom heroes + overlay art) arrives on its own channel, so a pick
 * or ban never re-sends embedded base64 art to every window.
 */
function applyConfig(next) {
  config = next || {};
  // Explicit operator heroes win, then the folder pack, then bundled art.
  setCustomHeroes([
    ...normaliseFolderHeroes(config.folderHeroes),
    ...(config.customHeroes || []),
  ]);
  applyAssetOverrides(config.assets);
  for (const fn of configSubscribers) {
    try {
      fn(config);
    } catch (err) {
      console.error('[hok] config subscriber failed', err);
    }
  }
}

function publish(next) {
  current = next;
  for (const fn of subscribers) {
    try {
      fn(next);
    } catch (err) {
      console.error('[hok] subscriber failed', err);
    }
  }
}

export async function boot() {
  const [initial, initialConfig] = await Promise.all([api.getState(), api.getConfig()]);
  applyConfig(initialConfig);
  if (initial) publish(initial);

  await listen('config', (payload) => applyConfig(payload));
  await listen('state', (payload) => publish(payload));
  return current;
}

export function getState() {
  return current;
}
