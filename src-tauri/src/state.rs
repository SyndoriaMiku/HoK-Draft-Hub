use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const PICKS_PER_SIDE: usize = 5;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Free,
    Global,
    Fearless,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Blue,
    Red,
}

impl Side {
    pub fn from_key(value: &str) -> Option<Side> {
        match value {
            "blue" => Some(Side::Blue),
            "red" => Some(Side::Red),
            _ => None,
        }
    }

    pub fn other(&self) -> Side {
        match self {
            Side::Blue => Side::Red,
            Side::Red => Side::Blue,
        }
    }
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Turn {
    pub side: Side,
    pub action: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Team {
    pub name: String,
    pub score: u32,
    pub logo: Option<String>,
    pub players: Vec<String>,
    pub picks: Vec<Option<String>>,
    pub bans: Vec<Option<String>>,
}

impl Team {
    fn new(default_name: &str, bans_per_side: usize) -> Self {
        Self {
            name: default_name.to_string(),
            score: 0,
            logo: None,
            players: vec![String::new(); PICKS_PER_SIDE],
            picks: vec![None; PICKS_PER_SIDE],
            bans: vec![None; bans_per_side],
        }
    }

    pub fn all_heroes(&self) -> impl Iterator<Item = &String> {
        self.picks.iter().chain(self.bans.iter()).flatten()
    }

    pub fn clear_board(&mut self, bans_per_side: usize) {
        self.players = vec![String::new(); PICKS_PER_SIDE];
        self.picks = vec![None; PICKS_PER_SIDE];
        self.bans = vec![None; bans_per_side];
    }

    pub fn resize_bans(&mut self, bans_per_side: usize) {
        self.bans.resize(bans_per_side, None);
    }
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GameRecord {
    pub game_label: String,
    pub blue_picks: Vec<String>,
    pub red_picks: Vec<String>,
    pub blue_bans: Vec<String>,
    pub red_bans: Vec<String>,
    pub winner: Option<Side>,
}

impl GameRecord {
    fn picks_of(&self, side: Side) -> &Vec<String> {
        match side {
            Side::Blue => &self.blue_picks,
            Side::Red => &self.red_picks,
        }
    }
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SeriesView {
    pub mode: Mode,
    pub blue_locked: Vec<String>,
    pub red_locked: Vec<String>,
    pub locked: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CustomHero {
    pub name: String,
    /// Square portrait used in the draft bar and every picker.
    pub icon: String,
    /// Tall splash art used for the pick cards.
    pub pick: String,
}

/// A hero discovered in the loose `heroes/` folder next to the executable.
/// Paths are absolute; the frontend turns them into asset URLs.
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FolderHero {
    pub name: String,
    pub icon: String,
    pub pick: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    pub mode: Mode,
    pub bans_per_side: usize,
    pub turn_index: usize,
    pub turns: Vec<Turn>,
    pub game_label: String,
    pub zoom: f64,
    pub transparent: bool,
    pub blue: Team,
    pub red: Team,
    pub history: Vec<GameRecord>,
    pub series: SeriesView,
}

/// Slow-changing data: only re-sent when the operator edits it.
///
/// Kept out of `AppState` because embedded art (base64) is large and would
/// otherwise be cloned and broadcast on every pick and ban.
#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    /// Heroes added by the operator, layered on top of the bundled catalog.
    pub custom_heroes: Vec<CustomHero>,
    /// Overrides for the overlay art. Empty string means "use the bundled asset".
    pub assets: BTreeMap<String, String>,
    /// Heroes discovered in the loose `heroes/` folder beside the executable.
    /// Always re-scanned at startup, so it is never restored from the session.
    #[serde(skip_deserializing)]
    pub folder_heroes: Vec<FolderHero>,
}

impl Config {
    /// Adds or replaces a custom hero, matched case-insensitively by name.
    pub fn upsert_custom_hero(&mut self, hero: CustomHero) -> bool {
        let name = hero.name.trim();
        if name.is_empty() || hero.icon.trim().is_empty() || hero.pick.trim().is_empty() {
            return false;
        }
        let trimmed = CustomHero {
            name: name.to_string(),
            icon: hero.icon,
            pick: hero.pick,
        };

        match self
            .custom_heroes
            .iter_mut()
            .find(|existing| existing.name.eq_ignore_ascii_case(name))
        {
            Some(existing) => {
                *existing = trimmed;
            }
            None => self.custom_heroes.push(trimmed),
        }
        true
    }

    pub fn remove_custom_hero(&mut self, name: &str) -> bool {
        let before = self.custom_heroes.len();
        self.custom_heroes
            .retain(|hero| !hero.name.eq_ignore_ascii_case(name.trim()));
        self.custom_heroes.len() != before
    }

    pub fn set_asset(&mut self, key: &str, data: Option<String>) {
        let key = key.trim();
        if key.is_empty() {
            return;
        }
        match data.filter(|value| !value.is_empty()) {
            Some(value) => {
                self.assets.insert(key.to_string(), value);
            }
            None => {
                self.assets.remove(key);
            }
        }
    }
}

pub const DEFAULT_BANS: usize = 4;
pub const ZOOM_MIN: f64 = 0.5;
pub const ZOOM_MAX: f64 = 1.5;

/// Turn order for a series. `early_bans` bans alternate starting with blue,
/// then 3 picks each, then the late ban block, then the remaining 2 picks each.
/// 4 bans -> 18 turns, 5 bans -> 20 turns.
pub fn turn_order(bans_per_side: usize) -> Vec<Turn> {
    let mut turns = Vec::new();
    let early = 2;
    let late = bans_per_side.saturating_sub(early);

    let mut push = |side: Side, action: &str| {
        turns.push(Turn {
            side,
            action: action.to_string(),
        })
    };

    for _ in 0..early {
        push(Side::Blue, "ban");
        push(Side::Red, "ban");
    }

    // 3 picks each: B, R, R, B, B, R
    for side in [Side::Blue, Side::Red, Side::Red, Side::Blue, Side::Blue, Side::Red] {
        push(side, "pick");
    }

    for _ in 0..late {
        push(Side::Red, "ban");
        push(Side::Blue, "ban");
    }

    // remaining 2 picks each: R, B, B, R
    for side in [Side::Red, Side::Blue, Side::Blue, Side::Red] {
        push(side, "pick");
    }

    turns
}

impl Default for AppState {
    fn default() -> Self {
        AppState::new(DEFAULT_BANS)
    }
}

impl AppState {
    pub fn new(bans_per_side: usize) -> Self {
        Self {
            mode: Mode::Free,
            bans_per_side,
            turn_index: 0,
            turns: turn_order(bans_per_side),
            game_label: String::from("GAME 1"),
            zoom: 1.0,
            transparent: true,
            blue: Team::new("Blue Side", bans_per_side),
            red: Team::new("Red Side", bans_per_side),
            history: Vec::new(),
            series: SeriesView {
                mode: Mode::Free,
                blue_locked: Vec::new(),
                red_locked: Vec::new(),
                locked: false,
            },
        }
    }

    pub fn team(&mut self, side: Side) -> &mut Team {
        match side {
            Side::Blue => &mut self.blue,
            Side::Red => &mut self.red,
        }
    }

    pub fn team_ref(&self, side: Side) -> &Team {
        match side {
            Side::Blue => &self.blue,
            Side::Red => &self.red,
        }
    }

    pub fn current_turn(&self) -> Option<&Turn> {
        self.turns.get(self.turn_index)
    }

    pub fn has_input(&self) -> bool {
        !self.history.is_empty() || !self.blue.all_heroes().next().is_none()
            || !self.red.all_heroes().next().is_none()
    }

    pub fn mode_locked(&self) -> bool {
        self.has_input()
    }

    /// Heroes this side may not pick/bans because an earlier game used them.
    fn cross_game_blocked(&self, side: Side) -> Vec<String> {
        match self.mode {
            Mode::Free => Vec::new(),
            Mode::Global => self
                .history
                .iter()
                .flat_map(|game| game.picks_of(side).clone())
                .collect(),
            Mode::Fearless => self
                .history
                .iter()
                .flat_map(|game| {
                    game.blue_picks
                        .iter()
                        .chain(game.red_picks.iter())
                        .cloned()
                        .collect::<Vec<_>>()
                })
                .collect(),
        }
    }

    #[cfg(test)]
    pub fn is_available(&self, side: Side, hero: &str) -> bool {
        self.is_available_ignoring(side, hero, usize::MAX, "")
    }

    /// Availability check that ignores whatever already sits in `slot` of
    /// `side`, so re-assigning the same slot is not reported as a duplicate.
    pub fn is_available_ignoring(&self, side: Side, hero: &str, slot: usize, kind: &str) -> bool {
        let name = hero.trim().to_lowercase();
        if name.is_empty() {
            return false;
        }

        let team = self.team_ref(side);
        let matches = |h: &String| h.trim().to_lowercase() == name;

        let own_conflict = |list: &Vec<Option<String>>| {
            list.iter()
                .enumerate()
                .any(|(index, entry)| index != slot && entry.as_ref().is_some_and(matches))
        };
        let other_conflict = {
            let other = self.team_ref(side.other());
            other
                .all_heroes()
                .any(|h| matches(h))
        };

        let (same_list, cross_list) = if kind == "ban" {
            (&team.bans, &team.picks)
        } else {
            (&team.picks, &team.bans)
        };

        if own_conflict(same_list) || cross_list.iter().flatten().any(matches) || other_conflict {
            return false;
        }

        !self
            .cross_game_blocked(side)
            .iter()
            .any(|h| h.trim().to_lowercase() == name)
    }

    pub fn refresh_series(&mut self) {
        let mut blue = Vec::new();
        let mut red = Vec::new();
        for game in &self.history {
            for hero in &game.blue_picks {
                if !blue.contains(hero) {
                    blue.push(hero.clone());
                }
            }
            for hero in &game.red_picks {
                if !red.contains(hero) {
                    red.push(hero.clone());
                }
            }
        }

        let (blue_locked, red_locked) = match self.mode {
            Mode::Free => (Vec::new(), Vec::new()),
            Mode::Global => (blue.clone(), red.clone()),
            Mode::Fearless => {
                let mut merged = blue.clone();
                for hero in red {
                    if !merged.contains(&hero) {
                        merged.push(hero);
                    }
                }
                (merged.clone(), merged)
            }
        };

        self.series = SeriesView {
            mode: self.mode,
            blue_locked,
            red_locked,
            locked: self.mode_locked(),
        };
    }

    pub fn advance_turn_if_matches(&mut self, side: Side) {
        if let Some(turn) = self.current_turn() {
            if turn.side == side && self.turn_index + 1 < self.turns.len() {
                self.turn_index += 1;
            }
        }
        self.refresh_series();
    }

    pub fn swap_sides(&mut self) {
        std::mem::swap(&mut self.blue, &mut self.red);
        for turn in &mut self.turns {
            turn.side = turn.side.other();
        }
        self.refresh_series();
    }

    pub fn lock_game(&mut self, winner: Side) {
        let blue_picks: Vec<String> = self.blue.picks.iter().flatten().cloned().collect();
        let red_picks: Vec<String> = self.red.picks.iter().flatten().cloned().collect();
        let blue_bans: Vec<String> = self.blue.bans.iter().flatten().cloned().collect();
        let red_bans: Vec<String> = self.red.bans.iter().flatten().cloned().collect();

        self.history.push(GameRecord {
            game_label: self.game_label.clone(),
            blue_picks,
            red_picks,
            blue_bans,
            red_bans,
            winner: Some(winner),
        });

        self.team(winner).score += 1;
        self.game_label = format!("GAME {}", self.history.len() + 1);
        self.reset_board();
        self.refresh_series();
    }

    pub fn undo_lock(&mut self) {
        let Some(game) = self.history.pop() else { return };
        if let Some(winner) = game.winner {
            let team = self.team(winner);
            team.score = team.score.saturating_sub(1);
        }
        self.blue.picks = pad(game.blue_picks);
        self.red.picks = pad(game.red_picks);
        self.blue.bans = pad_sized(game.blue_bans, self.bans_per_side);
        self.red.bans = pad_sized(game.red_bans, self.bans_per_side);
        self.game_label = game.game_label;
        self.turn_index = self.turns.len().saturating_sub(1);
        self.refresh_series();
    }

    pub fn reset_board(&mut self) {
        self.blue.clear_board(self.bans_per_side);
        self.red.clear_board(self.bans_per_side);
        self.turn_index = 0;
    }

    pub fn reset_all(&mut self) {
        self.history.clear();
        self.reset_board();
        self.blue.score = 0;
        self.red.score = 0;
        self.blue.name = "Blue Side".to_string();
        self.red.name = "Red Side".to_string();
        self.blue.logo = None;
        self.red.logo = None;
        self.game_label = "GAME 1".to_string();
        self.turn_index = 0;
        self.refresh_series();
    }

    pub fn set_bans_per_side(&mut self, bans: usize) {
        let bans = bans.clamp(4, 5);
        if self.has_input() {
            return;
        }
        self.bans_per_side = bans;
        self.blue.resize_bans(bans);
        self.red.resize_bans(bans);
        self.turns = turn_order(bans);
        self.turn_index = 0;
        self.refresh_series();
    }
}

fn pad(heroes: Vec<String>) -> Vec<Option<String>> {
    pad_sized(heroes, PICKS_PER_SIDE)
}

fn pad_sized(heroes: Vec<String>, size: usize) -> Vec<Option<String>> {
    let mut out: Vec<Option<String>> = heroes.into_iter().map(Some).collect();
    out.resize(size, None);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn codes(bans: usize) -> Vec<String> {
        turn_order(bans)
            .iter()
            .map(|t| format!("{}{}", if t.side == Side::Blue { "b" } else { "r" }, &t.action[..1]))
            .collect()
    }

    #[test]
    fn four_ban_order_matches_confirmed_sequence() {
        assert_eq!(
            codes(4),
            vec![
                "bb", "rb", "bb", "rb", //
                "bp", "rp", "rp", "bp", "bp", "rp", //
                "rb", "bb", "rb", "bb", //
                "rp", "bp", "bp", "rp",
            ]
        );
    }

    #[test]
    fn five_ban_order_matches_confirmed_sequence() {
        assert_eq!(
            codes(5),
            vec![
                "bb", "rb", "bb", "rb", //
                "bp", "rp", "rp", "bp", "bp", "rp", //
                "rb", "bb", "rb", "bb", "rb", "bb", //
                "rp", "bp", "bp", "rp",
            ]
        );
    }

    #[test]
    fn each_side_gets_full_pick_and_ban_counts() {
        for bans in [4, 5] {
            let turns = turn_order(bans);
            for side in [Side::Blue, Side::Red] {
                let picks = turns.iter().filter(|t| t.side == side && t.action == "pick").count();
                let bans_of_side = turns.iter().filter(|t| t.side == side && t.action == "ban").count();
                assert_eq!(picks, PICKS_PER_SIDE, "picks for {side:?} with {bans} bans");
                assert_eq!(bans_of_side, bans, "bans for {side:?} with {bans} bans");
            }
        }
    }

    #[test]
    fn duplicate_within_game_is_unavailable() {
        let mut state = AppState::default();
        state.blue.picks[0] = Some("Arthur".into());
        assert!(!state.is_available(Side::Red, "Arthur"));
        assert!(state.is_available(Side::Red, "Angela"));
    }

    #[test]
    fn global_mode_blocks_own_previous_picks_only() {
        let mut state = AppState::default();
        state.mode = Mode::Global;
        state.blue.picks = vec![Some("Arthur".into()), None, None, None, None];
        state.red.picks = vec![Some("Angela".into()), None, None, None, None];
        state.lock_game(Side::Blue);

        assert!(!state.is_available(Side::Blue, "Arthur"));
        assert!(state.is_available(Side::Blue, "Angela"));
        assert!(!state.is_available(Side::Red, "Angela"));
        assert!(state.is_available(Side::Red, "Arthur"));
    }

    #[test]
    fn fearless_mode_blocks_both_sides_picks() {
        let mut state = AppState::default();
        state.mode = Mode::Fearless;
        state.blue.picks = vec![Some("Arthur".into()), None, None, None, None];
        state.red.picks = vec![Some("Angela".into()), None, None, None, None];
        state.lock_game(Side::Blue);

        assert!(!state.is_available(Side::Blue, "Arthur"));
        assert!(!state.is_available(Side::Blue, "Angela"));
        assert!(!state.is_available(Side::Red, "Arthur"));
    }

    #[test]
    fn free_mode_never_blocks_across_games() {
        let mut state = AppState::default();
        state.mode = Mode::Free;
        state.blue.picks = vec![Some("Arthur".into()), None, None, None, None];
        state.lock_game(Side::Blue);

        assert!(state.is_available(Side::Blue, "Arthur"));
    }

    #[test]
    fn locking_a_game_scores_and_advances_label() {
        let mut state = AppState::default();
        state.lock_game(Side::Red);
        assert_eq!(state.red.score, 1);
        assert_eq!(state.blue.score, 0);
        assert_eq!(state.game_label, "GAME 2");
        assert_eq!(state.history.len(), 1);
        assert!(state.blue.picks.iter().all(|p| p.is_none()));
    }

    #[test]
    fn undo_lock_restores_board_and_score() {
        let mut state = AppState::default();
        state.blue.picks = vec![Some("Arthur".into()), None, None, None, None];
        state.lock_game(Side::Blue);
        state.undo_lock();

        assert_eq!(state.blue.score, 0);
        assert_eq!(state.history.len(), 0);
        assert_eq!(state.blue.picks[0].as_deref(), Some("Arthur"));
        assert_eq!(state.game_label, "GAME 1");
    }

    #[test]
    fn mode_locks_after_first_hero_and_resets_after_clear() {
        let mut state = AppState::default();
        assert!(!state.mode_locked());
        state.blue.bans[0] = Some("Arthur".into());
        assert!(state.mode_locked());
        state.set_bans_per_side(5);
        assert_eq!(state.bans_per_side, 4, "ban count must not change mid-series");
        state.reset_all();
        assert!(!state.mode_locked());
    }

    #[test]
    fn reassigning_the_same_slot_is_allowed() {
        let mut state = AppState::default();
        state.blue.picks[0] = Some("Arthur".into());
        assert!(state.is_available_ignoring(Side::Blue, "Arthur", 0, "pick"));
        assert!(!state.is_available_ignoring(Side::Blue, "Arthur", 1, "pick"));
    }

    #[test]
    fn hero_cannot_occupy_two_slots_of_the_same_team() {
        let mut state = AppState::default();
        state.blue.picks[0] = Some("Arthur".into());
        state.blue.picks[1] = Some("Angela".into());
        // Slot 1 still holds Angela, so writing her into slot 0 is a duplicate.
        assert!(!state.is_available_ignoring(Side::Blue, "Angela", 0, "pick"));
        // Once the source slot is vacated, the move is allowed.
        state.blue.picks[1] = None;
        assert!(state.is_available_ignoring(Side::Blue, "Angela", 0, "pick"));
    }

    #[test]
    fn custom_hero_upsert_replaces_by_name_case_insensitively() {
        let mut cfg = Config::default();
        let hero = |name: &str, icon: &str| CustomHero {
            name: name.into(),
            icon: icon.into(),
            pick: "data:image/png;base64,AAA".into(),
        };

        assert!(cfg.upsert_custom_hero(hero("New Hero", "data:image/png;base64,1")));
        assert_eq!(cfg.custom_heroes.len(), 1);

        assert!(cfg.upsert_custom_hero(hero("new hero", "data:image/png;base64,2")));
        assert_eq!(cfg.custom_heroes.len(), 1, "same name must replace, not append");
        assert_eq!(cfg.custom_heroes[0].icon, "data:image/png;base64,2");
    }

    #[test]
    fn custom_hero_requires_name_and_both_images() {
        let mut cfg = Config::default();
        assert!(!cfg.upsert_custom_hero(CustomHero {
            name: "   ".into(),
            icon: "data:image/png;base64,1".into(),
            pick: "data:image/png;base64,2".into(),
        }));
        assert!(!cfg.upsert_custom_hero(CustomHero {
            name: "No Icon".into(),
            icon: String::new(),
            pick: "data:image/png;base64,2".into(),
        }));
        assert!(!cfg.upsert_custom_hero(CustomHero {
            name: "No Pick".into(),
            icon: "data:image/png;base64,1".into(),
            pick: String::new(),
        }));
        assert!(cfg.custom_heroes.is_empty());
    }

    #[test]
    fn custom_hero_can_be_removed() {
        let mut cfg = Config::default();
        cfg.upsert_custom_hero(CustomHero {
            name: "Temp".into(),
            icon: "data:image/png;base64,1".into(),
            pick: "data:image/png;base64,2".into(),
        });
        assert!(cfg.remove_custom_hero("temp"));
        assert!(cfg.custom_heroes.is_empty());
        assert!(!cfg.remove_custom_hero("temp"));
    }

    #[test]
    fn reset_all_leaves_config_untouched() {
        let mut cfg = Config::default();
        cfg.upsert_custom_hero(CustomHero {
            name: "Keeper".into(),
            icon: "data:image/png;base64,1".into(),
            pick: "data:image/png;base64,2".into(),
        });
        cfg.set_asset("bar", Some("data:image/png;base64,9".into()));

        let mut state = AppState::default();
        state.blue.picks[0] = Some("Keeper".into());
        state.lock_game(Side::Blue);
        state.reset_all();

        // Config lives outside AppState, so resetting a session cannot touch it.
        assert_eq!(cfg.custom_heroes.len(), 1);
        assert_eq!(cfg.assets.get("bar").map(String::as_str), Some("data:image/png;base64,9"));
        assert_eq!(state.history.len(), 0);
    }

    #[test]
    fn asset_overrides_can_be_set_and_cleared() {
        let mut cfg = Config::default();
        cfg.set_asset("bar", Some("data:image/png;base64,1".into()));
        assert!(cfg.assets.contains_key("bar"));
        cfg.set_asset("bar", None);
        assert!(!cfg.assets.contains_key("bar"));
    }
}
