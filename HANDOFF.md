# Nat 1 Chronicles — Project Handoff Document

> **Living Status Document:** This file sits at the top level of the `nat-1-chronicles` GitHub repository as the single source of truth for project history, current status, and upcoming plans. Keep it updated on every milestone, commit to `main`, deployment, or verification pass.

---

## 1. Project Snapshot

| Field | Value |
| :--- | :--- |
| **Working Title** | *Auto Party* (`GAME_TITLE` in `src/app/config.ts`, formerly *Nat 1 Chronicles*) |
| **Tech Stack** | TypeScript, Vite 6, Three.js, tsx, Web Audio API |
| **Environment** | **Cloud-only** (remote Linux VM; no local workstation, no local-only workflows or paths) |
| **GitHub Repository** | `https://github.com/hembree8991-design/nat-1-chronicles` *(public repository, strict `main`-only — never create other branches or PRs)* |
| **GitHub Workflow** | Pre-authenticated cloud `git` & `gh` CLI; **always commit and push directly to `main`** (no feature branches, no PRs); auto-deploys via `.github/workflows/deploy.yml` |
| **Live Site (GitHub Pages)** | `https://hembree8991-design.github.io/nat-1-chronicles/` *(deployed from `main` via `.github/workflows/deploy.yml`)* |
| **Current Milestone** | **Milestone 10.4 — Replaced *The Lantern of the Lost Scout* & All Cross-Lane Map Pathing Event Options + Health-First Auto-Swap Reserve Bench** *(pushed to `main`)* |
| **Build & Test Status** | `npm run typecheck` (`0` errors across `tsconfig.json` & `tsconfig.sim.json`); `npm test` (all passed including Milestone 10.4 suite verifying zero cross-lane event options, *The Dwarven Tinkering Wagon* replacement, and Health-First Auto-Swap Bench); `npm run build` (clean production bundle); decoupling check (`0` DOM/Three.js imports) |
| **Testing Procedures** | **Agent:** automated CLI verification (`typecheck`, `test`, `build`, decoupling) + verify GitHub Actions Pages deploy. **User:** performs **all** functional/browser testing on live GitHub Pages (`https://hembree8991-design.github.io/nat-1-chronicles/`) |
| **Last Updated** | 2026-12-09 |

---

## 2. Handoff Maintenance Protocol

Every contributor or session working on this repository in the cloud environment MUST keep `HANDOFF.md` up to date before pushing to `main`:
1. **Update Section 1 (Project Snapshot):** Refresh Current Milestone, Build & Test Status, Testing Procedures/Live Site status, and Last Updated date.
2. **Append to Section 4 (Project History & Changelog):** Record a dated entry summarizing changes pushed to `main`, verification results, and deployment status.
3. **Update Section 5 (Current Status & Open Checklist):** Check off completed deliverables and list any open issues or regressions.
4. **Refresh Section 6 (Plans & Next Steps):** Keep immediate next actions and milestone plans accurate so the next cloud session can pick up seamlessly from `origin/main`.

---

## 3. Architecture & Non-Negotiable Design Rules

Full design and UI specifications live in the repository:
- [docs/GDD.md](docs/GDD.md) — Core 5e adaptation rules, all 12 starting classes, Natural Class Subclasses, Smart 5e Auto Level-Up, 34 Starting Gods (22 Standard + 12 Sacrificial including Ao's custom Mortal Avatar Sheet), Named Legendary Recruits (flat 15% Town Tavern chance) & Golden-Hue Legendary Relics, Slay the Spire–style rarity pity & rebalanced Gold economy, 3-Act 13-Rank campaign (Level 3 → 12) + Endless Wave Simulator, 90 non-repeating `?` events (30/Act), 9 Act 1–3 arenas, expanded enemy/encounter decks, Persistent 5e Action Economy, Quick-Belts, Hard/Hell resource punishments, and Pre-Fight AI Resource Stance.
- [docs/UI_SPEC.md](docs/UI_SPEC.md) — Handwritten pure black ink (`#000000`, `Caveat` headings + `Patrick Hand` body/UI, zero grey text or ink-shade options) with clean paper buttons/bubbles and crisp solid `#000000` black borders across `character_sheet.jpg`, full-screen antique rolled scroll map (`map.png`), 9 Act 1–3 combat arenas, Guided Tutorial coach, Ao's Mortal Avatar 5e Character Sheet Creator modal, Smart Auto Level-Up UI controls, Golden Legendary hue, comprehensive hover tooltips, bottom drag-and-drop Reserve Bench tray, Pointer-Events Layering Law, Viewport Safe-Zone Budget.
- [docs/ROADMAP.md](docs/ROADMAP.md) — Milestone 1–7 progress checklist and future polish backlog.

### Core Technical & Workflow Invariants (Do Not Regress)
1. **100% Client-Side, 100% Hands-Off Active Combat & Zero Generative AI:** Once combat starts (`Roll Initiative`), the player has **zero mid-fight clicking** on sprites, overhead bubbles, or action buttons (DM Inspiration operates exclusively as an automatic safety net inside `CombatEngine` vetoing catastrophic blunders). All AI decisions run client-side via weighted probability tables (`src/sim/ai.ts`) and seeded 5e math (`src/sim/dice.ts`, `src/sim/rules5e.ts`).
2. **Headless Simulation Isolation:** `src/sim/` and `src/data/` must contain **zero** `three`, `document`, or `window` imports (enforced via `tsconfig.sim.json` and `rg`/`grep` checks).
3. **Unified Town Waystation & Path Equity:** Duplicate-class Guild Promotions are permanently removed. All leveling, Ability Score Increases, Feats, Spell Drafts, AI Bias, and Long Rests occur at unified Camp/Town Waystations, and every branch of every Act is guaranteed to visit **exact 3 lockstep Camp/Town stops** (Ranks 4, 8 & 12 across 13 Ranks, enforced by `verifyAct1CampfireInvariant`).
4. **Pointer-Events Layering Law:** `#ui`, `#ui-world`, `.callout-bubble.hero-windup`, `.tavern-screen`, `.recruitment-screen`, and full-screen wrappers enforce `pointer-events: none;`. All interactive controls (`.retro-panel`, `.parchment`, `.retro-btn`, modals, drawers, expanded logs) keep `pointer-events: auto;` so both Three.js arena raycasting (`src/ui/stagingControls.ts`) and DOM buttons work cleanly.
5. **Viewport Safe-Zone Budget:** Top Bar max `48px * var(--ui-scale)`, Bottom HUD max `155px * var(--ui-scale)`, `.roll-init-cta` cleared cleanly above `.hud-dock`, Combat Log collapsed by default (`Log [L]`), and `.tavern-bottom-dock` wrapping cleanly at `1280x800`.
6. **GitHub Pages Relative Asset Base:** `vite.config.ts` keeps `base: './'` and all public art/audio paths use relative URLs (`./assets/art/...`, `./assets/audio/...`, `./assets/sprites/...`) applied inline on DOM elements (never inside bundled `dist/assets/*.css` where `./assets/` would double-prefix!).
7. **Cloud-Only Environment & Strict `main`-Only Git Policy:** All development, automated checks, builds, and GitHub operations run strictly in the cloud environment (no local anything). Every GitHub push MUST go directly to `main` — **never create other branches and never open Pull Requests**.
8. **Testing Split (Automated CLI vs. User Live Pages QA):** All functional and browser testing is performed **exclusively by the user on the live GitHub Pages site** (`https://hembree8991-design.github.io/nat-1-chronicles/`). Do **not** start dev servers or launch browser subagents for functional QA unless the user explicitly asks; instead, verify via CLI (`npm run typecheck`, `npm test`, `npm run build`, decoupling check), push to `main`, and confirm the GitHub Actions deploy succeeds.

---

## 4. Project History & Changelog

### 2026-12-09 — Milestone 10.4: Replaced *The Lantern of the Lost Scout* & All Cross-Lane Map Pathing Options + Health-First Auto-Swap Bench (`main`)
- **Removed *The Lantern of the Lost Scout* & All Cross-Lane Map Pathing Event Options (`src/data/events.ts`, `src/sim/eventResolver.ts`):**
  - Replaced `act1_ghostly_cartographer` (*The Lantern of the Lost Scout*) with a brand-new Act 1 event: **`act1_dwarven_tinker_wagon` (*The Dwarven Tinkering Wagon*)** offering Oil of Sharpness + 10 Temp HP (2 fights), a 15G Masterwork Pack Item Reforge (`upgradeRandomPackItem`), or a DC 13 STR forge bellows check for `+1 Primary Stat & +45G`.
  - Replaced every single `enableBloodInkMap` / cross-lane diagonal map pathing option across all 3 Acts (6 remaining events: `cartographers_blood_ink`, `audit_manifest`, `act2_blood_atlas`, `act2_whispering_gallows`, `act3_blood_charter`, and Act 3 Planar Smuggler) with working relic, potion, Temp HP, DM Inspiration, and Spell Slot recovery options, and removed `enableBloodInkMap` from `EventOutcomeSpec` and `eventResolver.ts`.
- **Health-First Auto-Swap Reserve Bench (`src/sim/economy.ts`, `src/ui/benchDrawer.ts`):**
  - Added `hpPct`, `healthTier` (`3` Healthy `>=70%`, `2` Battered `40–69%`, `1` Critical `<40%`, `0` Fallen), and `matchupScore` to `HeroMatchupScore` / `scoreHeroForEncounter`.
  - Refactored `optimizePartyForEncounter` into a strict **Health-First → Matchup-Second** pipeline: injured active heroes (`<75% HP`) are rested for healthier bench teammates *prior* to evaluating enemy matchups, low-HP bench heroes (`<55% HP` or lower health tier / `>10%` HP drop) are never swapped in purely for an elemental matchup, and among comparably healthy teammates favorable enemy matchups still swap in cleanly.
- **Verification:** `npm run typecheck`, `npm test` (including Milestone 10.4 assertions across all 96 events & 3 Health-First Auto-Swap scenarios), `npm run build`, and decoupling check all passed (`0` errors).

### 2026-12-09 — Milestone 10.3: Subclass-Perfect Legendary Stat Arrays With Randomized Cantrips & Spells (`main`)
- **Perfect Subclass-Tailored Stat Arrays for Legendary Units (`src/sim/characterGen.ts`):**
  - Added `LEGENDARY_PERFECT_STAT_ARRAY = [20, 18, 16, 14, 12, 10]`, `getSubclassStatPriority` (covering all 12 classes & 104 subclasses, including bespoke priorities for *Bladesinging*, *Eldritch Knight*, *Psi Warrior*, *Arcane Archer*, *Samurai*, *Arcane Trickster*, *Swashbuckler*, *Inquisitive*, *Mastermind*, *College of Swords/Valor*, *Way of the Astral Self*, *Fey Wanderer*, *Knowledge/Light/Trickery/Grave/Peace* vs heavy-armor Clerics, and *Oath of Vengeance/Glory* vs Aura Paladins), and `buildPerfectSubclassStats` (applying Lv.4+ 5e ASIs down the subclass priority order).
  - Updated `generateHero` & `generateLegendaryHero` to roll `subclassName` and `fightingStyle` before finalizing stats so every Named, Procedural, and Natural-20 Legendary spawns with the exact perfect stat array tailored to its subclass (while Ao's custom Mortal Avatar keeps player-entered stats).
  - Updated `buildHeroAbilities` so *Arcane Archer* / *Archery* Fighters attack with `Math.max(STR, DEX)` (plus ranged Arcane Longbow) and *Way of the Astral Self* Monks attack with `Math.max(DEX, WIS)`, and unified `getClassStatPriority` with `getSubclassStatPriority`.
- **Everything Else Stays Random — Including Cantrips & Spells (`src/sim/characterGen.ts`):**
  - Updated `getTierUnlockedSpells` (`randomizeSpells = true` for Legendary heroes) so Legendary casters randomly draw their starting cantrips and leveled spells from `CLASS_SPELL_LISTS` (or Wizard list for Eldritch Knight / Arcane Trickster) while preserving subclass bonus spells, racial cantrips, and full randomization of race, background, trait, alignment, skills, fighting style, and bonus feat.
- **Verification:** `npm run typecheck`, `npm test` (including Milestone 10.3 suite verifying exact `[20,18,16,14,12,10]` subclass arrays across all 36 random Legendaries, 6 iconic subclasses, and 20/20 unique randomized Wizard spell loadouts), `npm run build`, and decoupling check all passed (`0` errors).

### 2026-12-09 — Milestone 10.2: Post-Combat Spoils Hover Tooltips, Proficiency Equip Dropdown, Side-by-Side Build Gear Comparison (Green `+` / Red `−`) & 100% Shared Bench EXP (`main`)
- **Post-Combat Item Spoils Hover Tooltips (`src/ui/postCombatModal.ts`, `src/ui/gearComparePopover.ts`, `src/sim/economy.ts`, `src/style.css`):**
  - Expanded `PostCombatSyncSummary` to return all dropped gear (`droppedItems`), dropped healing/consumable spoils (`droppedConsumable`), and full `silvanusForaged.item` definitions.
  - Added an interactive **Spoils Loot Tray** inside `PostCombatModalUI` where hovering any dropped gear item, legendary relic callout, healing potion, or Silvanus foraged consumable displays complete item details (rarity, slot, full mechanical stat lines, proficiency requirement, summary, and gold value) via `TooltipUI`.
- **Direct Equip Dropdown Filtered by Proficiency (`src/ui/postCombatModal.ts`, `src/sim/economy.ts`, `src/screens/combatScreen.ts`):**
  - Added `isHeroProficientWithItem`, `getItemEquipBlockReason`, and `equipSpoilItemToHero` in `src/sim/economy.ts`.
  - Every dropped gear item on the Post-Combat screen includes an interactive **`Equip to Party ▾`** dropdown listing living Active & Reserve Bench heroes who satisfy the item's proficiency requirement (when applicable — non-proficient items like rings/amulets/attunements/universal items or Moradin's blessing list all living party members), sorted by best build fit and supporting seamless direct equipping or re-assignment to another hero right from the Post-Combat modal.
- **Side-by-Side Equipment Swap Preview With Green `+` / Red `−` Party Build Verdict (`src/sim/economy.ts`, `src/ui/gearComparePopover.ts`, `src/style.css`):**
  - Added `evaluateGearSwapForBuild(run, hero, candidate)` scoring both the currently equipped item and the candidate spoil across real 5e effective sheet deltas (AC, Max HP, Saves, Init, Spell DC, Spell Attack), class role weights, weapon/off-hand/spell/healing/aura mechanics, and **party-wide Damage-Type Synergy Engine boon & spell/gear matching**.
  - Hovering any character row in the Post-Combat equip dropdown displays `GearComparePopoverUI` side by side (`Currently Equipped` vs `Considering to Equip`) with a prominent **green `+`** badge on the better item and **red `−`** badge on the worse item for your party build, plus concrete stat/synergy delta summary lines.
- **100% Shared Party EXP for Non-Participating Members (`src/sim/economy.ts`, `src/ui/postCombatModal.ts`):**
  - Updated `applyPostCombatSync` so all living Reserve Bench / non-participating party members receive **100% of party combat EXP** (up from 80%), displaying `Shared Party XP (shared w/ X bench)` on the Post-Combat ledger.
- **Verification:** `npm run typecheck`, `npm test` (including new Milestone 10.2 suite verifying 100% bench XP share, proficiency filtering, build-aware gear comparison + boon synergy boost, and spoils equip/re-assign), `npm run build`, and sim/data decoupling check all passed (`0` errors).

### 2026-12-09 — Milestone 10.1: Boss Fight Full Heal, Arena Bounds Containment, Auto-Swap Bench Matchup Optimizer, Wounded Removal & Town Outfitter Overhaul (`main`)
- **Full Heal After Boss Fights (`src/sim/economy.ts`, `src/screens/combatScreen.ts`, `src/ui/postCombatModal.ts`):**
  - `applyPostCombatSync` now detects boss victories (`miniboss`, `act2_boss`, `act3_boss`, and Endless boss waves divisible by 5) and restores all living active party and bench heroes to 100% Max HP, returning `bossFullHealed: true` and displaying a celebratory banner in `PostCombatModalUI` plus a post-victory toast.
- **Strict Arena Bounds Containment (`src/sim/rules5e.ts`, `src/sim/ai.ts`, `src/sim/combatEngine.ts`, `src/data/formations.ts`, `src/render/dioramas/arenaDiorama.ts`, `src/screens/combatScreen.ts`):**
  - Defined canonical `ARENA_BOUNDS` (`x ∈ [-38, 38]`, `y ∈ [-17, 17]`, `heroStageMinX: 4`, `heroStageMaxX: 36`) and `clampToArena(pos, margin)` sized strictly inside the visible camera frustum (`(0, 48, 92)` `fov 40°`) clear of Top Bar and Bottom HUD.
  - Clamped all AI kiting/flanking/caster target points, unit spawns, staging placement, movement, collision separation, knockbacks, leaps, dashes, misty step, minion spawns, Umberlee wall-slam checks, formation presets (`2F2B`, `1T3B`, `SPREAD`), arena floor staging zones, and bench drag-and-drop previews to `ARENA_BOUNDS`.
  - Enforced strict per-tick `ARENA_BOUNDS` invariant across all 400 combat runs in `scripts/simSmoke.ts`.
- **Auto-Swap Reserve Bench for Favorable Matchups (`src/sim/economy.ts`, `src/ui/benchDrawer.ts`, `src/screens/combatScreen.ts`):**
  - Added `scoreHeroForEncounter(hero, encounterId, blessings)` and `optimizePartyForEncounter(run, encounterId)` scoring enemy vulnerabilities, resistances, immunities, tactical traits (`regenerator`, `undead_fortitude`, `anti_mage_ward`, `spell_absorber`, `phalanx_bulwark`, `pack_frenzy`, `sniper_hunter`, `skirmisher_evasion`, `armor_shredder`, `reckless_cleaver`), hero resistances, HP readiness, and frontliner coverage.
  - Added a one-click **`⚡ Auto-Matchup`** button and a persistent **`Auto-Swap: ON/OFF`** toggle pill (`RunState.autoSwapBench`) in `BenchDrawerUI`; automatically optimizes the lineup on entering Pre-Fight Staging, Endless wave transitions, and Sandbox encounter switches when enabled.
- **Removed Wounded Stacks System Completely (`src/sim/types.ts`, `src/sim/characterGen.ts`, `src/sim/combatEngine.ts`, `src/sim/economy.ts`, `src/data/blessings.ts`, `src/data/keywords.ts`, `src/data/events.ts`, `src/sim/eventResolver.ts`, `src/ui/hud.ts`, `src/ui/combatLog.ts`, `src/screens/campfireScreen.ts`, `src/screens/placeholderScreen.ts`):**
  - Deleted `'wounded'` from `StatusKind`, `woundedStacks` from `HeroCharacter` & `UNIT_REVIVED`, `woundedSkipBonus` from `Unit`, `wounded` from `KEYWORDS`, and `woundedAll`/`clearWounded` from events/resolvers.
  - Rebalanced affected blessings (`kelemvor_fated_verdict` now grants `+10 Temp HP` on revive; `asc_pact_overload` applies a clean `0.9×` Max HP multiplier; legacy `blessing_mercy` grants `+50%` bonus HP on first revive) and updated all event & UI copy.
- **Town Outfitter Shop Overhaul & Reroll System (`src/data/items.ts`, `src/sim/economy.ts`, `src/screens/campfireScreen.ts`):**
  - Added `slotFilter?: GearSlot` to `rollStsGearDrop`, `getActHealingPotionId(act, isEndless)`, `buildOutfitterServices`, `getOutfitterRerollCost(run)`, and `rerollOutfitter(run, rng)` (`WaystationState.outfitterRerollCount`).
  - Town Outfitter now **always stocks 1 Weapon + 1 Off-Hand + 1 Armor + 3 Attunements** (+2 extra Waukeen gear if blessed) plus **1 static Act-scaled Healing/Elixir Potion** (Act 1: *Potion of Healing*, Act 2: *Potion of Greater Healing*, Act 3 / Endless: *Potion of Superior Healing*), 2 tactical consumables, and Temple Resurrection when needed.
  - Added a **`Reroll Outfitter`** button in the Town Outfitter header using the exact same escalating reroll curve (`3G`/`2G × 1.75`, plus Waukeen/Asmodeus free first reroll) as the Recruitment Office, plus slot & `ACT X STATIC POTION` badges on shop cards.
- **Verification:** `npm run typecheck`, `npm test` (all suites including strict 400-run `ARENA_BOUNDS` checks & Milestone 10.1 suite), `npm run build`, and sim/data decoupling check all passed (`0` errors).

### 2026-12-09 — Milestone 10: 13 Damage-Type Synergy Engine Starting Boons (55 Total Deities) & 27 Combo Payoff/Enabler Items (`main`)
- **13 Damage-Type Synergy Engine Starting Boons (`src/data/blessings.ts`, `src/sim/combatEngine.ts`, `src/screens/blessingScreen.ts`):**
  - Added 1 dedicated build-defining synergy engine / combo starter boon for every single 5e `DamageType` (55 total starting deities: 40 Standard including 13 Damage-Type Synergy Engines + 15 Sacrificial Pacts):
    - **Force (`azuth_arcane_bounty`)**: +5 Gold immediately on every Force kill + +1 bonus Force damage per 20 Gold carried (cap +12).
    - **Thunder (`akadi_first_thunder`)**: Battle-start AoE `2d6 (+1d6/Act)` Thunder Strike banking immediate party Thunder hits + every 3rd party Thunder hit triggers a 12 ft `1d8` Thunder + Prone Sonic Shockwave.
    - **Slashing (`red_knight_arterial_combo`)**: Stacking +2 Slashing per hit on target (cap +12); killing at 3+ stacks surges Action Timer +50%.
    - **Piercing (`shevarash_pinning_volley`)**: +1 Crit range per Piercing hit on target (up to 16–20) & Piercing Crits fire a free `1d8` Piercing Ricochet Bolt.
    - **Bludgeoning (`clangeddin_concussive_echo`)**: -1 AC per hit (cap -5); every 3rd Bludgeoning hit on the same foe Stuns 2.5s & blasts 10 ft `1d8` Bludgeoning.
    - **Fire (`imix_pyre_cascade`)**: Battle-start Cinder Wave ignites 2 foes (`1d6` Fire + Burning); Fire hits vs Burning cascade `+1d4` Fire across all Burning foes.
    - **Cold (`levistus_glacial_echo`)**: Battle-start Stygian Ice (`1d8` Cold + Restrained 4s); Cold hits chill, add +2 Cold per chilled/restrained foe & surge Timer +15%.
    - **Lightning (`valkur_arc_conduit`)**: Every hero's 1st hit adds `+1d8` Lightning; Lightning hits chain 50% Lightning within 15 ft.
    - **Acid (`ghaunadaur_corrosive_melt`)**: Battle-start AoE `1d4` Acid (-2 AC); Acid hits shred AC (cap -6) & amplify all incoming damage up to +35%.
    - **Poison (`moander_venom_catalyst`)**: Battle-start Blight Spores Poison 2 foes (`1d4` Poison); Poison hits vs Poisoned trigger `1d6` Poison across all Poisoned foes.
    - **Necrotic (`jergal_soul_ledger`)**: Battle-start `1d8` Necrotic Doom Toll; every 3rd party Necrotic hit drains `2d6` Necrotic & heals lowest-HP hero for 100%.
    - **Radiant (`pelor_solar_prism`)**: Battle-start `2d6` Radiant Sunbeam + Mark; Radiant hits heal lowest-HP hero 3 HP & every 4th Radiant hit triggers 14 ft `2d6` Solar Nova.
    - **Psychic (`savras_mind_fracture`)**: Battle-start AoE `1d6` Psychic Tremor; Psychic hits inflict -1 Attack/Spell DC (cap -4) & surge slowest hero's Action Timer +12%.
  - Updated `pickBlessingChoices` to guarantee at least 1 Damage-Type Synergy Engine boon, 1 Classic Godly Boon, and 1 Sacrificial Pact in every 3-choice starting draft, with dynamic deity count and Synergy Engine badges on `BlessingScreen`.
- **27 Damage-Type Combo Payoff & Enabler Items (`src/data/items.ts`, `src/data/itemsCatalog.ts`, `src/sim/types.ts`, `src/sim/characterGen.ts`, `src/sim/combatEngine.ts`):**
  - Added 6 composable `GearBonuses` hooks (`damageTypeHitScaleBonus`, `damageTypeKillGold`, `damageTypeOnHitEcho`, `damageTypeHealOnHit`, `damageTypeTimerSurge`, `convertWeaponDamageType`) and 27 new items (**283 total items**), including **Stormcaller's Tuning Fork** (+1 Thunder dmg per party Thunder hit, cap +25), **Aether-Mint Signet** (+5G Force kills), **Astral Forceblade**, **Thunderclap Warhammer**, and full enabler + scaling payoff pairs for all 13 damage types.
- **In-Combat Bounty Gold Flow (`src/sim/combatEngine.ts`, `src/sim/economy.ts`, `src/screens/combatScreen.ts`, `src/ui/postCombatModal.ts`):**
  - Added `partyDamageTypeHits`, `partyDamageTypeKills`, and `combatBonusGold` tracking in `CombatEngine`, wired cleanly into `applyPostCombatSync` and displayed in `PostCombatModalUI`.
- **Verification:** `npm run typecheck`, `npm test` (including new 13-damage-type synergy & 27-combo-item suite), and `npm run build` all passed (`0` errors).

### 2026-12-09 — Milestone 9: Silvanus Forage Fix, Healing Potion Auto-Equip, Locked Speed, Procedural Legendary Names, 220+ New Items + Off-Hand Slot, Uncatered Events, Static Act II/III Boons + Pivot, Enemy Weaknesses & Unique Act Bosses (`main`)
- **Fixed Silvanus's Foraging Bonus (`src/sim/economy.ts`, `src/ui/postCombatModal.ts`, `src/screens/combatScreen.ts`):** Filtered out unusable `diamond_300gp`, normalized 2-slot `quickBelt` arrays, routed foraged consumables cleanly (last-fight hero → active party → Party Pouch → Bench → `+8G` full-belt fallback), and displayed the foraged item & destination in `PostCombatModalUI` plus a post-victory toast.
- **Auto-Equip Potions of Healing to Last-Fight Members (`src/sim/economy.ts`, `src/sim/eventResolver.ts`, `src/ui/postCombatModal.ts`):** Added `lastCombatHeroIds` tracking on `RunState` and `autoEquipHealingPotion(run, potion)` prioritizing living heroes who fought in the most recent combat (fewest healing potions carried, then lowest HP%); wired into post-combat drops, automatic Party Pouch refill after fights, Camp foraging, Outfitter purchases, and `?` event rewards.
- **Locked Battle Speed Preference (`src/screens/combatScreen.ts`, `src/ui/combatControls.ts`):** `CombatScreen.setSpeed` now persists the user's chosen speed to `settings.gameplay.defaultSpeed` via `saveManager.saveSettings(...)` so speed stays locked across battles and reloads, with a `🔒` indicator on the active speed button.
- **Procedural Legendary Names (`src/data/legendaryNames.ts`, `src/sim/characterGen.ts`):** Built procedural Legendary name/epithet/quirk generator (116 first names, 81×61 compound surnames, class honorifics & dynamic epithets) integrated into `generateLegendaryHero` and natural-20 Legendaries, plus expanded standard class name lists.
- **220+ New D&D Equipment, Items & Attunements + Off-Hand Slot & Campfire Toggle (`src/data/itemsCatalog.ts`, `src/data/items.ts`, `src/sim/characterGen.ts`, `src/sim/ai.ts`, `src/sim/combatEngine.ts`, `src/sim/rules5e.ts`, `src/sim/economy.ts`, `src/screens/rosterDrawerOverlay.ts`, `src/screens/campfireScreen.ts`):**
  - Added **220 new items** (**256 total items**): Rings, Amulets/Pendants, Held Gems/Ioun Stones, Jewelry/Cloaks/Belts/Boots/Artifacts, **32 dedicated Off-Hand weapons/bucklers/foci**, Main-Hand weapons, and Armor with D&D synergy mechanics (lifesteal, thorns, per-cycle regen, on-hit statuses, bonus damage vs statuses, spell damage/healing bonuses, spell slot refund chance, kill action surge/heal, crit immunity, extra crit dice, and ally AC/damage auras).
  - Added the `OFF-HAND` equipment slot in `RosterDrawerOverlay` (click-to-unequip + drag-and-drop for `offhand` and `offhandCapable` light weapons), Bonus Action `offhand_strike` generation, AI frequency weighting, and per-hero **Off-Hand Usage Frequency** toggle (`Off / Rare / 50% / Often / Always`) on Campfire hero cards.
- **Truly Random, Uncatered `?` Events (`src/sim/eventResolver.ts`, `src/screens/eventScreen.ts`):** Replaced party-catered best-hero selection (`findBestHeroForAbility`) with party-agnostic `rollEventChoiceAffinity` across all 16 Races, 14 Backgrounds, 18 Skills, and 6 Proficiencies; matching heroes gain Advantage +2, while unmatched checks pick a truly random living party member to roll.
- **Static Act II & Act III Boons + 4th Option to Pivot Starting Boon (`src/data/blessings.ts`, `src/sim/economy.ts`, `src/screens/blessingScreen.ts`):** Added `getStaticActBoons(act)` and `swapStartingBoon(run, newId)`. Act I begins with 3 unique build-defining boons; entering Act II and Act III presents **4 total options** — the 3 static boons for that Act regardless of starting patron, plus a 4th option to reroll/swap your starting boon from a choice of 3 fresh starting blessings.
- **Enemy Defined Weaknesses & Strengths (`src/data/enemies.ts`, `src/sim/rules5e.ts`, `src/sim/combatEngine.ts`, `src/ui/enemyStrip.ts`, `src/ui/dossier.ts`):** Assigned all 34 enemy templates distinct tactical profiles (`resistances`, `immunities`, `vulnerabilities`, `tacticalNote`, and 10 traits: `anti_mage_ward`, `phalanx_bulwark`, `skirmisher_evasion`, `sniper_hunter`, `armor_shredder`, `regenerator`, `pack_frenzy`, `spell_absorber`, `reckless_cleaver`, `undead_fortitude`) to counter heavy-mage, heavy-frontline, and imbalanced comps.
- **Unique Act Boss Designs (`src/data/enemies.ts`, `src/render/spriteFactory.ts`, `src/render/unitView.ts`, `src/sim/combatEngine.ts`, `src/ui/bossStrip.ts`):** Upgraded all 3 Act Bosses (`Krag-Maw`, `Malakor`, `Ignis-Vael`) with bespoke 48×48 boss sprites (`boss_warchief`, `boss_dreadlord`, `boss_archwarlord`), rotating runic boss pedestals & Phase 2 animations, signature abilities (`earthshaker_leap`, `soul_harvest_nova`, `meteor_rupture`), bespoke Phase 1/2 transitions, and unique Legendary Actions.
- **Verification:** `npm run typecheck`, `npm test` (including Milestone 9 verification suite), `npm run build`, and sim/data decoupling check all passed (`0` errors).

### 2026-12-09 — Milestone 8.4: 8 New Starting Boon Gods (42 Total Deities), Remove Cycle Boon & 3D Animations for All 55 Spells (`main`)
- **8 New Unique Themed Starting Boon Gods (`src/data/blessings.ts`, `src/sim/combatEngine.ts`, `src/sim/economy.ts`):**
  - Expanded the starting pantheon from 34 to **42 deities** (27 Standard + 15 Sacrificial):
    - **Deneir** *(Standard)*: Arena-center **Living Glyph of Warding** detonates on the first approaching foe for `2d8 (+1d8/Act)` Force AoE + Prone.
    - **Eilistraee** *(Standard)*: **Moonlit Sword Dance** — killing an enemy leaps up to 15 ft toward the next foe, grants `1d8 + 2×Prof` Temp HP, and surges +50% Action cooldown.
    - **Chauntea** *(Standard)*: **Bountiful Harvest** — doubles Town Camp Action rewards and heals living heroes by 20% Max HP after every combat victory.
    - **Amaunator** *(Standard)*: **High Noon Verdict** — at 12s every fight, cleanses Poisoned/Frightened/Restrained from heroes and sears all foes for `2d6 (+1d6/Act)` Radiant.
    - **Mielikki** *(Standard)*: **Timber Wolf Pack** — summons a flanking Silverback Timber Wolf companion at battle start.
    - **Lolth** *(Sacrificial)*: **Demonweb Snare** — drops a battle-start Web Zone on enemy backliners & `+1d6` Poison vs Webbed/Poisoned foes; *Price:* combat healing capped at 75% Max HP.
    - **Gruumsh** *(Sacrificial)*: **Bloodied Fury** — below 50% HP grants `+1d8` brutal damage on hits; *Price:* `-3` Party Initiative and `+15%` damage taken while above 50% HP.
    - **Auril** *(Sacrificial)*: **Everfrost Shatter** — hero hits chill foes (`-10 ft` speed) and shatter chilled foes `<=30%` HP for `3d6` Cold AoE; *Price:* heroes start chilled 8s and take `+25%` Fire damage.
- **Removed Cycle Boon Option (`src/screens/blessingScreen.ts`):** Removed the `Consult Another Omen (Cycle Pantheon)` button and `omenCycle` reroll state so starting god choices are committed per run.
- **Bespoke 3D Animations for All 55 Spells (`src/render/vfxManager.ts`):** Wired `SPELL_CAST` handling across all 55 spells with custom primitives — including **Fire Bolt** fiery projectile, **Fireball** meteor ball of fire falling from the sky + explosion, **Ice Storm** falling hail shards, **Lightning Bolt / Chain Lightning / Disintegrate / Ray of Frost / Thorn Whip** beams, **Cone of Cold / Thunderwave** directional cones, **Magic Missile** 3 curving darts, **Scorching Ray** 3 staggered fire rays, **Eldritch Blast** dual purple bolts, **Wall of Fire** flame pillars, and distinct healing/buff/curse halos & domes.
- **Verification:** `npm run typecheck`, `npm test` (including 42-god assertion & combat smoke tests for all 8 new gods), `npm run build`, and sim decoupling check all passed.

### 2026-12-09 — Milestone 8.3: Strict D&D 5e Level-Up Progression & Natural-20 Legendary Generation (`main`)
- **Strict D&D 5e Level-Up Progression (`src/sim/characterGen.ts`, `src/screens/campfireScreen.ts`):**
  - Updated `isAsiLevel` (and Lv.4+ generated mercs) to exact 5e class-level ASI milestones: **Class Levels 4, 8, 12** for all classes, plus **Fighter 6** and **Rogue 10** (multiclassing strictly follows individual class level).
  - Added `previewNextLevelUnlocks` and `getNextAsiClassLevel` so the Level-Up Folio displays exact upcoming 5e HP gain, class/subclass milestones (Extra Attack, Fast Movement, Aura of Protection, Evasion, Indomitable, Brutal Critical, Spell Slot tiers), and whether the next class level grants an ASI/Feat or when the next ASI unlocks; hid the `ASI / Feat Drafts: 0` counter on non-ASI levels.
  - Applied exact 5e minimum `+1` HP gain per level, retroactive CON HP scaling on half-feats (`spendLevelUpFeat`), and feat draft cleanup when multiple ASI points are pending.
- **Natural-20 High-Rolled Legendaries & Standard Hero Stat Rolls (`src/sim/characterGen.ts`, `scripts/simSmoke.ts`):**
  - Non-legendaries keep standard `4d6 drop lowest` arrays with their highest stat guaranteed in their class's primary stat (even after racial bonuses) without artificially high-rolling.
  - Any naturally generated character sheet that rolls a **20** in their primary stat (before Lv.4+ ASIs) is automatically promoted to **Legendary** (`isLegendary = true`) with a natural epithet and **+1 extra Bonus Feat**.
  - Named Legendary Recruits (`generateLegendaryHero`) now roll naturally high-rolled `4d6 drop lowest` sheets (`rollHighRolled4d6Array`, best-of-4 arrays), always have **20** in their primary stat, and keep their extra Bonus Feat.
- **Verification:** `npm run typecheck`, `npm test` (including new 5e ASI + Natural-20 Legendary assertions), `npm run build`, and sim decoupling check all passed.

### 2026-12-09 — Milestone 8.2: Corellon & Class Names Modal Fix + Full 5e Mechanics Expansion (`main`)
- **Fixed Corellon Subclass Picker & Class Names Modal Stacking (`src/screens/blessingScreen.ts`, `src/screens/mainMenuScreen.ts`):** Switched both modals from unstyled `.modal-backdrop` to `.center-modal-backdrop` with `z-index: 120` and `applyPaperSurface`, so Corellon's Subclass Mastery window renders cleanly in front of the boon cards and is fully interactable.
- **34 Official 5e Feats (`src/sim/characterGen.ts`, `src/sim/combatEngine.ts`):** Expanded `CAMP_FEAT_POOL` from 10 to **34** feats (adding `Polearm Master`, `Crossbow Expert`, `Mobile`, `Shield Master`, `Dual Wielder`, `Mage Slayer`, `Savage Attacker`, `Elemental Adept`, `Fey Touched`, `Shadow Touched`, `Crusher`, `Piercer`, `Slasher`, `Inspiring Leader`, `Healer`, `Metamagic Adept`, `Telekinetic`, `Skill Expert`, `Skulker`, `Medium Armor Master`, `Durable`, `Defensive Duelist`, `Tavern Brawler`, `Gift of the Chromatic Dragon`) with full half-feat stat bumps, sheet stats, and active combat hooks.
- **13 Official 5e Fighting Styles (`src/sim/characterGen.ts`, `src/sim/combatEngine.ts`):** Expanded `FIGHTING_STYLES` from 4 to **13** (`Two-Weapon Fighting`, `Protection`, `Interception`, `Blind Fighting`, `Thrown Weapon Fighting`, `Unarmed Fighting`, `Blessed Warrior`, `Druidic Warrior`, `Superior Technique`, plus College of Swords Bard support).
- **Full 18-Skill 5e System + Expertise (`src/data/skills.ts`, `src/sim/characterGen.ts`, `src/sim/eventResolver.ts`, `src/sim/combatEngine.ts`, `src/screens/rosterDrawerOverlay.ts`):** Added all 18 5e skills, class + background + racial skill picks, Rogue/Bard/Ranger/Skill Expert Expertise (`2× prof`), Character Sheet display (`SKILLS (★ = EXPERTISE)`), `?` Event skill check bonuses, and combat hooks (`Perception` init, `Stealth` ambush, `Medicine` healing).
- **16 Official 5e Races (`src/data/races.ts`, `src/sim/combatEngine.ts`):** Expanded `RACES` from 8 to **16** (adding `Drow`, `Dragonborn`, `Half-Elf`, `Rock Gnome`, `Goliath`, `Aasimar`, `Tabaxi`, `Warforged`) with racial resistances, Half-Orc Relentless Endurance, Dragonborn opening breath burst, and skill/save/AC bonuses.
- **14 Official 5e Backgrounds (`src/data/backgrounds.ts`):** Expanded `BACKGROUNDS` from 7 to **14** (adding `Folk Hero`, `Guild Artisan`, `Hermit`, `Entertainer`, `Sailor`, `Urchin`, `Haunted One`).
- **55 Spells + Thunder Damage (`src/data/spells.ts`, `src/sim/types.ts`):** Added 14 iconic 5e combat spells (`Chill Touch`, `Toll the Dead`, `Booming Blade`, `Chromatic Orb`, `Faerie Fire`, `Thunderwave`, `Scorching Ray`, `Mirror Image`, `Blindness / Deafness`, `Lightning Bolt`, `Slow`, `Blight`, `Ice Storm`, `Disintegrate`) and `'thunder'` to `DamageType`.

### 2026-12-09 — Milestone 8.1: Rename to *Auto Party*, Minimal Title & Act Map Screens, Default-Hidden Combat Log (`main`)
- **Renamed Game to *Auto Party* (`index.html`, `src/app/config.ts`):** Updated document `<title>` and `GAME_TITLE` to `Auto Party`.
- **Decluttered Title Screen (`src/screens/mainMenuScreen.ts`):** Removed all non-interactable text (kicker, subtitle, `Expedition Difficulty` label, difficulty description note, and version text) so only the `Auto Party` title and interactable buttons remain.
- **Decluttered Act Map Screen (`src/screens/actMapScreen.ts`):** Simplified the header to show only the Act number (`Act 1`/`Act 2`/`Act 3` or `Tutorial`), kept the Roman numeral rank markers and interactive node trail, removed the redundant `[I] Character Sheet & Items` button underneath `[I] Party`, and removed the redundant bottom inspector/patron/party footer.
- **Combat Log Hidden by Default (`src/ui/combatLog.ts`):** Initialized `CombatLogUI` with `collapsed = true`, `.collapsed` class applied, and toggle button labeled `Show Log (L)` so the combat log starts hidden and can be unhidden on demand.

### 2026-12-09 — Milestone 8: 104 Official 5e Subclasses, Interactive God Rework, XP-Driven Leveling & Double-Level Fix, Class Name Changer & Quirky `?` Events (`main`)
- **Full Official 5e Subclass Catalog With Real Combat Mechanics (`src/data/subclasses.ts`, `src/sim/characterGen.ts`, `src/sim/combatEngine.ts`):**
  - Expanded `CLASS_SUBCLASSES` from 37 to **104 official D&D 5e subclasses** across all 12 classes (PHB + Xanathar's + Tasha's + Fizban's/EGtW/SCAG/Van Richten's).
  - Wired every single subclass with data-driven mechanical profiles (`bonusProfs`, `bonusSpells`, `critThreshold`, `initBonus`, `speedBonusFt`, `acBonus`, `saveBonus`, `spellDcBonus`, `hpPerLevelBonus`, `healBonus`, `resistanceTypes`, `bonusDamageDice`/`Condition`, `onKillTempHp`, `onHitPushFt`, `onHitCondition`, `thornsDice`, `startTempHp`, `startInvisible`, `autoStabilize`, `summonCompanion` for Echo/Beast/Wildfire/Drake/Undead, and `actionCooldownMult`).
- **Interactive Tabletop-Brain God Rework (`src/data/blessings.ts`, `src/sim/economy.ts`, `src/sim/characterGen.ts`, `src/sim/combatEngine.ts`, `src/screens/blessingScreen.ts`):**
  - Eliminated flat stat-stick bloat across 15 newer Standard & Sacrificial gods (keeping **Tiamat** as the sole raw-stats god), replacing them with clean, interactive rule-benders:
    - **Corellon's Subclass Mastery:** Opens a Party Subclass Picker modal right on the shrine to pick a new natural 5e subclass for every starting hero before Fight 1.
    - **Lathander's Apothecary Pack:** Every hero immediately starts with 2 Healing Potions in their Quick-Belt + automatic road Short Rest every 2nd victory.
    - **Moradin's Masterwork Fit:** Removes all Weapon & Armor proficiency restrictions across the party + 1 Uncommon item.
    - **Silvanus's Forager Pouch:** Forage 1 free random consumable after every combat victory.
    - **Selûne's Tidal Pull:** Pulls the farthest enemy 15 ft forward into melee at battle start.
    - **Bahamut's Guardian Wings:** 1/battle, healthiest frontliner swaps places to intercept a melee hit on your lowest-HP backliner.
    - **Gond's Clockwork Construct:** Spawns a friendly front-line Clockwork Automaton at battle start.
    - **Sune's Bench Inspiration:** +1 Level 3 Bench companion now; Bench heroes lend Background perks and toss a `1d6+2` heal once per fight.
    - **Waukeen's Merchant Charter:** Towns stock +2 extra recruits/items, 1 free reroll/visit, and 100% full Pack sellback.
    - **Kelemvor's Spare the Dying:** Downed heroes immediately stabilize and revived heroes never suffer Wounded stacks.
    - **Tyr's Focus Verdict:** Marks the highest-threat enemy at battle start.
    - **Shar's Vow of Poverty:** 0 combat Gold converted into +40% bonus XP + Unarmored Defense (`10 + DEX + CON/WIS`) when unarmored.
    - **Bane's Press-Gang:** +1 Bench hero now & 0G Town recruits (*Price:* cannot dismiss heroes & -50% combat healing).
    - **Talos's Wild Lightning:** Every 6s, random conscious unit (friend or foe) struck for `2d6 Lightning` + 10 ft knockback.
    - **Tharizdun's Inverted d20:** Both sides Crit on `1–2` and Auto-Miss on `19–20`.
- **XP-Driven Leveling Rework & Campfire Double Level-Up Bug Fix (`src/sim/characterGen.ts`, `src/sim/economy.ts`, `src/screens/campfireScreen.ts`, `scripts/simSmoke.ts`):**
  - Removed `pendingRestLevels` from `performCampfireLongRest` and `getPendingLevelUps` — leveling is now **100% XP-driven** with Act-scaled XP payouts (`actXpMult`) and rebalanced `XP_THRESHOLDS` (L3 → L12), permanently fixing the campsite double level-up exploit and making XP events genuinely impactful.
  - Entering Town/Campfire now auto-rests (Full HP, Spell Slots & Class Charges); the top-right button is always **`Depart Town & Return to Map ▶`**, while each hero card keeps its glowing **`★ LEVEL UP!`** sticker and live `XP` progress readout.
- **Title Menu Class Name Changer (`src/app/saveManager.ts`, `src/sim/characterGen.ts`, `src/screens/mainMenuScreen.ts`, `src/main.ts`):**
  - Added a **`Class Names (Saveable Hero Names)`** button & 12-class portrait modal on the Title Menu persisted in `SaveManager` (`MetaProfile.customClassNames`), automatically naming newly spawned non-Legendary heroes of each class.
- **Quirky `?` Events TLC (`src/data/quirks.ts`, `src/data/events.ts`, `src/sim/eventResolver.ts`, `src/sim/economy.ts`):**
  - Added 6 permanent tabletop **Hero Quirks / Scars** (*Fey-Touched*, *Iron-Lunged*, *Spell-Scarred*, *Storm-Kissed*, *Grave-Touched*, *Quick-Draw*), **Mutating Relics** (hatch into Golden Legendaries after 2–3 victories), **Map Node Transmutations** (turn upcoming Skirmishes into Elites or Sanctuary Camps), **Subclass Epiphanies**, and 6 new Act 1–3 events (**96 total non-repeating events**, 32 per Act) including big XP training surges.

### 2026-12-08 — Milestone 7.4: 12 Distinct Party Member Character Models (`main`)
- **Expanded `VisualKind` & 12-Class Model Mapping (`src/sim/types.ts`, `src/sim/characterGen.ts`):**
  - Expanded `VisualKind` from 4 shared hero sprites (`fighter`, `cleric`, `rogue`, `wizard`) to all **12 individual D&D classes**: `barbarian`, `bard`, `cleric`, `druid`, `fighter`, `monk`, `paladin`, `ranger`, `rogue`, `sorcerer`, `warlock`, and `wizard`.
  - Updated `CLASS_SPECS` so every party member class spawns, swaps, drafts, recruits, and renders with its own dedicated character model and 32x32 portrait across combat, Tavern Draft, Town/Waystation, Reserve Bench, Recruitment, HUD, and Run Summary.
- **8 New Bespoke 24x24 Pixel-Art Hero Models (`src/render/spriteFactory.ts`):**
  - Added full `idle0`, `idle1`, `attack`, `cast`, `downed`, mirrored-facing textures, and portraits for all 8 expanded classes alongside the classic `fighter`, `cleric`, `rogue`, and `wizard`:
    - **Barbarian:** Horned iron helm, fur mantle & kilt, crimson war-paint, double-headed greataxe (cleave & rage animations).
    - **Paladin:** Ivory & gold plate with crimson cape, winged golden greathelm, radiant sun shield, golden warhammer.
    - **Bard:** Magenta doublet, billowing teal capelet, wide-brimmed feathered cavalier hat, wooden lute (with floating music notes on cast & rapier thrust on attack).
    - **Druid:** Moss-green & bark robes, branching stag antler headdress, living-wood blooming nature staff & thorn whip.
    - **Monk:** Saffron gi, maroon sash, prayer beads, topknot & fluttering crimson headband, ki-blazing fists.
    - **Ranger:** Forest-green hood, russet leather jerkin, feathered back quiver, drawn recurve longbow (now also fires arrows instead of daggers in combat).
    - **Sorcerer:** Flared high-collar crimson/obsidian coat, glowing amber eyes, windswept flame-tipped hair, bare fire-blazing hands.
    - **Warlock:** Horned shadow cowl with glowing eldritch eyes, midnight rune-stole, floating pact grimoire, crackling eldritch rod.
- **Class Rings, Formations & AI Parity (`src/render/unitView.ts`, `src/data/formations.ts`, `src/sim/ai.ts`, `src/sim/combatEngine.ts`, `scripts/simSmoke.ts`):**
  - Assigned all 12 classes distinct diegetic ground ring colors in `classRingColor()`.
  - Mapped all 12 hero `visualKind`s in `FORMATIONS` (`2F2B`, `1T3B`, `SPREAD`), preserved Haste AI priority across all 6 martial and 3 support classes in `src/sim/ai.ts`, updated skirmisher disengage step direction for `rogue`/`monk`/`ranger`, and added automated 12-model + formation coverage assertions in `scripts/simSmoke.ts`.

### 2026-12-08 — Milestone 7.3: Complete Handwritten Black-Ink Font & Bubble Redo + Browser Force-Dark-Mode Opt-Out (`main`)
- **Fixed Browser Auto Dark Mode / Force Dark Mode Color Inversion (`index.html`, `src/style.css`):**
  - Root cause of persistent white/light-grey text on light paper & inverted dark-brown buttons on user's browser: browser Auto Dark Mode / Force Dark Pages / Dark Reader was inverting `#000000` black text to light grey/white and cream button fills to dark brown while leaving `character_sheet.jpg` light.
  - Added `<meta name="color-scheme" content="light only" />`, `<meta name="supported-color-schemes" content="light only" />`, and `<meta name="darkreader-lock" />` to `index.html`, plus `color-scheme: light only !important; forced-color-adjust: none;` on `:root`, `html`, `body`, `#ui`, and `#ui *` in `src/style.css` so browsers and extensions never invert the paper/black-ink palette.
- **Restored Handwritten Fonts (`index.html`, `src/style.css`):**
  - Replaced `Cinzel`/`Inter` in `index.html` with Google Fonts **`Caveat` (600, 700)** for headings/titles and **`Patrick Hand` (400)** for all body text, buttons, labels, and numbers.
  - Updated `:root` at the top of `src/style.css` so every ink variable (`--ivory`, `--ink`, `--ink-muted`, `--gold`, `--gold-bright`, `--stat-gold`) defaults to pure `#000000` black and every font variable defaults to handwritten `Caveat` / `Patrick Hand`.
- **Replaced Stacked Conflicting CSS Overrides With One Clean Authoritative Handwritten Black-Ink System (`src/style.css`):**
  - Stripped ~1,770 lines of conflicting Milestone 6.2 + Milestone 7 + Milestone 7.2 override layers and neutralized legacy `!important` red-bubble rules (`.plaque-crimson`, `.wax-seal`, `.ribbon-banner`, `.plaque-btn.plaque-primary`, `.tut-nav-btn.primary`) so **zero red bubbles with white text** and **zero light-grey text** remain anywhere in the UI.
  - Enforced pure `#000000 !important` handwritten ink at `opacity: 1` across `#ui, #ui *`, clean cream/paper button & bubble fills with solid `1.5px–2px solid #000000` borders, and preserved the Town hero level-up card 3-column `.ai-bias-group` zero-overflow layout.

### 2026-12-08 — Milestone 7.2: Pure Black Ink Only (No Grey Text), Solid Black Borders on All Buttons/Bubbles/Cards & Town Hero Level-Up Card Overflow Fix (`main`)
- **Removed Grey Text / Ink Shader Option Entirely (`src/screens/settingsModal.ts`, `src/app/saveManager.ts`, `src/main.ts`, `src/style.css`):**
  - Permanently removed the Display Settings Text Color / Ink Shade picker and slider and deleted `display.textColor` from `SaveManager` so saved localStorage settings can never produce grey text.
  - Hardcoded pure `#000000 !important` black ink across `#ui, #ui *` and all CSS ink variables (`--ui-ink`, `--ink`, `--ink-muted`, `--charcoal`, `--charcoal-deep`, `--charcoal-soft`), disabled `-webkit-font-smoothing: antialiased` (which thinned Inter into grey on light paper), and replaced dimmed `opacity` on disabled buttons/labels/notes with full `opacity: 1 !important` pure black ink (using dashed `#000000` borders for disabled controls).
- **Restored Crisp Solid Black (`#000000`) Borders & Lines Across Main Menu, Town & All Screens (`src/style.css`, `src/screens/campfireScreen.ts`, `src/screens/blessingScreen.ts`):**
  - Removed the legacy Milestone 6.2 blanket `border: none !important; outline: none !important;` override that had stripped borders from buttons, pills, bubbles, cards, modals, selects, and dividers.
  - Added crisp solid `#000000` black borders (`1.5px–2px solid #000000 !important`) on every button (including Main Menu `.title-pencil-item`, `.wax-diff-btn`, `.paper-action-link`, and Town `.plaque-btn` / `.retro-btn` / `.bias-pill`), bubble/badge/wax seal (`.wax-seal`, `.sub-badge`, `.ribbon-banner`, `.badge-pill`, `.prof-badge-ok/warn`, `.draft-slot-pill`), card, panel, modal, select, input, map node, and horizontal section divider.
- **Fixed Town Hero Level-Up Card Overflow (`src/screens/campfireScreen.ts`, `src/style.css`):**
  - Replaced bloated `18px !important` Caveat-era button/pill sizing with balanced `Inter` sizing (`13px` general buttons, `11px` compact card buttons/badges).
  - Refactored the hero card AI Bias controls (`Aggressive` / `Balanced` / `Protective`) into a dedicated `.ai-bias-row` + 3-column equal-width `.ai-bias-group` grid (`repeat(3, minmax(0, 1fr))`) with `min-width: 0; overflow: hidden;` on `.candidate-card` so buttons and bubbles never float off the right side of the card or collide with adjacent cards.

### 2026-12-08 — Milestone 7: Pure Black Ink UI, 9 Act 1–3 Arenas, 34 Starting Gods (inc. Ao's Mortal Avatar Sheet), 90 Events, Smart 5e Auto Level-Up, Flat 15% Shop Legendary Chance & Expanded Enemy Variety (`main`)
- **Pure Black Ink & Live Text Color / Ink Shade Control (`index.html`, `src/style.css`, `src/app/saveManager.ts`, `src/screens/settingsModal.ts`, `src/main.ts`):**
  - Fixed legacy dark-theme CSS class selectors (`var(--ivory)`, `#b7c6e6`, `#cbd5f0`) that were overriding inherited parent ink color and making text appear bright grey: upgraded to an ID-specificity universal `#ui, #ui * { color: var(--ui-ink, #000000) !important; }` rule with higher-specificity `#ui` semantic overrides for red, green, amber, blue, and dark-banner white text.
  - Added a live **Text Color / Ink Shade** customizer inside **Settings → Display** (full hex color picker, Ink Darkness slider, 6 ink presets, and Reset Black button persisted in `display.textColor`).
- **9 Illustrated & Procedural Combat Arenas Across Acts 1–3 (`public/assets/sprites/arenas/`, `src/render/dioramas/arenaDiorama.ts`, `src/render/sceneManager.ts`, `src/render/particles.ts`, `src/screens/combatScreen.ts`):**
  - Staged all 8 uploaded arena PNGs into `public/assets/sprites/arenas/` alongside the existing Act 1 Easy procedural stone diorama (`act1_classic`):
    - **Act 1:** Procedural 3D dungeon (`act1_classic` openers/easy) → `act_1_Stone_easy.png` (standard/elite/ambush) → `act_1_lava_boss.png` (Act 1 Boss).
    - **Act 2:** `act_2_jungle_easy.png` (standard) → `act_2_magic_hard.png` (elites) → `act_2_ice_boss.png` (Act 2 Boss).
    - **Act 3:** `act_3_poison_easy.png` (standard) → `act_3_magic_hard.png` (elites) → `act_3_balls_boss.png` (Act 3 Boss).
    - **Endless Mode:** Rotates across all 9 arenas wave-by-wave.
  - Added camera-perpendicular seamless backdrop projection (`#0e0f14`/`#0f1014` edge blend), transparent shadow-catching ground floor (`ShadowMaterial`), staging zone overlays, and theme-tinted ambient point lights & particles.
- **Smart D&D 5e Auto Level-Up (`src/sim/characterGen.ts`, `src/app/saveManager.ts`, `src/screens/settingsModal.ts`, `src/screens/campfireScreen.ts`, `src/main.ts`):**
  - Added `getClassStatPriority`, `scoreFeatForHero`, `chooseOptimalAsiOrFeat`, `chooseOptimalSpellForHero`, `autoLevelUpHero`, and `autoLevelUpParty` using 5e class optimization rules (primary stat priority, `+1/+1` odd-stat rounding, build-defining Feat selection such as GWM/Sharpshooter/War Caster/Resilient/Tough when superior to raw ASI, and optimal spell drafting).
  - Added persistent `autoLevelUp` Gameplay setting, live **Auto-Level on Rest** toggle and **⚡ Auto Level-Up All** button at Campfire/Town, **⚡ Auto-Pick Optimal** button inside every Level-Up Folio modal, and pick logging in the Long Rest Chronicle.
- **Flat 15% Shop Legendary Recruit Chance (`src/sim/economy.ts`):**
  - Replaced per-slot Legendary recruit rolling (which produced ~68–88% appearance per shop/reroll) with a single flat `SHOP_LEGENDARY_RECRUIT_CHANCE = 0.15` roll per shop open or reroll (verified at 14.2%/16.1% over 2,000 trials in `scripts/simSmoke.ts`).
- **New Avatar God (`Ao, The Incarnate Overgod`) + Doubled Starting Pantheon (17 → 34 Gods) (`src/data/blessings.ts`, `src/sim/characterGen.ts`, `src/sim/economy.ts`, `src/sim/combatEngine.ts`, `src/sim/rules5e.ts`, `src/screens/blessingScreen.ts`, `src/ui/postCombatModal.ts`):**
  - Added **`ao_mortal_avatar`**: dismiss 1 starting party member (returning their gear safely to Party Pack) and forge a custom D&D 5e Mortal Avatar from scratch via an interactive Character Sheet Builder Modal (27-Point Buy / Standard Array / 4d6 Drop Lowest, Race, Class, Subclass, Fighting Style, Background, Alignment, AI Trait/Bias, Bonus Feat, Spell Picker), trading off **0 Gold earned from the first 2 battles** (`goldForfeitFightsRemaining = 2`, displayed in Post-Combat spoils).
  - Added **11 new Standard Gods** (Lathander, Selûne, Tyr, Sune, Silvanus, Gond, Kelemvor, Moradin, Corellon, Waukeen, Bahamut) and **6 new Sacrificial Gods** (Ao, Shar, Bane, Talos, Tharizdun, Tiamat) for **34 total starting deities** (22 Standard + 12 Sacrificial), plus a **✦ Consult Another Omen (Cycle Pantheon)** button on the shrine screen.
- **Doubled `?` Events (45 → 90 Total; 30 per Act) (`src/data/events.ts`, `src/sim/eventResolver.ts`):**
  - Added 45 inspired D&D events (+15 each in Act 1, Act 2, and Act 3) plus 4 new event mechanics (`grantRandomFeatOneHero`, `statBoostRandomHero`, `refillSlotsAll`, `upgradeRandomPackItem`).
- **Expanded Enemy & Encounter Variety Across Acts & Difficulties (`src/sim/types.ts`, `src/render/spriteFactory.ts`, `src/data/enemies.ts`, `src/data/encounters.ts`, `src/sim/mapGen.ts`, `src/sim/combatEngine.ts`):**
  - Added 10 new pixel-art enemy sprites (`skeleton_warrior`, `skeleton_archer`, `orc_berserker`, `giant_spider`, `bandit_raider`, `cultist_mage`, `gnoll_hunter`, `undead_knight`, `stone_golem`, `fiend_warden`), 20+ new enemy templates across Acts 1–3, 19 new encounters, shuffled non-repeating encounter decks per Act tier in `mapGen.ts` (dramatically reducing goblin repetition in Act 1), Act-themed Hard/Hell reinforcement pools, and full multi-act Endless wave rotation.

### 2026-12-08 — Milestone 6.2: Universal Dark-Pencil Paper UI (`character_sheet.jpg`), Full-Screen Map Scroll (`map.png`), Zero Digital Lines, 1 Spell Drop / Town Visit & Natural Class Subclasses Only (`main`)
- **Max 1 Spell Drop Per Town Visit (`src/sim/economy.ts`, `src/screens/campfireScreen.ts`, `scripts/simSmoke.ts`):**
  - Added `spellDropsUsed` to `WaystationState` (reset to `0` on every new Town visit) and `dropSpellInTown(run, hero, spellId)` strictly capping spellbook spell drops to **1 per Town visit**.
  - Updated the Town Level-Up Folio modal to show live `0/1` / `1/1` drop allowance and disable spell drop buttons once the visit's 1 drop is used.
- **Natural Class Subclasses & Sensible Class Builds Only (`src/sim/characterGen.ts`, `src/screens/rosterDrawerOverlay.ts`, `src/screens/campfireScreen.ts`, `src/data/blessings.ts`, `scripts/simSmoke.ts`):**
  - Removed all cross-class wildcard subclass rolling (impossible combinations like Paladin + Thief can never occur). Replaced `rollWildcardSubclass` with `rollClassSubclass`, always assigning a randomized natural subclass from `CLASS_SUBCLASSES[classId]` at Level 3+ (and unlocking one automatically when leveling from 1–2 to 3).
  - Updated all 12 `LEGENDARY_RECRUITS` to authentic matching subclasses (`Vaelen` → *Oath of Vengeance*, `Bruk` → *Path of the Berserker*, `Nyx` → *Assassin*).
  - Restricted `CLASS_FIGHTING_STYLES` per class (Paladins never roll Archery, Rangers never roll Great Weapon Fighting), assigned top rolled ability scores to each class's natural primary/secondary stats, and dynamically filtered the Tymora Pre-Fight-1 swap subclass dropdown strictly to the selected class's natural subclasses.
- **Universal `character_sheet.jpg` Paper Menus, Darker Graphite Pencil & Zero Digital Lines (`src/ui/paperTheme.ts`, `index.html`, `src/main.ts`, `src/style.css`, `src/screens/mainMenuScreen.ts`, `src/ui/diceTray.ts`, all screens & HUD panels):**
  - Added `src/ui/paperTheme.ts` (`installPaperThemeObserver`, `applyPaperSurface`, `applyMapScrollSurface`) stamping `character_sheet.jpg` inline onto every interface menu, title page, modal, tooltip, toast, tutorial guide, and HUD bar while removing the broken `parchment_tile.png` URL from bundled CSS.
  - Overhauled the Title Menu (`MainMenuScreen`) and Credits modal into full `character_sheet.jpg` paper pages with dark handwritten pencil typography and zero digital frames, boxes, borders, or lines.
  - Replaced all monospace/serif UI fonts across every screen with bold handwritten `Caveat` + `Patrick Hand` darkened to rich 6B graphite (`#14110e` / `#28211b`), and stripped all straight CSS borders, outlines, brass brackets, table gridlines, and dotted underlines in favor of soft organic paper washes and shadows.
- **Full-Screen Antique Map Scroll (`src/screens/actMapScreen.ts`, `src/style.css`):**
  - Removed the wooden frame and boxed header/footer so `map.png` fills the entire map screen below the Top Bar (`100% × 100%`), with borderless dark handwritten pencil headers, rank labels, node inspector, party strip, and curved hand-sketched charcoal trails (`<path>` quadratic curves).

### 2026-12-08 — Milestone 6.1: Stacked Paper Sheet Binder (`Items` Page 1 + Hero Character Sheets) & `character_sheet.jpg` Asset Load Fix (`main`)
- **Fixed `character_sheet.jpg` Loading on GitHub Pages (`src/screens/rosterDrawerOverlay.ts`, `src/ui/tutorialGuide.ts`, `src/style.css`):**
  - Root cause: `url('./assets/sprites/interface/character_sheet/character_sheet.jpg')` inside `src/style.css` resolved relative to Vite's bundled `dist/assets/index-*.css` (`assets/assets/...` 404). Moved `backgroundImage` inline onto each page, tab, back-sheet, and tutorial card DOM element (resolving cleanly relative to `index.html`, identical to `map.png`).
- **Stacked Paper Binder Layout (`src/screens/rosterDrawerOverlay.ts`, `src/style.css`, `src/ui/tutorialGuide.ts`):**
  - Replaced the old two-tab header with a physical stack of overlapping paper sheets (`character_sheet.jpg` on every top sheet tab, every peeking back-page edge, and the active front sheet).
  - Ordered pages as **`Items` (Page 1)** followed by **each party/bench hero's handwritten pencil Character Sheet (Pages 2..N)** stacked visibly behind the last.
  - Players can flip through pages by clicking any top sheet tab, clicking any peeking page edge behind the front sheet, clicking `← Prev Page` / `Next Page →`, or pressing `←` / `→` arrow keys.

### 2026-12-08 — Milestone 6: Guided Tutorial, Handwritten Pencil Paper Character Sheet & Map Scroll, Equip Dropdown, Reroll Scaling, Legendary Primary Stat, Clean Cantrips & Multiclassing (`main`)
- **Guided Tutorial Mode (`src/sim/mapGen.ts`, `src/sim/economy.ts`, `src/ui/tutorialGuide.ts`, `src/screens/mainMenuScreen.ts`, `src/main.ts`):**
  - Added `Tutorial (Guided Run · 1 of Every Node)` button on the Title Screen launching a 5-node linear map containing exact 1 of every node type (`Skirmish → "?" Event → Town Hub → Elite → Act Boss`) plus a bench Bard to practice drag-and-drop swaps.
  - Added `TutorialGuideUI` displaying step-by-step handwritten guidance and pulsing `.tut-pulse` control highlights on every screen (`BLESSING_SELECT`, `ACT_MAP`, `STAGING`, `COMBAT`, `POST_COMBAT`, `EVENT`, `CAMPFIRE`, `ROSTER_DRAWER`).
- **Real-Life Handwritten Pencil Paper Character Sheet & Antique Scroll Map (`index.html`, `src/screens/rosterDrawerOverlay.ts`, `src/screens/actMapScreen.ts`, `src/style.css`, `public/assets/sprites/interface/`):**
  - Staged uploaded `character_sheet.jpg` and `map.png` into `public/assets/sprites/interface/character_sheet/` and `public/assets/sprites/interface/map/`.
  - Redesigned `RosterDrawerOverlay` (`[I]`) to look like a real pen-and-paper D&D character sheet written in handwritten graphite pencil (`Caveat` / `Patrick Hand`) with zero icons and zero boxed badges/pills, while preserving every hover tooltip (`data-tip-title` / `data-tip`), click-to-equip/unequip, and drag-and-drop interaction.
  - Applied `map.png` antique rolled scroll as the Act & Tutorial map surface with `#111111` ink paths cleanly inside the scroll handles.
- **Town Outfitter Equip-to-Hero Dropdown (`src/sim/economy.ts`, `src/screens/campfireScreen.ts`, `src/screens/recruitmentScreen.ts`):**
  - Added a hero dropdown (`Send to Party Pack` or `Equip → [Hero Name] (✓ / ⚠)`) on every gear purchase card so items can be bought and equipped directly onto any party member in one click.
- **Reroll Escalation (`3G × 1.75`) & 1-Free-Reroll Boon Nerf (`src/sim/economy.ts`, `src/data/blessings.ts`, `src/screens/rosterDrawerOverlay.ts`):**
  - Waystation/Tavern rerolls now start at `3G` (or `2G` with Noble) and scale by `×1.75` per subsequent roll (`3G → 5G → 9G → 16G → 28G`).
  - Nerfed *Asmodeus's Infernal Ledger* to grant **1 free Town reroll** per visit (instead of unlimited), and *Tymora's Wild Re-Roll* to grant **1 free Pre-Fight-1 Class/Subclass swap** total (tracked via `run.tymoraFreeSwapUsed`).
- **Legendary Recruits Primary Stat Guarantee (`src/sim/characterGen.ts`):**
  - `generateLegendaryHero` now always assigns the highest rolled ability score to the hero's class primary stat (e.g., Bard → CHA, Fighter/Barbarian/Paladin → STR, Wizard → INT, Rogue/Ranger/Monk → DEX, Cleric/Druid → WIS, Sorcerer/Warlock → CHA), guaranteed even after racial bonuses.
- **Multiclassing Starting at First Town Visit (`src/sim/characterGen.ts`, `src/screens/campfireScreen.ts`):**
  - Added `secondaryClassId`, `primaryClassLevel`, `secondaryClassLevel`, combined 5e multiclass spell slots, multiclass class charges/proficiencies/combat features, and a Primary Class vs. Multiclass selector inside the Town Level-Up Folio.
- **Cantrip & Racial Spell Cleanliness (`src/data/races.ts`, `src/sim/characterGen.ts`):**
  - Fixed `getTierUnlockedSpells` and `draftSpellOptionsForHero` so non-casters never pull random cantrips from class lists when `maxSlot === 0`; added explicit High Elf Racial Cantrip (`fire_bolt`) and `getHeroSpellSource()` so every spell hover tooltip shows its exact origin (e.g., `Source: High Elf Racial Cantrip`).

### 2026-12-08 — Milestone 5.6: Diegetic Overhead Red HP & Blue Spell Slot Bars Above Units (`main`)
- **Overhead Unit Bars (`src/ui/overheadBars.ts`, `src/screens/combatScreen.ts`, `src/ui/callouts.ts`, `src/style.css`, `docs/UI_SPEC.md`):**
  - Removed the side enemy health window (`EnemyStripUI`), bottom party health window (`HudUI`), and separate boss health panel (`BossStripUI`) from `CombatScreen`.
  - Added `OverheadBarsUI` mounted inside `#ui-world` (`pointer-events: none`), tracking every active/downed party member and enemy directly above their head via `vfx.getUnitScreenAnchor` + `sceneManager.worldToScreen`:
    - **Red Health Bar (`.oh-bar.oh-hp`):** Calculates and displays exact HP (`cur/max`, `cur+temp/max`, or `DOWN`), with a wider golden-crowned nameplate (`👑` + `ENRAGED`) for Bosses and `✦` marker during Concentration.
    - **Blue Spell Slot Bar (`.oh-bar.oh-spell`):** Displayed directly beneath the Red Health Bar for any hero or enemy with spell slots (`max > 0`), summing remaining vs. maximum spell slots across levels L1–L6 (`cur/max`).
  - Lifted callout cast bubbles (`pos.y - 42`) and floating combat numbers (`pos.y - 46 - rise`) in `CalloutsUI` so they float cleanly above the overhead bars without overlap, and lowered `.bench-bottom-tray` (`bottom: 12px`) and `.roll-init-cta` (`bottom: 104px`) cleanly into the freed bottom space.

### 2026-12-08 — Milestone 5.5: Basic Mundane (+0) Starting Gear & Zero Starting Potions (`main`)
- **Mundane Class Starting Gear (`src/data/items.ts`, `src/sim/characterGen.ts`, `src/sim/economy.ts`, `scripts/simSmoke.ts`):**
  - Added `BASIC_STARTER_ITEMS` and `getBasicStarterEquipment(classId)` (separate from the magic loot/shop `ITEMS` table) equipping every fresh hero across all 12 classes with authentic non-magical (`+0`) starting weapons and armor (*Iron Longsword*, *Iron Greataxe*, *Hunting Longbow*, *Iron Mace*, *Steel Shortsword*, *Traveler's Rapier*, *Pact Dagger*, *Oak Quarterstaff*, *Chain Mail*, *Scale Mail*, *Hide Armor*, *Leather Armor*).
  - Emptied run-start `partyPack` (`[]` — no starting `+1` magic items), emptied run-start `consumableBelt` (`[null, null, null, null]`), and emptied starter/recruit hero `quickBelt` (`[null, null]`) so parties start with zero potions or consumables until earned or purchased.

### 2026-12-08 — Milestone 5.4: Reliable Gear Click & Drag-and-Drop Equipping (`main`)
- **Fixed Gear Click & Drag-and-Drop Equipping (`src/screens/rosterDrawerOverlay.ts`, `src/style.css`):**
  - Added proper `e.dataTransfer.setData('text/plain', String(pIdx))`, `effectAllowed = 'move'`, `dragend` cleanup, and `.inv-square-tile > * { pointer-events: none; }` so drags and clicks never silently drop or misfire on tile child nodes.
  - Highlighted matching target gear slots in green dashed glow (`.drop-valid`) while dragging, and smart-routed drops anywhere on the Equipped Gear row to the item's matching slot (so dragging a Shield onto `ARM` or a Focus/Wand onto `WPN` automatically equips into an open Attunement slot instead of failing).
  - Rendered the selected hero's live Equipped Gear row on BOTH `Hero Sheet & Gear` and `Items & Quick-Belts` tabs, and added guaranteed toast feedback for both successful equips and blocked equips (such as *Ilmater's Martyrdom* forbidding Magic Weapons).

### 2026-12-08 — Milestone 5.3: Clean Subclass Display, Boon-Gated Free Swap & Comprehensive Hover Tooltips (`main`)
- **Clean Subclass Presentation (`src/sim/characterGen.ts`, `src/screens/rosterDrawerOverlay.ts`, `src/screens/campfireScreen.ts`, `src/style.css`):**
  - Removed all "Standard Subclass", "⚡ ANOMALY", and "UNBOUND" classification tags and callout banners from the Character Sheet and Camp/Town/Tavern cards.
  - Added full descriptions for all 37 subclasses (`SUBCLASS_DESCRIPTIONS` + `getSubclassTooltip`) displayed cleanly on hover over each hero's subclass pill.
- **Boon-Gated Pre-Fight-1 Class/Subclass Swap (`src/screens/rosterDrawerOverlay.ts`, `src/data/blessings.ts`):**
  - Gated the one-time free Pre-Fight-1 Class & Subclass Swap strictly behind choosing *Tymora's Wild Re-Roll* (`tymora_wild_reroll`) as your starting boon, and updated the boon's description accordingly.
- **Comprehensive Hover Tooltips Across All Skills, Spells, Items, Feats & Stats (`src/ui/tooltips.ts`, `src/sim/characterGen.ts`, `src/screens/rosterDrawerOverlay.ts`, `src/style.css`):**
  - Upgraded `TooltipUI` with `data-tip-title` headers, `z-index: 500` above all modals, and dynamic viewport edge-clamping.
  - Added `CLASS_CHARGE_DESCRIPTIONS` (`getClassChargeTooltip`) and wired rich hover tooltips to *Second Wind*, *Action Surge*, *Rage*, *Channel Divinity*, *Wild Shape*, *Lay on Hands*, *Ki Points*, *Bardic Inspiration*, *Superiority Dice*, *Shadow Step*, Spell Slots, Prepared Spells/Cantrips, Fighting Styles, Feats, Live AI Action Weights rows, Stats (`STR`–`CHA`), HP/AC/SPD/Prof/DC, Alignment, AI Bias, Background, Proficiencies, Active Blessings, Equipped Gear, and Hero Quick-Belt consumables.

### 2026-12-08 — Milestone 5.2: Combat Music Playback Fix, Drag-and-Drop Bench-to-Battlefield Roster & Formation Persistence (`main`)
- **Combat Music Playback Fix (`src/audio/audioManager.ts`, `src/screens/combatScreen.ts` — zero audio files modified):**
  - Removed the duplicate `playMusic(this.getEncounterMusic())` call in `CombatScreen.enter()` (which fired 0.2ms before `reset()`'s `playMusic()` call and aborted the incoming track's `.play()` Promise).
  - Fixed `WebAudioManager.playMusic()` idempotency guard so calling `playMusic` for the already-active channel/URL during an active crossfade never cancels `fadeTimer` or pauses `musicEl`.
  - Preserved explicit audio MIME types (`audio/ogg`, `audio/mpeg`, `audio/wav`) on preloaded blobs, ignored benign `AbortError`s, auto-rearmed gesture unlock on `NotAllowedError`, retried direct asset URLs if a `blob:` URL fails, and added graceful fallback if a browser (e.g., Safari/WebKit) cannot decode `.ogg`.
- **Bottom-Bar Drag-and-Drop Bench Roster & 3D Red/Green Battlefield Preview (`src/ui/benchDrawer.ts`, `src/render/vfxManager.ts`, `src/screens/combatScreen.ts`, `src/sim/economy.ts`, `src/style.css`):**
  - Redesigned `BenchDrawerUI` into a bottom-bar **Reserve Bench Tray** during `STAGING` with draggable hero portrait cards and a floating color-coded status pill.
  - Added `VfxManager.showBenchDragPreview(...)` rendering the dragged hero's 3D pixel model directly on the battlefield: **RED** when all 4 active slots are filled and hovering empty ground, **GREEN** with an emerald swap ring when hovering over any battlefield hero (swapping bench ↔ field at that hero's exact coordinates), or **GREEN** when deploying into an open `<4` slot (`deployFromBench`).
- **Last Formation Persistence Across Skirmishes (`src/sim/economy.ts`, `src/ui/stagingControls.ts`, `src/screens/combatScreen.ts`):**
  - Added `RunState.savedFormationPositions` saved whenever heroes are dragged on the battlefield, formations are applied, bench swaps/deploys happen, or initiative is rolled — automatically restoring the player's last formation at the start of every subsequent skirmish.

### 2026-12-08 — Milestone 5.1: Slay the Spire Rarity Pity, ~50% Gold Economy Rebalance, 13-Rank Acts & Scrollable Roster/Items UI (`main`)
- **Slay the Spire–Style Progressive Rarity Pity (`src/data/items.ts`, `src/sim/economy.ts`, `src/sim/eventResolver.ts`):**
  - Replaced uniform rarity draws with `rollStsGearDrop` / `rollStsGearBatch` tracked per run via `RunState.rarePityOffset` (starting at `-5%`), keeping all drops **100% class-unweighted across all 12 classes** inside each rarity tier.
  - Starter Pack rolls strictly Common/Uncommon (`70%` / `30%`, `0%` Rare/Legendary); Floors 1–4 Skirmishes have `0%` Legendary chance; Elites (`5% + offset`), Bosses (`25% + offset`), Shops (`3% + max(0, offset/2)`), and Events (`4% + offset`) build pity (`+1.5%` Common, `+1.0%` Uncommon/Rare, cap `+35%`) and immediately reset `rarePityOffset` to `-5%` whenever any Legendary drops.
  - Fixed Crossroads Peddler Upgrade Trade (`applyPeddlerUpgradeTrade`) to upgrade strictly to the exact next rarity tier instead of jumping straight to Legendary.
- **Gold Economy Rebalance (~50% Reduction) (`src/sim/economy.ts`, `src/sim/eventResolver.ts`):**
  - Reduced Starting Gold (`35G` → `15G`), combat skirmish/elite/boss gold payouts (~50% cut, `actGoldMult` `0.35` → `0.25`), Camp Forage (`+10/+16G` → `+6/+10G`), positive `?` Event gold (`0.55×`), Profane Anvil melt (`2×` → `1.25×`), and Patron gold boons so parties reach the first Town Hub with **~35–50 Gold** (aligned with `12–25G` shop items and recruits).
- **Expanded 13-Rank Acts (+3 More Skirmish/Encounter Ranks per Act) (`src/sim/mapGen.ts`, `src/screens/actMapScreen.ts`, `src/style.css`):**
  - Expanded Acts 1–3 from 10 to **13 Ranks** (9 non-town/non-boss skirmish/elite/event ranks per Act — 3 floors before each Town Hub), placing the 3 guaranteed lockstep Camp/Town stops at **Ranks 4, 8, and 12** and the **Act Boss at Rank 13**.
  - Updated `actMapScreen.ts` (`nodeCoords(node, maxRank)`, `I..XIII · BOSS`) and tightened `.map-node` sizing (`48px` / Boss `60px`) for clean layout on the unmarked `#efe2c4` parchment atlas.
- **Scrollable `[I]` Roster & Items Drawer (`src/screens/rosterDrawerOverlay.ts`, `src/style.css`):**
  - Added `.roster-scroll-body` (`flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable;`) with parchment-styled custom scrollbars and pinned header/tabs so neither Hero Sheet details nor Party Pack / Quick-Belt tiles are clipped on smaller viewports.
- **Docs & Verification (`docs/GDD.md`, `docs/UI_SPEC.md`, `scripts/simSmoke.ts`, `HANDOFF.md`):**
  - Updated `scripts/simSmoke.ts` for 13/13 Act 1 E2E clear and added explicit StS rarity pity assertions (`0%` starter/early-floor Legendaries & reset to `-0.05` on Legendary drop).
  - `npm run typecheck`: `0` errors; `npm test`: all passed; `npm run build`: `84 modules` cleanly built; decoupling check: `0` violations.

### 2026-12-08 — Milestone 5: 12-Class Wildcard Subclasses, Named Legendary Recruits & Golden Relics, Patron Continuity, 45 Non-Repeating Events & Persistent 5e Action Economy (`main`)
- **All 12 Starting Classes & Open Wildcard Subclass Pool (`src/sim/characterGen.ts`, `src/screens/rosterDrawerOverlay.ts`, `src/screens/campfireScreen.ts`):**
  - Replaced hardcoded 4-class run-start party generation with a 4-distinct-class random draw across all 12 D&D 5e classes (`createStarterLevel3Party`, excluding Legendary Recruits) plus a one-time free Pre-Fight-1 **Class & Subclass Swap** on the `[I]` Roster Drawer.
  - Decoupled subclasses into an Open Wildcard Pool (`Unbound / null`, `Standard Matching`, or `Cross-Class Anomaly`), safely gating parent-class resources (Ki/Rage/Wild Shape) so cross-class synergies (e.g., Fighter + *Hexblade*, Rogue + *Way of Shadow*) and cursed mismatches resolve cleanly without crashing, tagged with color-coded badges (`UNBOUND`, Standard, amber/crimson `⚡ ANOMALY`).
- **Named Legendary Recruits & Golden-Hue Legendary Equipment (`src/data/items.ts`, `src/sim/characterGen.ts`, `src/sim/economy.ts`, `src/sim/combatEngine.ts`, `src/style.css`):**
  - Added 12 MTG-style named `LEGENDARY_RECRUITS` (proper name + epithet, signature quirk, +1 Bonus Feat) appearing rarely in Town Tavern boards, Patron Ascensions, and `?` events, rendered with golden crown frames and callouts.
  - Added 8 build-defining named Legendary Relics (`sunblade_dawn`, `bloodreaver_scythe`, `aegis_eternal_bastion`, `mantle_spell_sovereign`, `chronomancer_astrolabe`, `plate_unbroken_titan`, `quiver_infinite_stars`, `grimoire_shattered_weave`) integrated into 100% unweighted `pickUnweightedRandomGear`, styled with a distinct warm gold glow (`#f5c443` / `#ffd76b`), plus Outfitter +50% Pack sellback.
- **Patron Continuity Across Acts 1–3 & 45 Non-Repeating `?` Events (`src/data/blessings.ts`, `src/data/events.ts`, `src/sim/eventResolver.ts`, `src/sim/mapGen.ts`, `src/screens/blessingScreen.ts`, `src/screens/actMapScreen.ts`, `src/screens/eventScreen.ts`, `src/app/saveManager.ts`, `public/assets/art/`):**
  - Locked `selectedPatronId` on run start; Post-Boss Visitations (`phase: 'post_act'`) now present 2–3 exclusive **Patron Ascension Blessings** from that same chosen Patron after Act 1, Act 2, and Act 3 Bosses before advancing Acts or entering Endless Mode.
  - Added 15 non-repeating `?` events per Act (45 total, deduplicated via `seenEventIds`), disposition wax-seal badges (`Fortune`, `Peril`, `Crossroads`, `Skill Check`), custom Act 1–3 & Event artwork (`public/assets/art/acts/`, `public/assets/art/events/`), inline interactive panels (Mirror stat swap, Profane Anvil mastery/melt, Spell-Stitcher graft, Crossroads Peddler upgrade), Blood-Ink cross-lane map paths, and Ambush encounters (`mimic_ambush`, `toll_bandits`). Fixed `SaveManager.loadMeta()` to preserve `highestEndlessWave` and `endlessUnlocked`.
- **Persistent 5e Action Economy, 2-Slot Hero Quick-Belts, Hard/Hell Resource Punishments & Pre-Fight AI Resource Stance (`src/sim/types.ts`, `src/sim/rules5e.ts`, `src/sim/ai.ts`, `src/sim/combatEngine.ts`, `src/ui/stagingBar.ts`, `src/screens/combatScreen.ts`, `src/ui/hud.ts`, `src/ui/postCombatModal.ts`):**
  - Persisted L1–6 Spell Slots, Warlock Pact Slots, and Class Charges across fights until Short/Long Rest; wired auto-triggered 2-slot Hero Combat Quick-Belts, Reactions (*Shield*, *Counterspell*, *Uncanny Dodge*, *Riposte*, Opportunity Attacks), and Concentration Advantage.
  - Added Hard/Hell punishments: Reinforcement Waves (`<=50%` enemy HP/count on Elite/Boss encounters), Phase-2 Boss Enrage (`<=40%` Boss HP + Legendary surge), Arcane Backlash Aura (`20 ft`, `1d6 * slotLevel` Psychic recoil on L3+ spells), Grievous Wounds (`-50%` healing for 1 cycle), and Potion Sickness (`-50%` healing after >1 potion).
  - Added 3-way Pre-Fight **AI Resource Stance** toggle (`Unleash All` | `Balanced` | `Cantrips & Steel`) on `StagingBarUI`, L1–6 spell slot pips, and `GRIEVOUS WOUNDS` / `POTION SICKNESS` HUD chips.
- **Docs & Verification (`docs/GDD.md`, `docs/UI_SPEC.md`, `docs/ROADMAP.md`, `scripts/simSmoke.ts`, `HANDOFF.md`):**
  - Synced all design/UI/roadmap docs and `scripts/simSmoke.ts`.
  - `npm run typecheck`: `0` errors; `npm test`: all passed (45 Act 1–3 events, 3 lockstep Town stops, 12-class starter, Wildcard subclasses, Legendary Recruits/Relics, Patron Ascensions, 10/10 Act 1 Story E2E Boss clear); `npm run build`: `84 modules` built cleanly; decoupling check: `0` violations.

### 2026-12-08 — Tabletop Parchment & Wax-Seal UI Overhaul + Recursive Audio Discovery (`main`)
- **Tabletop UI Art & Texture Kit (`public/assets/art/ui/`):** Generated 5 painted/HD-2D assets (`title_backdrop.png`, seamless `parchment_tile.png`, `altar_visitation.png`, `map_parchment.png`, `camp_town_bg.png`).
- **Unified Non-Combat Tabletop Parchment & Wax-Seal UI (`src/style.css`, `docs/UI_SPEC.md`, all non-combat screens/overlays):**
  - Layered vellum `.parchment` with seamless `parchment_tile.png`, double-ruled sepia ink borders (`#3b2616`), brass corner filigree brackets, embossed crimson/gold/emerald wax seals, tattered ribbon banners, and beveled bronze/gold tabletop plaques (`.plaque-btn`).
  - Overhauled `MAIN_MENU` (full-bleed `title_backdrop.png`, flickering torch/ember accents, ornate gold-and-iron crest, interactive wax-seal difficulty selector), `BLESSING_SELECT` (`altar_visitation.png` + 3 illuminated tarot Boon cards), `ACT_MAP` (`map_parchment.png`, curved hand-inked dotted SVG trails, illustrated SVG landmarks, embossed crimson wax ring on current node), unified `CAMPFIRE & TOWN WAYSTATION` (`camp_town_bg.png` + Long Rest/Level-Up, Tavern Recruitment/Bench, and Outfitter Supplies tabs on both guaranteed rest ranks), `EVENT`, `POST_COMBAT`, `RUN_SUMMARY`, `ROSTER_DRAWER` (engraved gear slots), `BESTIARY` (Monster Manual folio), and `PAUSE_MODAL`. Active 3D HD-2D combat arena, hands-off rules, and `src/sim/` left completely untouched.
- **Recursive Audio Discovery & Filename-First Routing (`vite.config.ts`, `src/vite-env.d.ts`, `src/audio/audioManifest.ts`, `src/audio/audioManager.ts`):**
  - Added build-time recursive scanner over `public/assets/audio/` (`virtual:audio-manifest`) supporting `.wav`, `.mp3`, `.ogg`, `.m4a`, `.flac`, spaces in folder names, nested subfolders (e.g., `world/sound effects/`), and empty folders with zero warnings.
  - Added filename-first matching with secondary folder hints (`combat`, `event`, `interface`, `inventory`, `misc`, `npc`, `title menu`, `world`), smooth music fades/looping (`title`, `map`, `combat`, `boss`, `campfire`, `tavern`, `waystation`, `event`, `npc`), `±8%` pitch jitter on repeated combat/weapon SFX, and Web Audio procedural fallbacks.

### 2026-12-08 — Complete Playable Act 1 Demo: Blessings, Branching Map, 6 Events, Campfire Level-Up Hub, Hands-Off Combat & HD-2D Fantasy Art (`main`)
- **Removed Guild Promotions & Built Campfire Level-Up Hub (`src/sim/characterGen.ts`, `src/sim/economy.ts`, `src/screens/campfireScreen.ts`, `src/screens/recruitmentScreen.ts`):**
  - Completely removed duplicate-class "Guild Promotions" (`PromotionTier`, `promotionTier`, `promotionFeats`) from sim, economy, recruitment UI, roster sheet, and tests. Outpost hires enter Active/Bench directly; Waystation rest is now `Field Medic Patch-Up` (`+50%` HP).
  - Built full `CAMPFIRE` Level-Up Hub (`./assets/art/campfire_scene.png`): Long Rest recovers 100% HP & cashes in banked Roster-Wide XP into Hero Levels & Level-Up Points; spend points on `+2` Ability Score Increases or Campfire Feats (`Tough`, `Alert`, `War Caster`); prune unwanted AI abilities/spells with live 3-segment Behavior Bar preview; pick 1 Camp Action (`Sharpen Blades`, `Tactical Briefing`, `Forage & Brew`).
- **Patron Blessings System (`src/data/blessings.ts`, `src/screens/blessingScreen.ts`, `src/sim/combatEngine.ts`, `src/ui/topBar.ts`, `src/screens/rosterDrawerOverlay.ts`):**
  - Added 6 selectable D&D Patron Blessings (`Shadow`, `Mercy`, `War`, `Arcane`, `Iron Bulwark`, `Fortune`) offered at Run Start (right after Tavern Draft) and Post-Act Victory (after defeating the Act 1 Boss).
  - Wired all 6 Blessings into `computeEffectiveSheet`, `CombatEngine`, and `applyPostCombatSync`, with active Blessing medallions rendered on the Top Bar and Character Sheet.
- **Full 9-Rank Act 1 Branching Map, 6 `?` Events & Act 1 Boss (`src/sim/mapGen.ts`, `src/data/encounters.ts`, `src/data/events.ts`, `src/sim/eventResolver.ts`, `src/screens/actMapScreen.ts`, `src/screens/eventScreen.ts`, `src/screens/runSummaryScreen.ts`):**
  - Built deterministic 9-Rank Act 1 Map (`The Shattered Borderlands`): Rank 1 `Borderland Scouts` (`wave1`), Rank 2 `Goblin Ambush` (`wave2`), branching Standard/Elite/Event/Outpost choices, **exact 2 guaranteed Campfire ranks across every branch** (Rank 4 mid-act & Rank 8 pre-boss), and Rank 9 **Act 1 Boss: Bugbear War-Chief**.
  - Added 6 illustrated Act 1 `?` Events with party-best d20 ability/proficiency checks and Background auto-passes (`Criminal`, `Acolyte`, `Sage`, `Noble`, `Soldier`, `Outlander`).
  - Added illustrated `RUN_SUMMARY` Victory/Defeat Chronicle screen and Boss Victory banner in `POST_COMBAT`.
- **100% Hands-Off Active Combat & Collision Deadlock Fix (`src/sim/combatEngine.ts`, `src/ui/callouts.ts`, `src/ui/hud.ts`, `src/screens/combatScreen.ts`, `src/app/hotkeys.ts`):**
  - Removed all mid-fight clicking on cast callout bubbles (`pointer-events: none`), manual DM Inspiration button, and `1–4` hotkeys; replaced with a read-only `DM INSPIRATION: AUTO SAFETY NET ACTIVE` status badge and automatic blunder veto in `CombatEngine.startUnitTurn()`.
  - Fixed a latent collision deadlock where unconscious (`downed`/`stable`) heroes acted as immovable pillars blocking conscious units from reaching melee range.
  - Wired `[M]` (Act 1 Map), `[I]` (Roster Drawer), and `[Esc]` (Pause) across all Act 1 screens.
- **Custom HD-2D Fantasy Art & Framing (`public/assets/art/`, `src/style.css`):**
  - Generated 11 custom fantasy scene & event artworks into `public/assets/art/` (`title_keyart.png`, `blessing_shrine.jpg`, `act1_map_bg.png`, `campfire_scene.png`, `boss_banner.png`, `event_vault.png`, `event_shrine.png`, `event_courier.png`, `event_dice.png`, `event_forge.png`, `event_obelisk.png`) and framed every Act 1 screen in carved walnut, burnished gold, and parchment styling.
- **Docs & Verification (`docs/GDD.md`, `docs/UI_SPEC.md`, `docs/ROADMAP.md`, `scripts/simSmoke.ts`):**
  - Updated all design/UI/roadmap docs and expanded `scripts/simSmoke.ts` with 20-seed Campfire invariant, all 6 Blessings, all 6 Events, Campfire Leveling, and a full 9-node Act 1 Story Mode E2E Boss clear test.
  - `npm run typecheck`: `0` errors; `npm test`: all passed (Wave 1 Story `100.0%`, Act 1 E2E `9/9` nodes / `2` Campfires / Boss cleared); `npm run build`: `82 modules`, `dist/assets/art/` bundled; decoupling check: `0` violations.

### 2026-12-07 — Testing Procedures Policy Codified (`main`)
- **Testing Split Documented (`HANDOFF.md` Sections 1, 3 & 7):** Codified that agents perform automated CLI checks (`npm run typecheck`, `npm test`, `npm run build`, sim/DOM decoupling) and verify `.github/workflows/deploy.yml` succeeds, while **all functional and browser testing is performed by the user directly on the live GitHub Pages site** (`https://hembree8991-design.github.io/nat-1-chronicles/`).

### 2026-12-07 — Wave 1 Rebalance & 4 Selectable Difficulty Modes (`main`)
- **Difficulty Modes (`src/sim/difficulty.ts`, `combatEngine.ts`, `economy.ts`, `saveManager.ts`):** Added four selectable difficulty modes — **Story** (default), **Normal**, **Hard**, and **Hell** — persisted in active `RunState`, `Settings`, and documented in `docs/GDD.md`:
  - **Story (Default):** `0.70x` enemy HP, `0.65x` enemy damage, `-2` enemy attack/DC penalty, `1.15x` slower enemy action timers, `+20%` hero HP cushion, `1.25x` Gold/XP gain.
  - **Normal:** `1.00x` enemy HP/damage/timers, `+0` attack/DC mod, standard Gold/XP.
  - **Hard:** `1.25x` enemy HP, `1.20x` enemy damage, `+1` enemy attack/DC bonus, `0.90x` faster enemy timers, `1.20x` Gold gain.
  - **Hell:** `1.50x` enemy HP, `1.40x` enemy damage, `+2` enemy attack/DC bonus, `0.80x` faster enemy timers, `1.35x` Gold gain.
- **Wave 1 Opener Rebalance (`src/data/enemies.ts`, `src/data/encounters.ts`, `src/screens/combatScreen.ts`):** Added `wave1` (*Wave 1: Borderland Scouts*) as the default New Run opening battle against 3 light enemies — 2× `Goblin Scout` (`11` base HP, `AC 12`, `+3`, `1d4+1` piercing) and 1× `Goblin Slinger` (`9` base HP, `AC 11`, `+3`, `1d4+1` bludgeoning) — cleanly spaced at `x: -16, y: ±10` and `x: -34, y: 0`.
- **UI & Live Sync (`tavernDraftScreen.ts`, `settingsModal.ts`, `mainMenuScreen.ts`, `topBar.ts`, `postCombatModal.ts`, `main.ts`, `style.css`):** Added interactive Difficulty selectors in Tavern Draft and Settings → Gameplay (with live modifier summaries), active difficulty pill on Main Menu (`New Run`), Top Bar, and Post-Combat modal (alongside `+Gold` and `+XP` spoils), and live Staging refresh when switching difficulty.
- **Verification (`nat-1-chronicles` on `main`):**
  - `npm run typecheck`: `0` errors (`tsconfig.json` & `tsconfig.sim.json`).
  - `npm test`: passed (`Wave 1` Story Lvl 1 party `100.0%` win rate across `100` runs; strict Story/Normal/Hard/Hell HP, timer, Atk/DC, Hero HP cushion, and Gold/XP assertions passing; `Skirmish` Normal `77.5%`, `Mini-Boss` Normal `46.5%`).
  - `npm run build`: `exit 0` (`73 modules`).
  - Decoupling check (`src/sim/`, `src/data/`): `0` DOM/Three.js references.

### 2026-12-07 — Cloud-Only Environment & Strict `main`-Only Git Policy (`main`)
- **Cloud-Only Workflow:** Transitioned project operations to a strictly cloud-only environment — removed all local workstation, Windows CLI (`C:\Program Files\GitHub CLI\gh.exe`), and local-only setup assumptions from `HANDOFF.md`.
- **Strict `main`-Only GitHub Policy:** Mandated that all GitHub operations commit and push directly to `origin main` with zero feature/topic branches and zero Pull Requests.

### 2026-12-07 — Milestone 1.5 & Milestone 2: HD-2D Shell, Title Music, Tavern Draft, Recruitment & Roster Drawer (`main`)
- **Title Music & Audio Pipeline (`src/audio/audioManager.ts`, `public/assets/audio/music/title theme/first_light_particles.wav`):** Added `first_light_particles.wav` (~24.1 MB) and wired looping `'title'` playback into `WebAudioManager` (`playMusic`, `getMusicState`), hooked up to `MAIN_MENU` with live Master/Music slider & Mute support and graceful fallbacks for unloaded tracks.
- **HD-2D Retro App Shell (Milestone 1.5):** Upgraded to full `AppStateMachine` + `Router`, persistent `SaveManager`, global `hotkeys.ts`, global keyword tooltips, retro toast system, dual navy-gold / aged parchment CSS theme, `UnitView` + procedural pixel sprites + lighting/particles/bloom, `arenaDiorama`, `courtyardDiorama`, Boss HP strip, Pixel Dice Tray, `BattleStatsTracker` + worst `AI_BLUNDER` modal, and `75s` `SUDDEN_DEATH` stalemate fatigue.
- **Procedural Character Gen, Gear & Economy (`src/data/races.ts`, `backgrounds.ts`, `items.ts`, `src/sim/characterGen.ts`, `economy.ts`):** `4d6 drop lowest` stats, 8 Races, 7 Backgrounds + party perks, proficiencies, Traits/Flaws, Alignments, 3-segment Tendency Bar, 17 gear items & 6 consumables, shared Party Pack, 4 Active + 2 Bench slots, 4-slot Consumable Belt, `50%` Gold Severance Refund, and zero-loss gear return on dismissal or combat death.
- **Milestone 2 Screens, Dioramas & HUD Wiring:** Built `tavernDiorama.ts`, `waystationDiorama.ts`, `TAVERN_DRAFT`, `RECRUITMENT`, and `ROSTER_DRAWER` (`I`).

### 2026-12-07 — Document Working GitHub CLI & Actions Pages Workflow
- **Workflow Documentation Updated:** Updated `README.md` and `HANDOFF.md` Section 7 to document the verified **GitHub CLI (`gh`) + Git HTTPS (`gh auth setup-git`) + GitHub Actions Pages** workflow.

### 2026-12-07 — GitHub Repository Published & GitHub Pages Live
- **Repository & Branch Push:** Created public repository `hembree8991-design/nat-1-chronicles` and pushed `main` (`60b08ea`) via authenticated `gh` CLI.
- **GitHub Pages Enabled:** Configured GitHub Pages with **Source = GitHub Actions** (`build_type: workflow`), serving at `https://hembree8991-design.github.io/nat-1-chronicles/`.
- **Deployment Workflow Verified:** `.github/workflows/deploy.yml` run `47976628200` succeeded and live site loaded HTTP `200`.

---

## 5. Current Status & Open Checklist

### Milestones 1–5 Deliverables
- [x] Master Specs synced (`docs/GDD.md`, `docs/UI_SPEC.md`, `docs/ROADMAP.md`, `HANDOFF.md`)
- [x] Pure TypeScript 5e Simulation & Decoupled Data (`src/sim/`, `src/data/`, `0` Three.js/DOM imports)
- [x] **12-Class Run-Start Party & Open Wildcard Subclass Pool** (4 distinct classes at L3 + Pre-Fight-1 free Class/Subclass Swap + Unbound / Matching / Cross-Class Anomaly subclasses)
- [x] **Named Legendary Recruits (+1 Bonus Feat) & Golden-Hue Legendary Relics** with Slay the Spire–style progressive rarity pity (`rarePityOffset`, `0%` early-floor Legendaries, 100% class-unweighted inside each tier) & Outfitter +50% Pack sellback
- [x] **Rebalanced Gold Economy (~50% Cut):** `15G` starting gold & scaled skirmish/event/camp payouts targeting **~30–50G** arriving at the first Town Hub
- [x] **Expanded 13-Rank Acts (Level 3 → 12):** 9 encounter/event ranks per Act (+3 skirmish floors per Act), 3 lockstep Town stops at Ranks 4, 8 & 12, and Act Boss at Rank 13 + Same-Patron Ascension Visitations & Endless Wave Simulator
- [x] **45 Non-Repeating `?` Events (15 per Act)** with disposition seals, custom Act/Event art, inline interactive panels, Blood-Ink paths, and ambush battles
- [x] **Persistent 5e Action Economy, 2-Slot Hero Quick-Belts, Reactions, Hard/Hell Resource Punishments & Pre-Fight AI Resource Stance Toggle** (`Unleash All` / `Balanced` / `Cantrips & Steel`)
- [x] **Combat Music Playback Fix:** Eliminated duplicate `enter()`/`reset()` `playMusic` abort race, fixed mid-crossfade idempotency, preserved blob MIME types, and added direct-URL / browser-codec fallback without modifying any audio files
- [x] **Bottom-Bar Drag-and-Drop Reserve Bench & Last Formation Persistence:** Drag bench hero cards from the bottom tray onto the 3D battlefield (RED model on empty ground when 4/4 full, GREEN model + swap ring over any battlefield hero to swap bench ↔ field, GREEN deploy on open `<4` slot); next skirmish automatically restores your last saved formation
- [x] **Clean Subclass Presentation, Boon-Gated Swap & Comprehensive Tooltips:** Removed Standard/Anomaly/Unbound meta-labels, gated Pre-Fight-1 free swap strictly behind *Tymora's Wild Re-Roll*, and added rich parchment hover tooltips (`z-index: 500`, edge-clamped) across all 37 subclasses, class charges (*Second Wind*, *Action Surge*, *Rage*, *Ki*, etc.), spell slots, prepared spells, fighting styles, feats, Live AI Action Weights, stats, proficiencies, blessings, gear, and Quick-Belt items
- [x] **Basic Mundane (+0) Starting Gear & Zero Starting Potions:** Every party member starts equipped with authentic non-magical class gear (`BASIC_STARTER_ITEMS`), an empty Party Pack (no `+1` starting gear), and empty Consumable Pouch & Hero Quick-Belts (no starting potions)
- [x] **Diegetic Overhead Red HP & Blue Spell Slot Bars (`OverheadBarsUI`):** Removed side enemy health window, bottom party health window, and separate boss health bar from combat; all party members and enemies now display a calculated Red HP bar (`cur/max` or `cur+temp/max`) and Blue Spell Slot bar (summed across L1–L6) directly above their heads, with callout bubbles and floating combat numbers offset cleanly above
- [x] **Reliable Gear Click & Drag-and-Drop Equipping:** Fixed `dataTransfer` drag-and-drop, child `pointer-events: none`, `.drop-valid` slot highlights, smart slot auto-routing (shields/focuses/accessories route straight to Attunement), Equipped Gear row visible on both Roster & Items tabs, and clear toast feedback for every equip or block (e.g. *Ilmater's Martyrdom*)
- [x] **Scrollable `[I]` Roster & Items Drawer (`.roster-scroll-body`)** with mouse-wheel parchment scrollbar so hero details and inventory tiles are never cut off
- [x] **100% Hands-Off Active Combat** with Automatic DM Inspiration Safety Net & clean unmarked `#efe2c4` parchment map with `#111111` ink lines preserved
- [x] **Milestone 6.2 — Universal Paper UI (`character_sheet.jpg`), Full-Screen Map Scroll (`map.png`), Zero Digital Lines, 1 Spell Drop / Town Visit & Natural Class Subclasses Only**
- [x] **Milestone 7 — Pure Black Ink (`#000000`) Typography, 9 Act 1–3 Combat Arenas (`public/assets/sprites/arenas/`), 34 Starting Gods (inc. Ao's Mortal Avatar Custom Sheet + 2-Fight Gold Tithe), 90 Non-Repeating Events (30/Act), Smart 5e Auto Level-Up, Flat 15% Shop Legendary Recruit Rate & Expanded Enemy/Encounter Variety**
- [x] **Milestone 7.2 — Pure Black Ink Only (`#000000`, Removed Grey Text / Ink Shader Option), Solid Black Borders on All Buttons/Bubbles/Cards/Dividers Across Main Menu & Town, and Town Hero Level-Up Card AI Bias Overflow Fix**
- [x] **Milestone 7.3 — Handwritten `Caveat` + `Patrick Hand` Black-Ink Redo & Browser Force-Dark-Mode Opt-Out (`color-scheme: light only`, `darkreader-lock`)**
- [x] **Milestone 7.4 — 12 Distinct Party Member Character Models (`barbarian`, `bard`, `cleric`, `druid`, `fighter`, `monk`, `paladin`, `ranger`, `rogue`, `sorcerer`, `warlock`, `wizard`) with Unique Sprites, Poses, Portraits, Ground Rings & Formation/AI Parity**
- [x] **Milestone 8 — 104 Official 5e Subclasses (PHB + Xanathar's + Tasha's + Fizban's/EGtW) w/ Real Mechanics, Interactive God Rework (Tiamat Sole Raw-Stats God), 100% XP-Driven Leveling & Campfire Double-Level Bug Fix, Title Menu Class Name Changer & 96 Quirky `?` Events**
- [x] **Milestone 8.1 — Rename to *Auto Party*, Minimal Title & Act Map Screens, Remove Redundant `[I] Character Sheet & Items` Button & Default-Hidden Combat Log**
- [x] **Milestone 8.2–8.4 — Full 5e Expansion (34 Feats, 13 Fighting Styles, 18 Skills + Expertise, 16 Races, 14 Backgrounds, 55 Spells w/ 3D VFX), Strict 5e ASI Schedule, Natural-20 Legendaries & 42 Starting Boon Deities**
- [x] **Milestone 9 — Silvanus Forage Fix, Healing Potion Auto-Equip to Last-Fight Members, Locked Battle Speed, Procedural Legendary Names, 220+ New D&D Items (256 Total) + Off-Hand Weapon Slot & Campfire Frequency Toggle, Truly Random Uncatered `?` Events, Static Act II/III Boons + 4th Option to Pivot Starting Boon, Enemy Tactical Strengths/Weaknesses (10 Traits) & 3 Unique Act Bosses**
- [x] **Milestone 10 — 13 Damage-Type Synergy Engine Starting Boons (55 Total Deities, 1 per 5e Damage Type, guaranteed 1 per starting draft) & 27 Damage-Type Combo Payoff/Enabler Items (283 Total Items) with Party Hit/Kill Tracking & In-Combat Bounty Gold**
- [x] **Milestone 10.1 — Boss Fight Full Heal, Strict Arena Bounds Containment (`ARENA_BOUNDS` enforced across spawns/AI/movement/knockbacks/formations/staging), Auto-Swap Reserve Bench Matchup Optimizer (`⚡ Auto-Matchup` + `Auto-Swap: ON/OFF`), Complete Wounded System Removal & Town Outfitter Overhaul (1W/1OH/1A/3Att + Static Act Potions + Escalating Reroll)**
- [x] **Milestone 10.2 — Post-Combat Spoils Hover Tooltips, Proficiency-Filtered Direct Equip Dropdown (`Equip to Party ▾`), Side-by-Side Build Comparison Popover (Green `+` / Red `−`) & 100% Shared Party EXP for Non-Participating Bench Members**
- [x] **Milestone 10.3 — Subclass-Perfect Legendary Stat Arrays (`[20, 18, 16, 14, 12, 10]` + Lv.4+ ASIs across all 12 classes / 104 subclasses) With Randomized Cantrips, Spells & Traits**
- [x] **Milestone 10.4 — Replaced *The Lantern of the Lost Scout* (`act1_dwarven_tinker_wagon`) & All Cross-Lane Map Pathing Event Options Across Acts 1–3 + Health-First Auto-Swap Reserve Bench**
- [x] `npm run typecheck`, `npm test`, `npm run build`, and decoupling check (`0` violations) passing (`0` errors)
- [x] **Pushed directly to `main`** (`origin/main`) triggering `.github/workflows/deploy.yml`
- [ ] **User functional testing of Milestones 10–10.4 on live GitHub Pages (`https://hembree8991-design.github.io/nat-1-chronicles/`)**

---

## 6. Plans & Next Steps

### Immediate Next Steps
1. **User Live Testing on GitHub Pages (`https://hembree8991-design.github.io/nat-1-chronicles/`):**
   - **Milestone 10:** Test the **13 Damage-Type Synergy Engine Starting Boons** (e.g., *Azuth's Force Bounty* +5G Force kills & Gold-scaled Force damage, *Akadi's First Thunder* battle-start AoE Thunder Strike + *Stormcaller's Tuning Fork* Thunder hit counter scaling) and the **27 new Combo Payoff/Enabler items**.
   - **Milestone 10.1:** Verify units stay strictly inside the visible arena during combat (including kiting, knockbacks, leaps, and boss fights), confirm full HP heal across party + bench after Boss fights, try the **`⚡ Auto-Matchup`** button & **`Auto-Swap: ON/OFF`** bench toggle before fights, confirm zero Wounded UI/stacks remain, and test the **Town Outfitter** guaranteed slots (1 Weapon, 1 Off-Hand, 1 Armor, 3 Attunements + static Act healing potion) and **Reroll Outfitter** button.
   - **Milestone 10.2:** After a battle victory, hover item spoils to inspect full item info, open **`Equip to Party ▾`** to see proficient party members, hover any hero in the dropdown to view the side-by-side comparison card with **green `+` / red `−`** party-build indicators, equip directly from the spoils screen, and confirm bench heroes receive 100% shared party EXP.
   - **Milestone 10.3:** Inspect Legendary recruits in the Tavern / Recruitment Office (and any natural-20 Legendaries) to verify they spawn with the exact `[20, 18, 16, 14, 12, 10]` stat array tailored to their subclass while still rolling random cantrips, spells, traits, and races.
   - **Milestone 10.4:** Confirm *The Lantern of the Lost Scout* is replaced by *The Dwarven Tinkering Wagon*, zero `?` events offer cross-lane map pathing, and **Auto-Swap / Auto-Matchup** swaps injured heroes out for healthy bench teammates before weighing enemy matchups.
2. **Future Polish Backlog (`docs/ROADMAP.md`):**
   - Pre-publish IP/name sanitization pass across newly added D&D-style items and spells when preparing for public release.
   - Display Hero Quirks & Mutating Relic countdown badge directly on the `[I]` Character Sheet & Top Bar if desired.
   - Persistent mid-run `Continue Run` serialization in `SaveManager` and weapon-strike frame-synced combat SFX.


---

## 7. CI/CD, Testing Procedures & Cloud-Only Repository Workflow

### Cloud-Only Environment Rules
- **No Local Anything:** All development, automated checks, builds, and GitHub operations happen exclusively inside the cloud environment (remote Linux VM). Never introduce local machine paths, Windows CLI instructions, or local-only workflows.
- **Pre-Authenticated Cloud Tooling:** `git` and the `gh` CLI are pre-authenticated in the cloud environment for `https://github.com/hembree8991-design/nat-1-chronicles.git`. Do not run interactive `gh auth login` flows.

### Testing Procedures (Mandatory Split)
1. **Agent Automated Verification (Pre-Push):** Before every commit to `main`, run the full CLI verification suite:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ! rg -n "\b(three|document|window)\b" src/sim/ src/data/
   ```
   - `npm run typecheck` checks both `tsconfig.json` and `tsconfig.sim.json`.
   - `npm test` runs headless simulation/balance/determinism/economy smoke tests (`scripts/simSmoke.ts`).
   - `npm run build` produces the production Vite bundle in `dist/`.
2. **Agent Deployment Verification (Post-Push):** After pushing to `main`, verify that `.github/workflows/deploy.yml` completes with `conclusion: success` (`gh run list` / `gh run watch`) so the live GitHub Pages site is updated.
3. **User Functional & Browser Testing (Live GitHub Pages Only):**
   - **All functional, interactive, and visual/browser testing is performed by the user on the live GitHub Pages site:** `https://hembree8991-design.github.io/nat-1-chronicles/`.
   - **Do NOT launch dev servers or Browser Preview subagents for functional QA** unless the user explicitly asks for them in that turn.

### Strict `main`-Only Git Policy (Mandatory)
- **Always push directly to `main` (`git push origin main`).**
- **Never create other branches** (no feature branches, fix branches, or staging branches).
- **Never open Pull Requests** (`gh pr create` must never be used).

### Standard Commit & Deploy Flow
1. Run automated verification in the cloud environment (`npm run typecheck`, `npm test`, `npm run build`, decoupling check).
2. Update `HANDOFF.md` per Section 2 (Handoff Maintenance Protocol).
3. Stage, commit on `main`, and push directly to `origin main`:
   ```bash
   git add -A
   git commit -m "<clear commit message>"
   git push origin main
   ```
4. Confirm `.github/workflows/deploy.yml` succeeds and notify the user that the live GitHub Pages site is ready for functional testing.

### GitHub Actions Pages Pipeline (`.github/workflows/deploy.yml`)
Every push to `main` (or manual `workflow_dispatch`) automatically runs `.github/workflows/deploy.yml` on GitHub Actions (`ubuntu-latest`, Node 22):
1. `npm ci`
2. `npm run typecheck`
3. `npm test` (runs `tsx scripts/simSmoke.ts`)
4. `npm run build` (outputs static bundle + `public/assets/` to `dist/`)
5. Uploads `./dist` and deploys to GitHub Pages (`https://hembree8991-design.github.io/nat-1-chronicles/`).
