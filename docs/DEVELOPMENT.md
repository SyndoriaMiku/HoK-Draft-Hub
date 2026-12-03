# Development guide

Technical reference for building, packaging, and modifying HoK Draft Hub.
For end-user instructions, see the [README](../README.md).

## Stack

Rust + Tauri 2. The frontend in `src/` is plain HTML/CSS/ES modules served
directly as the Tauri dist — no bundler, no npm build step. Rust is required to
build.

**Current version:** `0.2.0-alpha`

## Build

```powershell
npm install              # Tauri CLI
npm run dev              # debug build with hot reload
npm run build:portable   # single .exe, no installer
npm run build            # NSIS installer
```

Portable folder release:

```powershell
powershell -File scripts\package-portable.ps1 -Build
```

Produces `dist-portable/HoK-Draft-Hub/`:

```
HoK Draft Hub.exe
heroes/           224 images (112 heroes) seeded from bundled art
README.txt        operator notes
```

~37 MB total. The recipient can drop more art into `heroes/` and press
*Heroes → Quét lại thư mục* — no rebuild, no source needed.

## Series modes

Chosen in **Setup**, locks as soon as the first hero is entered.

| Mode | Cross-game rule |
| --- | --- |
| `FREE` | No locks. Every game starts from the full roster. |
| `GLOBAL` | A team may not re-pick a hero **it** picked in an earlier game. |
| `FEARLESS` | Neither team may re-pick **any** hero picked in an earlier game. |

Within a single game, duplicates are always blocked regardless of mode. Bans are
per-game and never carry across games, so only **picks** feed the series pool.

## Turn order

The arrow follows the side on turn and advances only when a hero is entered for
that side (corrections never derail it). `Prev` / `Next` remain available.

Bans per side are configurable (4 or 5) and generate the sequence:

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

## Hero catalogue

Two layers, both without rebuilding:

**1. The `heroes/` folder** beside the executable, scanned at startup and on
demand:

```
heroes/
  Arthur_icon.png     square portrait
  Arthur_pick.png     tall splash art
  Solo.png            one file used as both
```

Both an icon and a pick are required. Underscores become spaces in the name.
Bare `Name.png` serves as both. Discovery is `scan_hero_dir()` in `lib.rs`.

**2. The Heroes tab form** adds a hero at runtime, stored in `config.json`.
Saving an existing name (case-insensitive) replaces it, so the form doubles as an
art override.

`src/shared/heroes.js` is the bundled catalogue, generated from asset filenames —
run `npm run heroes` after adding art rather than editing it by hand. Custom and
folder heroes layer on top at runtime via `setCustomHeroes()`.

## Overlay art registry

The **Assets** tab replaces overlay art at runtime. Every slot is declared in
`src/shared/assets.js`:

```js
{ key: 'bar', label: 'Nền thanh draft', cssVar: '--art-bar', default: 'Assets/Other/Background.png' }
```

Each `cssVar` is painted by `draft.css`; an operator upload overrides it. Swapping
art permanently means either:

- **bundled** — drop the file in `Assets/Other/` and change `default`; or
- **per-session** — upload in the Assets tab, which embeds it in the config.

Both paths flow through the same CSS variable, so no markup or CSS change is
needed. Adding a *new* slot is one `ASSET_SLOTS` entry plus one `var(--art-*)`
reference.

## State model

`state.rs` separates two concerns:

- **`AppState`** — the session: mode, turn index, teams, picks, bans, scores,
  history. This is what gets broadcast on `state` events.
- **`Config`** — custom heroes, art overrides, folder heroes. Broadcast on the
  separate `config` event.

The split exists because embedded base64 art is large; keeping it out of
`AppState` means a pick or ban does not re-send it to all three windows.

### Persistence

Two files under `%APPDATA%\com.hokdrafter.hub\HoK Draft Hub\`:

| File | Contents | Cleared on quit |
| --- | --- | --- |
| `session.json` | Teams, picks, bans, scores, series history | yes |
| `config.json` | Custom heroes, art overrides | no |

A deliberate quit writes a `clean-exit` marker, deletes the session, and the next
launch starts blank. A crash leaves no marker, so the session is restored. Config
always loads.

## Behaviour notes

- **Timer** — not implemented. The overlay shows only the turn arrow.
- **Zoom** — 50–150% from the Overlay tab, applied to both overlay windows.
- **Transparency** — real transparent window by default. Unticking
  "Nền trong suốt" switches to the legacy `#00ff62` chroma key for OBS.
- **Windows** — normal, framed, not always-on-top, visible in the taskbar. Both
  overlays are **fixed size** (art has a fixed pixel layout) and draggable but not
  resizable. Closing an overlay hides it; the hub can show it again.
- **Font** — player names use Inter 500/600/700 bundled under `Assets/Font/`.
  Regenerate with `node scripts/fetch-fonts.js`; verify coverage with
  `node scripts/verify-font.js`.

## Performance notes

Measured on the debug build (release is faster):

- first window visible ~0.3 s, all three ~1.1 s
- `place_hero` ~1.8 ms, `set_player` ~1.4 ms round-trip
- per-pick broadcast payload ~1.1 KB

What keeps it that way:

- **Config is a separate channel** (see above), so picks never carry base64 art.
- **Autosave releases the lock before writing** — it clones the snapshot under
  the lock, drops it, then does disk I/O.
- **The hub renders by diff** — it compares a handful of fields instead of
  stringifying the whole snapshot, and only rebuilds the board when it changed.
- **Player inputs are reused, not rebuilt**, and name edits are debounced
  (~180 ms, flushed on blur). Rebuilding on every keystroke dropped focus.
- **Overlays animate per-slot** — only the slot whose hero changed animates,
  detected via `getAnimations()` rather than CSS class state.

## Project layout

```
src/                # frontend, served directly as the Tauri dist
  hub.html|css|js   # Control Hub (Setup / Draft / Overlay / Series / Heroes / Assets)
  draft.html|css|js # Draft overlay
  series.html|css|js# Series Ban overlay
  shared/           # api bridge, state store, asset registry, hero catalog
  Assets/           # fonts, hero icons/picks, overlay art
src-tauri/src/
  state.rs          # draft model: modes, turn order, history, availability.
                    # AppState = session; Config = heroes + art overrides.
  lib.rs            # window management, commands, autosave, clean-exit marker
scripts/
  gen-heroes.js        # rebuild src/shared/heroes.js from Assets filenames
  make-icon.ps1        # regenerate the 1024px app icon source
  fetch-fonts.js       # download bundled Inter weights
  verify-font.js       # assert Vietnamese glyph coverage
  package-portable.ps1 # assemble the folder release with a seeded heroes/ pack
```

## Tests

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

Covers turn order for both ban counts, duplicate rules, per-mode locking, game
locking/undo, mode immutability, slot reassignment, custom-hero
upsert/remove/validation, asset overrides, and `heroes/` folder scanning
(icon+pick pairing, single-file heroes, incomplete heroes, non-images).
