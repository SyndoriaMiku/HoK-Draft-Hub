mod state;

use state::{AppState, Config, Mode, Side};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

const DRAFT_LABEL: &str = "draft";
const SERIES_LABEL: &str = "series";
const HUB_LABEL: &str = "hub";

const DRAFT_W: f64 = 1762.0;
const DRAFT_H: f64 = 300.0;
const SERIES_W: f64 = 1320.0;
const SERIES_H: f64 = 620.0;

struct App {
    state: AppState,
    config: Config,
    dirty: bool,
}

type SharedStore = Arc<Mutex<App>>;
type Shared<'a> = State<'a, SharedStore>;

/// Broadcasts the fast-changing session. Config is never included, so embedded
/// base64 art does not travel on every pick and ban.
fn publish(handle: &tauri::AppHandle, store: &SharedStore) {
    let snap = store.lock().unwrap().state.clone();
    let _ = handle.emit("state", snap);
}

/// Broadcasts the slow-changing config. Only called when it actually changes,
/// and on window load.
fn publish_config(handle: &tauri::AppHandle, store: &SharedStore) {
    let snap = store.lock().unwrap().config.clone();
    let _ = handle.emit("config", snap);
}

fn state_path(handle: &tauri::AppHandle) -> Option<PathBuf> {
    let base = handle.path().app_data_dir().or_else(|_| {
        std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .ok_or_else(|| tauri::Error::UnknownPath)
    });
    base.ok().map(|dir| dir.join("HoK Draft Hub").join("session.json"))
}

/// Root of the loose asset pack shipped beside the executable.
///
/// In portable mode this is `<exe dir>/heroes`, so anyone can drop new hero
/// art next to the app without rebuilding it.
fn heroes_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    Some(exe.parent()?.join("heroes"))
}

const IMAGE_EXTS: [&str; 4] = ["png", "webp", "jpg", "jpeg"];

fn is_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| IMAGE_EXTS.iter().any(|k| k.eq_ignore_ascii_case(e)))
        .unwrap_or(false)
}

/// Scans `<exe dir>/heroes` for `Name.png`, `Name_pick.png` and
/// `Name_icon.png`. A bare `Name.png` serves as both icon and pick art.
fn scan_folder_heroes() -> Vec<state::FolderHero> {
    match heroes_dir() {
        Some(root) => scan_hero_dir(&root),
        None => Vec::new(),
    }
}

fn scan_hero_dir(root: &Path) -> Vec<state::FolderHero> {
    let Ok(entries) = std::fs::read_dir(root) else { return Vec::new() };

    let mut primary: BTreeMap<String, (String, PathBuf)> = BTreeMap::new();
    let mut icons: BTreeMap<String, (String, PathBuf)> = BTreeMap::new();
    let mut picks: BTreeMap<String, (String, PathBuf)> = BTreeMap::new();

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() || !is_image(&path) {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else { continue };

        let suffix = |tag: &str| -> Option<String> {
            let lower = stem.to_lowercase();
            let cut = lower.strip_suffix(tag)?;
            Some(stem[..cut.len()].to_string())
        };

        if let Some(base) = suffix("_icon") {
            icons.insert(base.to_lowercase(), (base, path));
        } else if let Some(base) = suffix("_pick") {
            picks.insert(base.to_lowercase(), (base, path));
        } else {
            primary.insert(stem.to_lowercase(), (stem.to_string(), path));
        }
    }

    let mut heroes = Vec::new();
    let mut names: Vec<String> = primary.keys().cloned().collect();
    for extra in icons.keys().chain(picks.keys()) {
        if !names.contains(extra) {
            names.push(extra.clone());
        }
    }
    names.sort();

    for key in names {
        let base = primary.get(&key).cloned();
        let icon = icons.get(&key).cloned();
        let pick = picks.get(&key).cloned();

        // A hero needs both arts. Either may come from the shared `Name.png`,
        // so fall back to the base entry for whichever side is missing.
        let icon = icon.or_else(|| base.clone());
        let pick = pick.or_else(|| base.clone());
        let (Some((icon_name, icon_path)), Some((_, pick_path))) = (icon, pick) else {
            continue;
        };

        heroes.push(state::FolderHero {
            name: icon_name.replace('_', " "),
            icon: icon_path.to_string_lossy().into_owned(),
            pick: pick_path.to_string_lossy().into_owned(),
        });
    }

    heroes
}

#[tauri::command]
fn rescan_heroes(handle: tauri::AppHandle, store: Shared<'_>) -> usize {
    let found = scan_folder_heroes();
    let count = found.len();
    {
        let mut guard = store.lock().unwrap();
        guard.config.folder_heroes = found;
        guard.dirty = true;
    }
    publish_config(&handle, &store);
    count
}

#[tauri::command]
fn heroes_folder(handle: tauri::AppHandle) -> String {
    let _ = &handle;
    heroes_dir()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn write_session(handle: &tauri::AppHandle, snap: &AppState) {
    let Some(path) = state_path(handle) else { return };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(snap) {
        let _ = std::fs::write(path, json);
    }
}

fn config_path(handle: &tauri::AppHandle) -> Option<PathBuf> {
    state_path(handle).map(|p| p.with_file_name("config.json"))
}

fn write_config(handle: &tauri::AppHandle, config: &Config) {
    let Some(path) = config_path(handle) else { return };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(config) {
        let _ = std::fs::write(path, json);
    }
}

fn clear_saved(handle: &tauri::AppHandle) {
    if let Some(path) = state_path(handle) {
        let _ = std::fs::remove_file(path);
    }
    // Config is user configuration, not session data, so it survives a clear.
}

fn slot_of(team: &state::Team, hero: &str) -> Option<usize> {
    let name = hero.trim().to_lowercase();
    let in_picks = team
        .picks
        .iter()
        .position(|slot| slot.as_ref().map(|h| h.trim().to_lowercase()) == Some(name.clone()));
    in_picks.or_else(|| {
        team.bans.iter().position(|slot| {
            slot.as_ref().map(|h| h.trim().to_lowercase()) == Some(name.clone())
        })
    })
}

#[tauri::command]
fn get_state(store: Shared<'_>) -> AppState {
    store.lock().unwrap().state.clone()
}

#[tauri::command]
fn get_config(store: Shared<'_>) -> Config {
    store.lock().unwrap().config.clone()
}

#[tauri::command]
fn set_mode(handle: tauri::AppHandle, store: Shared<'_>, mode: String) {
    {
        let mut guard = store.lock().unwrap();
        if guard.state.has_input() {
            return;
        }
        guard.state.mode = match mode.as_str() {
            "global" => Mode::Global,
            "fearless" => Mode::Fearless,
            _ => Mode::Free,
        };
        guard.state.refresh_series();
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_bans_per_side(handle: tauri::AppHandle, store: Shared<'_>, bans: usize) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.set_bans_per_side(bans);
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn update_teams(handle: tauri::AppHandle, store: Shared<'_>, blue_name: String, red_name: String) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.blue.name = blue_name;
        guard.state.red.name = red_name;
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_logo(handle: tauri::AppHandle, store: Shared<'_>, side: String, logo: Option<String>) {
    {
        let mut guard = store.lock().unwrap();
        let Some(side) = Side::from_key(&side) else { return };
        guard.state.team(side).logo = logo.filter(|l| !l.trim().is_empty());
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_score(handle: tauri::AppHandle, store: Shared<'_>, side: String, score: u32) {
    {
        let mut guard = store.lock().unwrap();
        let Some(side) = Side::from_key(&side) else { return };
        guard.state.team(side).score = score;
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_player(
    handle: tauri::AppHandle,
    store: Shared<'_>,
    side: String,
    slot: usize,
    name: String,
) {
    {
        let mut guard = store.lock().unwrap();
        let Some(side) = Side::from_key(&side) else { return };
        if let Some(entry) = guard.state.team(side).players.get_mut(slot) {
            *entry = name;
        }
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_game_label(handle: tauri::AppHandle, store: Shared<'_>, label: String) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.game_label = label;
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn set_zoom(handle: tauri::AppHandle, store: Shared<'_>, zoom: f64, transparent: bool) {
    let zoom = zoom.clamp(state::ZOOM_MIN, state::ZOOM_MAX);
    {
        let mut guard = store.lock().unwrap();
        guard.state.zoom = zoom;
        guard.state.transparent = transparent;
        guard.dirty = true;
    }
    apply_zoom(&handle, zoom);
    publish(&handle, &store);
}

/// Zoom resizes the window; the CSS pixel dimensions stay fixed so the art
/// scales uniformly with the window (see `--zoom` handling in draft.css).
fn apply_zoom(handle: &tauri::AppHandle, zoom: f64) {
    for (label, w, h) in [
        (DRAFT_LABEL, DRAFT_W, DRAFT_H),
        (SERIES_LABEL, SERIES_W, SERIES_H),
    ] {
        if let Some(window) = handle.get_webview_window(label) {
            let _ = window.set_size(tauri::LogicalSize::new(w * zoom, h * zoom));
        }
    }
}

#[tauri::command]
fn place_hero(
    handle: tauri::AppHandle,
    store: Shared<'_>,
    side: String,
    slot: usize,
    kind: String,
    hero: Option<String>,
) {
    let mut rejection: Option<String> = None;
    {
        let mut guard = store.lock().unwrap();
        let Some(side_key) = Side::from_key(&side) else { return };
        let cleared = hero.filter(|h| !h.trim().is_empty());

        let in_range = {
            let team = guard.state.team_ref(side_key);
            slot < if kind == "ban" { team.bans.len() } else { team.picks.len() }
        };
        if !in_range {
            return;
        }

        if let Some(name) = &cleared {
            if slot_of(guard.state.team_ref(side_key.other()), name).is_some() {
                rejection = Some(format!("{name} đã được đội bên kia chọn"));
            } else if !guard.state.is_available_ignoring(side_key, name, slot, &kind) {
                rejection = Some(format!("{name} đã bị khoá trong series này"));
            }
        }

        if rejection.is_none() {
            let team = guard.state.team(side_key);
            let list = if kind == "ban" { &mut team.bans } else { &mut team.picks };
            list[slot] = cleared.clone();

            if cleared.is_some() {
                guard.state.advance_turn_if_matches(side_key);
            } else {
                guard.state.refresh_series();
            }
            guard.dirty = true;
        }
    }

    if let Some(message) = rejection {
        let _ = handle.emit("reject", message);
    }
    publish(&handle, &store);
}

#[tauri::command]
fn next_turn(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        let total = guard.state.turns.len();
        if total > 0 {
            guard.state.turn_index = (guard.state.turn_index + 1).min(total - 1);
        }
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn prev_turn(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.turn_index = guard.state.turn_index.saturating_sub(1);
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn swap_sides(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.swap_sides();
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn swap_slots(handle: tauri::AppHandle, store: Shared<'_>, side: String, a: usize, b: usize) {
    {
        let mut guard = store.lock().unwrap();
        let Some(side) = Side::from_key(&side) else { return };
        let team = guard.state.team(side);
        if a < team.picks.len() && b < team.picks.len() {
            team.picks.swap(a, b);
        }
        if a < team.players.len() && b < team.players.len() {
            team.players.swap(a, b);
        }
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn lock_game(handle: tauri::AppHandle, store: Shared<'_>, winner: String) {
    {
        let mut guard = store.lock().unwrap();
        let Some(side) = Side::from_key(&winner) else { return };
        guard.state.lock_game(side);
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn undo_lock(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.undo_lock();
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn reset_board(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.reset_board();
        guard.state.refresh_series();
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn reset_all(handle: tauri::AppHandle, store: Shared<'_>) {
    {
        let mut guard = store.lock().unwrap();
        guard.state.reset_all();
        guard.dirty = true;
    }
    publish(&handle, &store);
}

#[tauri::command]
fn show_window(handle: tauri::AppHandle, label: String, visible: bool) {
    if !visible {
        if let Some(window) = handle.get_webview_window(&label) {
            let _ = window.hide();
        }
        return;
    }

    if let Some(window) = handle.get_webview_window(&label) {
        let _ = window.show();
        return;
    }

    let (url, title, width, height) = match label.as_str() {
        DRAFT_LABEL => ("draft.html", "HoK Draft — Overlay", DRAFT_W, DRAFT_H),
        SERIES_LABEL => ("series.html", "HoK Draft — Series Ban", SERIES_W, SERIES_H),
        _ => return,
    };
    if open_overlay(&handle, &label, url, title, width, height).is_ok() {
        let zoom = handle
            .state::<SharedStore>()
            .lock()
            .map(|g| g.state.zoom)
            .unwrap_or(1.0);
        if let Some(window) = handle.get_webview_window(&label) {
            let _ = window.set_size(tauri::LogicalSize::new(width * zoom, height * zoom));
        }
        intercept_overlay_close(&handle);
    }
}

/// Marker written on a deliberate quit. Its presence means the next launch
/// starts blank instead of restoring the previous session.
fn clean_exit_marker(handle: &tauri::AppHandle) -> Option<PathBuf> {
    state_path(handle).map(|p| p.with_file_name("clean-exit"))
}

fn mark_clean_exit(handle: &tauri::AppHandle) {
    let Some(path) = clean_exit_marker(handle) else { return };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(path, b"1");
}

/// Returns true (and consumes the marker) when the last run ended deliberately.
fn take_clean_exit(handle: &tauri::AppHandle) -> bool {
    let Some(path) = clean_exit_marker(handle) else { return false };
    if path.exists() {
        let _ = std::fs::remove_file(path);
        return true;
    }
    false
}

/// Flushes pending config so custom heroes and art survive the exit, then exits.
/// The session itself is dropped: a deliberate quit always starts blank.
#[tauri::command]
fn quit_app(handle: tauri::AppHandle, store: Shared<'_>) {
    let cfg = {
        let mut guard = store.lock().unwrap();
        guard.dirty = false;
        guard.config.clone()
    };
    write_config(&handle, &cfg);
    mark_clean_exit(&handle);
    clear_saved(&handle);
    handle.exit(0);
}

fn configure_overlay(window: &tauri::WebviewWindow) {
    // Framed but fixed-size: the overlay art has a fixed pixel layout, so the
    // window can be dragged anywhere but never resized by the user.
    let _ = window.set_always_on_top(false);
    let _ = window.set_skip_taskbar(false);
    let _ = window.set_resizable(false);
    let _ = window.set_maximizable(false);
}

fn open_overlay(
    handle: &tauri::AppHandle,
    label: &str,
    url: &str,
    title: &str,
    width: f64,
    height: f64,
) -> tauri::Result<()> {
    if let Some(existing) = handle.get_webview_window(label) {
        let _ = existing.show();
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(handle, label, WebviewUrl::App(url.into()))
        .title(title)
        .inner_size(width, height)
        .visible(false)
        .transparent(true)
        .decorations(true)
        .shadow(true)
        .resizable(false)
        .maximizable(false)
        .build()?;
    configure_overlay(&window);
    let _ = window.show();
    Ok(())
}

/// Autosaves in the background. The lock is held only to clone the snapshot,
/// never during the disk write, so a large config cannot stall the UI thread.
fn spawn_autosave(handle: tauri::AppHandle, store: SharedStore) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_millis(500));

        let pending = {
            let guard = match store.lock() {
                Ok(g) => g,
                Err(_) => continue,
            };
            if !guard.dirty {
                continue;
            }
            (guard.state.clone(), guard.config.clone())
        };

        if let Ok(mut guard) = store.lock() {
            guard.dirty = false;
        }

        write_session(&handle, &pending.0);
        write_config(&handle, &pending.1);
    });
}

fn intercept_overlay_close(handle: &tauri::AppHandle) {
    for label in [DRAFT_LABEL, SERIES_LABEL] {
        let Some(window) = handle.get_webview_window(label) else { continue };
        let overlay_handle = handle.clone();
        let overlay_label = label.to_string();
        window.on_window_event(move |event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                // Hiding keeps the window alive so the hub can show it again.
                api.prevent_close();
                if let Some(window) = overlay_handle.get_webview_window(&overlay_label) {
                    let _ = window.hide();
                }
            }
        });
    }
}

#[tauri::command]
fn upsert_custom_hero(
    handle: tauri::AppHandle,
    store: Shared<'_>,
    name: String,
    icon: String,
    pick: String,
) {
    {
        let mut guard = store.lock().unwrap();
        let added = guard.config.upsert_custom_hero(state::CustomHero {
            name,
            icon,
            pick,
        });
        if !added {
            return;
        }
        guard.dirty = true;
    }
    publish_config(&handle, &store);
}

#[tauri::command]
fn remove_custom_hero(handle: tauri::AppHandle, store: Shared<'_>, name: String) {
    {
        let mut guard = store.lock().unwrap();
        if !guard.config.remove_custom_hero(&name) {
            return;
        }
        guard.dirty = true;
    }
    publish_config(&handle, &store);
}

#[tauri::command]
fn set_asset(handle: tauri::AppHandle, store: Shared<'_>, key: String, data: Option<String>) {
    {
        let mut guard = store.lock().unwrap();
        guard.config.set_asset(&key, data);
        guard.dirty = true;
    }
    publish_config(&handle, &store);
}

#[cfg(test)]
mod scan_tests {
    use super::*;

    fn touch(dir: &Path, name: &str) {
        std::fs::write(dir.join(name), b"png").unwrap();
    }

    fn scan_root(root: &Path) -> Vec<state::FolderHero> {
        scan_hero_dir(root)
    }

    #[test]
    fn splits_icon_and_pick_pairs() {
        let dir = std::env::temp_dir().join("hok-scan-pairs");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        touch(&dir, "Arthur_icon.png");
        touch(&dir, "Arthur_pick.png");
        touch(&dir, "Bai_Qi_icon.png");
        touch(&dir, "Bai_Qi_pick.png");

        let heroes = scan_root(&dir);
        assert_eq!(heroes.len(), 2);
        assert_eq!(heroes[0].name, "Arthur");
        // Underscores in the file name become spaces in the display name.
        assert_eq!(heroes[1].name, "Bai Qi");
        assert!(heroes[0].icon.ends_with("Arthur_icon.png"));
        assert!(heroes[0].pick.ends_with("Arthur_pick.png"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn single_file_serves_as_both_arts() {
        let dir = std::env::temp_dir().join("hok-scan-single");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        touch(&dir, "Solo.png");

        let heroes = scan_root(&dir);
        assert_eq!(heroes.len(), 1);
        assert_eq!(heroes[0].name, "Solo");
        assert_eq!(heroes[0].icon, heroes[0].pick);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn incomplete_hero_is_skipped() {
        let dir = std::env::temp_dir().join("hok-scan-incomplete");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        // No pick art and no shared base file, so this hero cannot render.
        touch(&dir, "Orphan_icon.png");

        assert!(scan_root(&dir).is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn non_images_are_ignored() {
        let dir = std::env::temp_dir().join("hok-scan-nonimage");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        touch(&dir, "notes.txt");
        touch(&dir, "Arthur_icon.png");
        touch(&dir, "Arthur_pick.png");

        let heroes = scan_root(&dir);
        assert_eq!(heroes.len(), 1);
        assert_eq!(heroes[0].name, "Arthur");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle().clone();

            // A deliberate quit leaves a marker, so the next launch starts
            // blank. A crash leaves no marker, so the session is restored.
            let quit_was_clean = take_clean_exit(&handle);

            let mut restored = if quit_was_clean {
                AppState::default()
            } else {
                state_path(&handle)
                    .and_then(|path| std::fs::read_to_string(path).ok())
                    .and_then(|raw| serde_json::from_str::<AppState>(&raw).ok())
                    .map(|mut state| {
                        state.refresh_series();
                        state
                    })
                    .unwrap_or_default()
            };
            if quit_was_clean {
                restored.refresh_series();
            }

            // Config always loads; it is not session data.
            let mut config: Config = config_path(&handle)
                .and_then(|path| std::fs::read_to_string(path).ok())
                .and_then(|raw| serde_json::from_str(&raw).ok())
                .unwrap_or_default();
            // The loose pack beside the executable wins over a stale copy.
            config.folder_heroes = scan_folder_heroes();

            let shared: SharedStore = Arc::new(Mutex::new(App {
                state: restored,
                config,
                dirty: false,
            }));
            app.manage(Arc::clone(&shared));

            if let Some(hub) = handle.get_webview_window(HUB_LABEL) {
                let hub_handle = handle.clone();
                hub.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = hub_handle.emit("quit-requested", ());
                        if let Some(window) = hub_handle.get_webview_window(HUB_LABEL) {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                });
            }

            // Overlays are built after the hub is already on screen, so a slow
            // second window never makes the app look hung.
            open_overlay(
                &handle,
                DRAFT_LABEL,
                "draft.html",
                "HoK Draft — Overlay",
                DRAFT_W,
                DRAFT_H,
            )?;
            open_overlay(
                &handle,
                SERIES_LABEL,
                "series.html",
                "HoK Draft — Series Ban",
                SERIES_W,
                SERIES_H,
            )?;

            let zoom = shared.lock().unwrap().state.zoom;
            apply_zoom(&handle, zoom);
            intercept_overlay_close(&handle);
            spawn_autosave(handle.clone(), Arc::clone(&shared));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_state,
            get_config,
            set_mode,
            set_bans_per_side,
            update_teams,
            set_logo,
            set_score,
            set_player,
            set_game_label,
            set_zoom,
            place_hero,
            next_turn,
            prev_turn,
            swap_sides,
            swap_slots,
            lock_game,
            undo_lock,
            reset_board,
            reset_all,
            show_window,
            quit_app,
            upsert_custom_hero,
            remove_custom_hero,
            set_asset,
            rescan_heroes,
            heroes_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
