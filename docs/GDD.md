# Nat 1 Chronicles — Game Design Document (GDD)

## 1. Core Identity & Combat Pillar
- **Genre:** HD-2D Tabletop D&D 5e Party Autobattler & Roguelike Campaign.
- **100% Hands-Off Active Combat:** Once initiative is rolled, heroes act autonomously using authentic 5e rules, Action / Bonus Action / Reaction economy, Concentration saves, persistent Spell Slots & Class Charges, Quick-Belt consumables, traits, alignments, AI Tactical Bias (*Aggressive / Balanced / Protective*), and the Pre-Fight **AI Resource Stance** (*Unleash All / Balanced / Cantrips & Steel Only*). Players never click mid-fight sprites, bubbles, or legendary actions—the automatic DM Inspiration Safety Net vetoes catastrophic AI blunders on its own.
- **Tactical Mastery Lives Between Fights:** Party formation, gear & proficiency optimization, 2-slot Hero Quick-Belt loading, Interactive Level-Up Folios, Patron Ascensions & Sacrificial Dark-God Pacts, and route selection across Acts 1–3 and the Endless Wave Simulator.

---

## 2. All 12 Starting Classes & Open Wildcard Subclass Pool
- **12-Class Run-Start Party Generation:** Clicking **Start Adventure** draws 4 distinct **Level 3** heroes randomly across **all 12 D&D 5e classes** (`Barbarian`, `Bard`, `Cleric`, `Druid`, `Fighter`, `Monk`, `Paladin`, `Ranger`, `Rogue`, `Sorcerer`, `Warlock`, `Wizard`) with valid starting gear, proficiencies, spells/fighting skills, and `4d6 drop lowest` ability scores. Legendary Recruits are excluded from the run-start party.
- **Tymora's Wild Re-Roll Pre-Fight-1 Swap:** Choosing the *Tymora's Wild Re-Roll* starting boon unlocks a one-time free **Class & Subclass Swap** before the first combat directly on each starter hero's parchment sheet (`[I] Roster & Items`).
- **Open Wildcard Subclass Pool (Unbound / Matching / Cross-Class Anomaly):**
  - Both starting heroes and Town Tavern recruits roll across three outcomes:
    1. **Unbound (No Subclass / `null`):** Pure base class relying on core kit and rolled ability scores.
    2. **Standard Matching Subclass:** A subclass belonging to the hero's own class.
    3. **Cross-Class Wildcard Anomaly:** A subclass drawn from *any* of the other 11 classes—creating broken hybrid synergies (e.g., Fighter + *Hexblade*, Rogue + *Way of Shadow*) or dead-weight mismatches (e.g., Wizard + *Path of the Berserker*) that resolve safely without crashing when parent resources are absent.

---

## 3. Legendary Recruits, Smart Auto Level-Up & Golden-Hue Legendary Equipment
- **Named MTG-Style Legendary Recruits (+1 Bonus Feat, Flat 15% Shop Rate):** 12 named Legendary champions with proper name + epithet (e.g., *"Vaelen Ashwalker, Oathbreaker of the Cinder Spire"*), a signature quirk/trait, guaranteed highest ability score in their class primary stat, and **1 Bonus Feat** above standard progression. Appear at a **flat 15% chance per Town Tavern open or reroll** (max 1 Legendary per board) or via Patron Ascensions / `?` events.
- **Smart D&D 5e Auto Level-Up:** Optional toggle (**Auto-Level on Rest**) plus manual **Auto Level-Up All** and **Auto-Pick Optimal** Folio buttons that invest ASIs into each class/subclass/fighting-style's optimal 5e stats, round paired odd scores with `+1/+1` splits, draft high-impact Feats (*Great Weapon Master*, *Sharpshooter*, *War Caster*, odd-CON *Resilient*, *Tough*) when stronger than a raw ASI, and draft optimal spells.
- **Basic Mundane Starting Gear & Zero Starting Potions:** Every fresh hero begins equipped with authentic mundane (`+0`, non-magical) D&D 5e class gear (*Iron Longsword*, *Chain Mail*, *Scale Mail*, *Leather Armor*, *Hunting Longbow*, *Oak Quarterstaff*, etc.), with an **empty Party Pack** (no `+1` starting gear) and **zero starting potions or consumables** in either Hero Quick-Belts or the Party Consumable Pouch.
- **Slay the Spire–Style Progressive Rarity Pity & 100% Class-Unweighted Loot:** Gear drops remain 100% unweighted across all 12 classes inside every rarity tier, while rarity progression uses a Slay the Spire–style `rarePityOffset` (starting at `-5%`): Skirmishes (`0% + offset` Legendary — `0%` on Floors 1–4), Elites (`5% + offset`), Bosses (`25% + offset`), Shops (`3% + max(0, offset/2)`), and Events (`4% + offset`). Each non-Legendary roll increases `rarePityOffset` (`+1.5%` Common, `+1.0%` Uncommon/Rare, capped at `+35%`), and any Legendary drop immediately resets `rarePityOffset` back to `-5%`. Named **Legendary Relics** (`rarity: 'legendary'`) feature a warm golden hue (`#f5c443` / `#ffd76b`) and build-defining combat mechanics:
  - *Sunblade of the First Dawn*, *Bloodreaver, Scythe of the Cinder Lord*, *Aegis of the Eternal Bastion*, *Mantle of the Spell-Sovereign*, *Chronomancer's Pocket Astrolabe*, *Plate of the Unbroken Titan*, *Quiver of Infinite Stars*, and *Grimoire of the Shattered Weave*.
- **Tight Gold Economy:** Starting Treasury (`15G`) and ~50% reduced skirmish/event/camp gold payouts target **~30–50 Gold** on arrival at the first Town Hub (where standard gear and recruits cost `12–25G`).

---

## 4. 34 Starting Gods, Three-Act Campaign (Level 3 → 12), 9 Arenas & 90 Non-Repeating `?` Events
- **34 Starting Deities (22 Standard + 12 Sacrificial) & Patron Continuity:** Choosing a Starting Boon locks `selectedPatronId` for the entire campaign (including **Ao, The Incarnate Overgod**, which dismisses 1 starter hero so the player can craft a custom D&D 5e Mortal Avatar sheet from scratch at the price of forfeiting all Gold rewards from the first 2 fights). After defeating the **Act 1** and **Act 2** Bosses, that **same Patron** returns in a Post-Boss Ascension Visitation (`BLESSING_SELECT` `phase: 'post_act'`) offering 2–3 exclusive **Patron Ascension Blessings** before advancing to the next Act's map. Defeating the **Act 3** Final Boss at Level 12 awards a final Patron Ascension and unlocks direct continuation into the **Endless Wave Simulator**.
- **3 Acts × 13 Ranks (9 Encounter/Event Ranks + 3 Lockstep Camp/Town Hubs + Act Boss) = Levels 3 → 12, 9 Combat Arenas & Shuffled Enemy Decks:**
  - **Act 1:** *The Shattered Borderlands* (Lvl 3 → 6; Boss: *Bugbear War-Chief*; diverse openers/skirmishes/elites across kobolds, bandits, spiders, undead, gnolls, orcs, ogres, and goblins; 3 arenas: Classic Dungeon, Stone Hall, Lava Boss).
  - **Act 2:** *The Sunken & Ashen Marches* (Lvl 6 → 9; Boss: *Ossuary Dread-Chief*; undead legions, cult covens, mire trolls/stalkers, gargoyles, stone golems; 3 arenas: Jungle Ruins, Arcane Bridge, Ice Boss).
  - **Act 3:** *The Shattered Sanctum & Abyssal Spire* (Lvl 9 → 12; Boss: *Obsidian Arch-Warlord*; cambions, hellhounds, abyssal warlocks, death knights, obsidian golems, astral sharpshooters; 3 arenas: Poison Pit, Violet Crystal Sanctum, Chained Wrecking-Ball Boss).
  - Ranks **4, 8, and 12** of every Act are guaranteed unified **Town Waystations** (3 skirmish/event/elite floors before each Town; **Rank 13** is the **Act Boss**).
- **30 Non-Repeating `?` Events per Act (90 Total):** Tracked per run via `seenEventIds` with disposition badges (`Fortune`, `Peril`, `Crossroads`, `Skill Check`), inline interactive UI selectors (*Mirror of Inverted Fates*, *Forge of the Profane Master*, *Wandering Spell-Stitcher*, *Altar of the Forgotten Patron*, *Crossroads Peddler*), Bonus Feat / Stat / Slot-Refill / Pack-Upgrade outcomes, and Ambush encounters.

---

## 5. Persistent 5e Action Economy, Quick-Belts & Hard/Hell Resource Punishments
- **Action Economy & Reactions:** Action, Bonus Action, Reaction (*Shield*, *Counterspell*, *Uncanny Dodge*, *Riposte*, Opportunity Attacks), and Concentration (`CON` save `DC = max(10, floor(dmg/2))`, Advantage via *War Caster* / *Mantle of the Spell-Sovereign*).
- **Persistent Spell Slots & Class Charges:** Spell slots (L1–6), Warlock Pact Slots, and Class Charges (*Action Surge*, *Second Wind*, *Rage*, *Ki*, *Bardic Inspiration*, *Lay on Hands*, *Wild Shape*, *Channel Divinity*, *Sorcery Points*) persist across battles until a Short Rest or Long Rest. Depleted casters fall back gracefully to Cantrips and weapons.
- **2-Slot Hero Combat Quick-Belts:** Each hero carries 2 auto-triggered consumable slots (Healing Potions, Antitoxins, Elemental Resistance, Speed, Oil of Sharpness, Spell Scrolls) loaded from the shared 4-slot Party Pouch.
- **Hard & Hell Resource Punishments:**
  - **Reinforcement Waves:** Elite & Boss encounters on Hard/Hell spawn a 2-enemy reinforcement wave once enemies drop to `<=50%` count or HP.
  - **Phase-2 Boss Enrage:** Triggers at `<=40%` Boss HP on Hard/Hell with instant Legendary Action timer surge.
  - **Arcane Backlash Aura:** Casting L3+ spells within `20 ft` of Shamans or Act 2/3 Bosses on Hard/Hell inflicts `1d6 × slotLevel` Psychic recoil.
  - **Grievous Wounds:** Hard Boss strikes and all Hell crits/boss strikes halve incoming healing for 6s (1 cycle).
  - **Potion Sickness:** Drinking more than 1 healing potion during Hard Bosses or any Hell fight halves subsequent potion healing.

---

## 6. Endless Wave Simulator Mode
- Unlocked upon defeating the Act 3 Boss at Level 12 (continuing with your victorious party) AND directly selectable from the Main Menu with a fresh Level 12 party.
- Escalates infinitely (`+12% HP`, `+8% Dmg` per wave), Elite every 3rd wave, Boss + Arena Hazard every 5th wave, Caravan Pit Stop every 3rd wave (+35% HP heal, Outfitter, Boon draft), and persistent `highestEndlessWave` meta tracking.

