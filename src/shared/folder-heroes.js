/**
 * Folder-pack heroes.
 *
 * Heroes found in `<exe dir>/heroes` arrive as absolute Windows paths. Tauri
 * serves them through the asset protocol, so each path is converted with
 * `convertFileSrc` before it can be used in an <img>. Browsers (dev server)
 * fall back to a plain file URL for the same string.
 */

const assetBase = (() => {
  const core = window.__TAURI__?.core;
  return typeof core?.convertFileSrc === 'function' ? core.convertFileSrc : null;
})();

export function toAssetUrl(path) {
  if (!path) return '';
  if (/^(data:|blob:|https?:)/i.test(path)) return path;
  if (assetBase) return assetBase(path);
  return 'file:///' + String(path).replace(/\\/g, '/').replace(/^\/+/, '');
}

export function normaliseFolderHeroes(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((h) => h && h.name)
    .map((h) => ({
      name: h.name,
      icon: toAssetUrl(h.icon),
      pick: toAssetUrl(h.pick),
    }));
}
