# HoK Draft Hub

**v0.2a** — broadcast drafting tool for Honor of Kings tournaments, built with
Rust + Tauri 2. Three native windows, no browser required.

| Window | Purpose |
| --- | --- |
| **Control Hub** | Operator console — teams, picks, bans, scores, series mode |
| **Draft Overlay** | The 1762×300 art bar for stream: teams, scores, picks, bans, turn arrow |
| **Series Ban** | Heroes locked by GLOBAL / FEARLESS across previous games |

## Quick start

```powershell
npm install          # Tauri CLI
npm run dev          # debug build with hot reload
npm run build:portable   # single .exe, no installer
npm run build            # NSIS installer
```

Portable folder release (this is the one to hand out):

```powershell
powershell -File scripts\package-portable.ps1 -Build
```

Produces `dist-portable/HoK-Draft-Hub/`:

```
HoK Draft Hub.exe
heroes/           224 images (112 heroes) seeded from bundled art
README.txt        operator notes
```

The recipient can drop more art into `heroes/` and press
*Tướng → Quét lại thư mục* — no rebuild, no source needed. ~37 MB total.

> Rust is required to build. The bundled `src/` frontend is plain HTML/CSS/ES
> modules — no bundler, no npm build step.

## Series modes

The mode is chosen in **Setup** and locks as soon as the first hero is entered.

| Mode | Cross-game rule |
| --- | --- |
| `FREE` | No locks. Every game starts from the full roster. |
| `GLOBAL` | A team may not re-pick a hero **it** picked in an earlier game. |
| `FEARLESS` | Neither team may re-pick **any** hero picked in an earlier game. |

Within a single game, duplicates are always blocked regardless of mode — a hero
cannot appear twice on one team, nor on both teams. Bans are per-game and never
carry across games, so only **picks** feed the series pool.

## Adding heroes

Two ways, both without rebuilding:

**1. The `heroes/` folder (recommended for sharing).** Drop images next to the
`.exe` in the portable folder, then *Tướng → Quét lại thư mục*:

```
heroes/
  Arthur_icon.png     square portrait
  Arthur_pick.png     tall splash art
  Solo.png            one file used as both
```

Both an icon and a pick are required. Underscores become spaces in the hero name.

**2. The Tướng tab form.** Adds a hero at runtime — name, square icon, and tall
pick art. Saved immediately and stored in the session file. Saving a name that
already exists (case-insensitive) replaces that hero, so the same form doubles
as an art override.

The drop zones accept a click, a file picker, or a drag-and-drop.

## Replacing overlay art

The **Assets** tab replaces each piece of overlay art: bar background, center
panel, ban/pick frames, team name plates, and the score backing. This is the
extension point for future asset swaps — you do **not** need to touch markup or
CSS.

Every slot is declared in `src/shared/assets.js`:

```js
{ key: 'bar', label: 'Nền thanh draft', cssVar: '--art-bar', default: 'Assets/Other/Background.png' }
```

Each `cssVar` is painted by `draft.css`, and an operator upload overrides it at
runtime. So swapping art permanently means either:

- **bundled** — drop the new file in `Assets/Other/` and change `default` in
  `assets.js`; or
- **per-session** — upload it in the Assets tab, which embeds it in the session.

Both paths flow through the same CSS variable, so the overlay needs no code
change either way. Adding a *new* slot is one entry in `ASSET_SLOTS` plus one
`var(--art-*)` reference wherever it should paint.

Custom heroes and asset overrides are configuration: `Reset toàn bộ` clears the
draft and series history but keeps them.

## Turn order

The arrow on the Draft overlay points at the side whose turn it is, and advances
only when you enter a hero for that side (corrections never derail it). `Prev` /
`Next` remain available for manual control.

Bans per side are configurable (4 or 5) and generate the turn sequence:

**4 bans — 18 turns**

```
b ban, r ban, b ban, r ban
b pick, r pick, r pick, b pick, b pick, r pick
r ban, b ban, r ban, b ban
r pick, b pick, b pick, r pick
```

**5 bans — 20 turns**

```
b ban, r ban, b ban, r ban
b pick, r pick, r pick, b pick, b pick, r pick
r ban, b ban, r ban, b ban, r ban, b ban
r pick, b pick, b pick, r pick
```

Both sequences are covered by tests in `src-tauri/src/state.rs`.

## Operator workflow

1. **Setup** — pick mode, ban count, team names, logos, game label.
2. **Draft** — click a slot, search a hero, pick it. The turn arrow follows.
3. End of game — `Blue thắng game` / `Red thắng game` scores the win, commits
   the board into series history, clears the board, and bumps `GAME n`.
4. `Undo game` reverses the last commit, restoring that board and score.

## Behaviour notes

- **Timer** — deferred. The overlay shows only the turn arrow; no countdown.
- **Zoom** — 50–150% from the Overlay tab, applied to both overlay windows.
- **Transparency** — overlays use a real transparent window. Unticking
  "Nền trong suốt" switches to the legacy `#00ff62` chroma key for OBS.
- **Windows** — normal, framed, not always-on-top, visible in the taskbar.
  The two overlays are **fixed size** (art has a fixed pixel layout) and can be
  dragged but not resized. Closing an overlay hides it; the hub can show it again.
- **Font** — player names use Inter 500/600/700, bundled under
  `Assets/Font/` so Vietnamese diacritics render on any machine. Regenerate with
  `node scripts/fetch-fonts.js`, verify coverage with `node scripts/verify-font.js`.
- **Persistence** — two separate files under
  `%APPDATA%\com.hokdrafter.hub\HoK Draft Hub\`:
  - `session.json` — teams, picks, bans, scores, series history. Autosaved
    ~500 ms after any change and restored on launch **only after an unclean
    exit** (crash, kill, power loss).
  - `config.json` — custom heroes and overlay art. Never cleared by a quit, so
    your additions survive every restart.

  A deliberate quit writes a `clean-exit` marker, deletes the session, and the
  next launch starts on a blank board. Config still loads.
- **Quit** — closing the hub asks first; everything then starts blank next time.

## Layout

```
src/                # frontend, served directly as the Tauri dist
  hub.html|css|js   # Control Hub (Setup / Draft / Overlay / Series / Tướng / Assets)
  draft.html|css|js # Draft overlay
  series.html|css|js# Series Ban overlay
  shared/           # api bridge, state store, asset registry, hero catalog
  Assets/           # fonts, hero icons/picks, overlay art
src-tauri/src/
  state.rs          # pure draft model: modes, turn order, history, availability.
                    # `AppState` is the session; `Config` holds custom heroes and
                    # art overrides so large base64 never rides along with a pick.
  lib.rs            # window management, commands, autosave, clean-exit marker
scripts/
  gen-heroes.js        # rebuild src/shared/heroes.js from Assets filenames
  make-icon.ps1        # regenerate the 1024px app icon source
  fetch-fonts.js       # download bundled Inter weights
  verify-font.js       # assert Vietnamese glyph coverage in the bundled fonts
  package-portable.ps1 # assemble the folder release with a seeded heroes/ pack
```

`src/shared/heroes.js` is generated from the asset filenames — run
`npm run heroes` after adding hero art rather than editing the file. Runtime
heroes added through the Tướng tab layer on top without touching that file.

## Performance notes

Measured on the debug build (release is faster):

- first window visible ~0.3 s, all three ~1.1 s
- `place_hero` ~1.8 ms, `set_player` ~1.4 ms round-trip
- per-pick broadcast payload ~1.1 KB

What keeps it that way:

- **Config is a separate channel.** Custom heroes and art overrides (base64)
  travel on `config`, never on `state`, so a pick or ban does not re-send
  megabytes to all three windows.
- **Autosave never holds the lock during disk I/O.** It clones the snapshot
  under the lock, releases it, then writes.
- **The hub renders by diff.** It compares a handful of fields instead of
  stringifying the whole snapshot, and only rebuilds the board when the board
  actually changed.
- **Player inputs are reused, not rebuilt**, and name edits are debounced
  (~180 ms, flushed on blur). Rebuilding on every keystroke was what made typing
  feel laggy and drop focus.
- **Overlays animate per-slot.** Only the slot whose hero changed animates,
  detected via `getAnimations()` rather than CSS class state.

## Tests

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

Covers turn order for both ban counts, duplicate rules, per-mode locking,
game locking/undo, mode immutability, slot reassignment, custom-hero
upsert/remove/validation, asset overrides, and `heroes/` folder scanning
(icon+pick pairing, single-file heroes, incomplete heroes, non-images).
