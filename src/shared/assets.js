/**
 * Overlay art registry.
 *
 * Every piece of art the overlays use is declared here with a bundled default
 * and a CSS variable name. Replacing an asset later means either dropping a new
 * file in `Assets/` and changing `default` below, or letting the operator upload
 * a replacement in the hub — no markup or stylesheet edits required.
 *
 * `path` stylesheets (draft.css / series.css) read the CSS variable, so an
 * override applies everywhere that art is painted.
 */
export const ASSET_SLOTS = [
  { key: 'bar', label: 'Nền thanh draft', cssVar: '--art-bar', default: 'Assets/Other/Background.png' },
  { key: 'center', label: 'Khối giữa (giải đấu)', cssVar: '--art-center', default: 'Assets/Other/Tournamentinfo.png' },
  { key: 'ban', label: 'Khung ban', cssVar: '--art-ban', default: 'Assets/Other/ban.png' },
  { key: 'pick', label: 'Khung pick', cssVar: '--art-pick', default: 'Assets/Other/pickbg.png' },
  { key: 'bluePlate', label: 'Bảng tên Blue', cssVar: '--art-blue-plate', default: 'Assets/Other/bluesidename.png' },
  { key: 'redPlate', label: 'Bảng tên Red', cssVar: '--art-red-plate', default: 'Assets/Other/redsidename.png' },
  { key: 'score', label: 'Nền điểm', cssVar: '--art-score', default: 'Assets/Other/scorebackground.png' },
];

export const ASSET_SLOT_BY_KEY = new Map(ASSET_SLOTS.map((slot) => [slot.key, slot]));

/** Effective URL for a slot, honouring an operator override. */
export function assetUrl(overrides, key) {
  const slot = ASSET_SLOT_BY_KEY.get(key);
  if (!slot) return '';
  const override = overrides?.[key];
  return override && String(override).trim() ? override : slot.default;
}

/**
 * Pushes every override onto :root as a CSS custom property, so stylesheets
 * pick it up through `var(--art-*)`. Called by each window on every state push.
 */
export function applyAssetOverrides(overrides) {
  const root = document.documentElement;
  for (const slot of ASSET_SLOTS) {
    const url = assetUrl(overrides, slot.key);
    root.style.setProperty(slot.cssVar, `url("${url}")`);
  }
}
