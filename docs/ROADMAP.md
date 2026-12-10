# Nat 1 Chronicles — Development Roadmap

## Completed Milestones
- **Milestone 1–2 (Core Engine & Character Pipeline):** Deterministic 5e HD-2D combat simulator, 100% hands-off autonomous party AI + automatic DM Inspiration safety net, Three.js HD-2D diorama renderer, procedural character generation (`4d6 drop lowest`, races, alignments, backgrounds, traits).
- **Milestone 3 (Tabletop UI & Audio Pipeline):** Tabletop Parchment & Wax-Seal UI overhaul, recursive `public/assets/audio/` manifest with preloaded gap-free equal-power crossfading, dedicated Normal/Elite/Boss Act 1 combat music.
- **Milestone 4 (Full-Scope Level 3 → 12 Expansion — COMPLETED):**
  - **Run Start & 3-Act Structure:** Level 3 procedural starter party → God/Dark-God Visitation → Acts 1–3 (3 guaranteed Rest/Town stops per Act = 9 total, Levels 3 → 12).
  - **Unified Camp / Town Hub:** Interactive Tabletop Parchment Level-Up Folio (ASI `+2`/`+1/+1`, 10-Feat 1-of-3 Draft, 3-Card Spellbook Scroll Draft, AI Tactical Bias), 12-Class Town Tavern, and Town Outfitter & Armory with Proficiency enforcement.
  - **All 12 D&D 5e Classes & Full Spell Catalog:** All 12 classes with Level 3 subclasses, fighting styles & class skills; full Cantrip & Level 1–6 spell catalog; all 12 damage types & status conditions.
  - **17 Godly Boons & Sacrificial Dark-God Pacts & Endless Wave Simulator:** Full mechanical combat/economy resolution + infinite escalating Endless Wave mode with persistent `highestEndlessWave`.
- **Milestone 5 (Wildcard Expansion, Legendaries, Patron Continuity & Persistent 5e Economy — COMPLETED):**
  - **12-Class Starter Draw & Open Wildcard Subclass Pool:** Random 4-distinct-class starter draw across all 12 classes + one-time free pre-Fight-1 Class/Subclass swap + decoupled Unbound / Matching / Cross-Class Anomaly subclasses resolving safely in `src/sim/`.
  - **Named Legendary Recruits & Golden-Hue Legendary Equipment:** 12 MTG-style named Legendary Recruits with signature quirk + 1 Bonus Feat; 8 named golden-hue Legendary Relics with build-defining mechanics integrated into 100% unweighted random loot and Outfitter stock.
  - **Same-Patron Continuity & 45 Non-Repeating `?` Events:** Locked `selectedPatronId` with Post-Boss Patron Ascension Visitations across Acts 1–3; 15 non-repeating `?` events per Act (45 total) with disposition badges, custom Act/Event art, inline interactive panels, and ambush encounters.
  - **Persistent 5e Action Economy, Quick-Belts & Hard/Hell Punishments:** Persistent Spell Slots (L1–6) & Class Charges across fights until Short/Long Rest; 2-slot auto-use Hero Combat Quick-Belts; Counterspell/Shield/Riposte/Uncanny Dodge/OA reactions; Hard/Hell Reinforcement Waves, Phase-2 Boss Enrage, Arcane Backlash Aura, Grievous Wounds, and Potion Sickness; Pre-Fight AI Resource Stance toggle (`Unleash All` / `Balanced` / `Cantrips & Steel`).

## Future Polish Backlog
- Distinct bespoke pixel sprites per class for all 8 expanded classes (`barbarian`, `bard`, `druid`, `monk`, `paladin`, `ranger`, `sorcerer`, `warlock`).
- Bespoke Act 2 and Act 3 3D diorama lighting/props and enemy sprite variants.
- Weapon-strike frame-synced combat SFX and persistent mid-run save slots.

