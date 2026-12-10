# Milestone 2 Implementation Plan — Character Sheet, Loot, Recruitment & Tavern Draft

## 1. Title Music Asset & Audio Manager (`src/audio/audioManager.ts`)

- Copied `first_light_particles.wav` to `public/assets/audio/music/title theme/first_light_particles.wav`.
- Extend `IAudioManager` / `WebAudioManager` with `playMusic(track: MusicTrackId)` and `getMusicState()`.
- `'title'` maps to `encodeURI('./assets/audio/music/title theme/first_light_particles.wav')` played via a looping `HTMLAudioElement` (`volume = muted ? 0 : master * music`, synchronized live on slider/mute updates).
- Autoplay blocks before the first user gesture are caught silently (`pendingMusicPlay = true`) and retried inside `unlock()`. Other unmapped music tracks pause cleanly without errors.

---

## 2. Pure Data & Headless Sim (`src/data/`, `src/sim/`, `tsconfig.sim.json`)

```mermaid
flowchart LR
    Races["data/races.ts + backgrounds.ts"] --> Gen["sim/characterGen.ts (4d6 drop lowest, Traits, Alignment, Behavior Bar)"]
    Items["data/items.ts (17 Magic Items + 6 Consumables)"] --> Econ["sim/economy.ts (RunState, Bench, Party Pack, Waystation, Promotions)"]
    Gen --> Econ
    Econ -->|"heroToCombatUnit()"| Engine["sim/combatEngine.ts (Hands-off 5e Combat + Staged Buffs + Item Hooks)"]
```

- **`src/data/races.ts`**: 8 D&D races (`Human`, `Hill Dwarf`, `Mountain Dwarf`, `Wood Elf`, `High Elf`, `Halfling`, `Half-Orc`, `Tiefling`) with stat bonuses, speed, HP bonuses, and racial proficiencies (e.g., Mountain Dwarf grants `medium_armor`).
- **`src/data/backgrounds.ts`**: 7 Backgrounds (`Noble`, `Criminal`, `Sage`, `Soldier`, `Outlander`, `Acolyte`, `Charlatan`) with economy, initiative, shop-slot, and healing perks.
- **`src/data/items.ts`**: 17 Magic Items across Common, Uncommon, Rare, and Cursed (`+1 Longsword`, `Flame Tongue Blade`, `Berserker Axe`, `Mithral Breastplate`, `Cloak of Protection`, `Amulet of the Devout`, `Wand of the War Mage`, `Gauntlets of Ogre Power`, `Headband of Intellect`, `Amulet of Health`, `Cloak of Displacement`, `Staff of Healing`, etc.) + 6 Consumables.
- **`src/sim/characterGen.ts`**: `roll4d6DropLowest`, `generateHero`, `computeEffectiveSheet` (with proficiency warnings), `computeBehaviorBar` (`Offense / Support / Defense` summing to `100%`), `heroToCombatUnit`, and `createDefaultSandboxHeroes`.
- **`src/sim/economy.ts`**: `RunState`, strict Level + Guild Tier contract pricing (`calculateHireCost`), 50% Severance Refunds (`calculateSeveranceRefund`), `stripAllGear` (zero-loss gear stripping on dismissal and post-combat hero death), Active↔Bench swapping, 4-slot Consumable Belt application, Waystation generation/rerolls/pinning, Guild Tier upgrades (1–5), and duplicate archetype Guild Promotions (`Bronze -> Silver -> Gold` + Feat + AI trim + 1-of-3 Magic Item Draft).
- **`src/sim/combatEngine.ts`, `rules5e.ts`, `ai.ts`**: `CombatEngine` accepts optional `customHeroUnits?: Unit[]`, applies staged consumable buffs (`Potion of Speed`, `Oil of Sharpness`, `Elixir of Fire Resistance`), item save/AC/displacement/damage bonuses, and AI modifiers (`healWeightMult`, `suppressMelee`, `cursedLockMelee`).

---

## 3. HD-2D Dioramas & Milestone 2 Screens (`src/render/`, `src/screens/`, `src/ui/`)

- **`tavernDiorama.ts` & `waystationDiorama.ts`**: Lit HD-2D tavern interior (oak bar, fireplace, 4 tables, 6 candidate pixel sprites with hover spotlight ring & hop flourish) and Guild Waystation interior (corkboard, counter, hearth, mercenary sprites).
- **`tavernDraftScreen.ts` (`TAVERN_DRAFT`)**: 6 rolled Level 1 parchment candidate cards (`16+` gold / `<=8` crimson stats, Alignment, Background, Trait, Behavior Bar), Lock/Pin toggles, 2 Rerolls, 4 Party slots, and `Embark` into `STAGING`.
- **`recruitmentScreen.ts` (`RECRUITMENT`)**: Left 70% Mercenary Contracts (`PROMOTE!` badges, Pin/Reroll, strict Level/Tier pricing), Right 30% Guild Services (Consumables, Gear Crate, AI Re-education, Inn Rest, Temple Revival), Bottom Dock Active+Bench roster with Dismiss (`+50%G` + zero-loss strip), Full-Roster Dismiss Modal (when 6/6 full), and 1-of-3 Promotion Magic Item Draft Modal.
- **`rosterDrawerOverlay.ts` (`ROSTER_DRAWER`, Hotkey `I`)**: Aged parchment (`#efe2c4` / `#241911`) two-pane sheet with Active/Bench tabs, live Behavior Bar & AI Action Probability bars, Weapon/Armor/3 Attunement slots, red proficiency warnings, `Strip All Gear`, and shared Party Pack drag-and-drop / click equip.
- **`TopBarUI`, `BenchDrawerUI`, `CombatScreen`, `PostCombatModalUI`**: Wired to live `RunState` for Bench swaps, Consumable Belt use in Staging, Waystation entry, and automatic dead-hero gear recovery.

---

## 4. Verification Checklist

1. `npm run typecheck` (`tsconfig.json` & `tsconfig.sim.json`) → `0` errors.
2. `npm run simtest` → all M1 + new M2 deterministic checks pass (4d6 bounds, Behavior Bar = 100%, stat-invariant hire cost, zero-loss dismissal gear strip, Guild Promotion + 1-of-3 draft, Bench swap, Consumable buffs, custom drafted party combat).
3. `npm run build` & decoupling grep (`src/sim` & `src/data` zero Three/DOM imports) → `0` errors.
4. Browser QA: Title music (`first_light_particles.wav`), Settings volume/mute, `TAVERN_DRAFT`, `ROSTER_DRAWER`, `STAGING` Bench & Consumables, `RECRUITMENT`, and hands-off combat with `0` console errors.
