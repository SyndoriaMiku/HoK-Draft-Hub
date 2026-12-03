const fs = require('fs');
const path = require('path');

const assetDir = 'E:/Code/HoK Draft WebApp/Assets';
const root = 'E:/Code/HoK-Draft-Hub';
const icons = fs.readdirSync(path.join(assetDir, 'HeroIcon')).filter((f) => f.endsWith('.png'));
const picks = fs.readdirSync(path.join(assetDir, 'HeroPick')).filter((f) => f.endsWith('.png'));

const deco = (f) => f.replace(/^180px-/, '').replace(/_Hero_Icon\.png$/, '').replace(/_/g, ' ');
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const pickMap = new Map(picks.map((f) => [norm(f.replace(/\.png$/, '')), f]));

const rows = icons
  .map((f) => {
    const name = deco(f);
    const pick = pickMap.get(norm(name));
    return {
      name,
      icon: `Assets/HeroIcon/${f}`,
      pick: pick ? `Assets/HeroPick/${pick}` : `Assets/HeroIcon/${f}`,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const lines = rows
  .map((r) => `  ${JSON.stringify(r)},`)
  .join('\n');

const out = `// Generated from Assets/HeroIcon + Assets/HeroPick filenames by scripts/gen-heroes.js
export const HEROES = [
${lines}
];

export const HERO_BY_NAME = new Map(HEROES.map((h) => [h.name.toLowerCase(), h]));

export function findHero(name) {
  return HERO_BY_NAME.get(String(name || '').trim().toLowerCase()) || null;
}
`;

fs.writeFileSync(path.join(root, 'src/shared/heroes.js'), out);
console.log('heroes:', rows.length);
