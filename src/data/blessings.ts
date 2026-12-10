import type { DamageType, RngLike } from '../sim/types.ts';

export type PatronId =
  | 'tymora'
  | 'beshaba'
  | 'oghma'
  | 'talona'
  | 'kossuth'
  | 'umberlee'
  | 'myrkul'
  | 'mask'
  | 'helm'
  | 'tempus'
  | 'mystra'
  // 11 New Standard Patrons
  | 'lathander'
  | 'selune'
  | 'tyr'
  | 'sune'
  | 'silvanus'
  | 'gond'
  | 'kelemvor'
  | 'moradin'
  | 'corellon'
  | 'waukeen'
  | 'bahamut'
  // 5 New Unique Standard Patrons (Milestone 8.4)
  | 'deneir'
  | 'eilistraee'
  | 'chauntea'
  | 'amaunator'
  | 'mielikki'
  // 13 Damage-Type Synergy Engine Patrons (1 per 5e Damage Type)
  | 'azuth'
  | 'akadi'
  | 'red_knight'
  | 'shevarash'
  | 'clangeddin'
  | 'imix'
  | 'levistus'
  | 'valkur'
  | 'ghaunadaur'
  | 'moander'
  | 'jergal'
  | 'pelor'
  | 'savras'
  // 6 Original Sacrificial Dark-God Patrons
  | 'bhaal'
  | 'loviatar'
  | 'vecna'
  | 'asmodeus'
  | 'ilmater'
  | 'cyric'
  // 6 New Sacrificial / High-Tradeoff Patrons (including Ao's Mortal Avatar!)
  | 'ao'
  | 'shar'
  | 'bane'
  | 'talos'
  | 'tharizdun'
  | 'tiamat'
  // 3 New Sacrificial Dark-God Patrons (Milestone 8.4)
  | 'lolth'
  | 'gruumsh'
  | 'auril';

export type BlessingId =
  // Standard Rule-Bending Godly Boons (27)
  | 'tymora_wild_reroll'
  | 'beshaba_loaded_dice'
  | 'oghma_forbidden_grimoire'
  | 'talona_virulent_plague'
  | 'kossuth_pyrebrand'
  | 'umberlee_crashing_tide'
  | 'myrkul_death_harvest'
  | 'mask_shadow_twin'
  | 'helm_bastion_tether'
  | 'tempus_bloodrush'
  | 'mystra_spell_echo'
  | 'lathander_dawn_rebirth'
  | 'selune_silver_eclipse'
  | 'tyr_scales_of_justice'
  | 'sune_rapturous_aura'
  | 'silvanus_living_roots'
  | 'gond_clockwork_arsenal'
  | 'kelemvor_fated_verdict'
  | 'moradin_anvil_heart'
  | 'corellon_blade_dance'
  | 'waukeen_gilded_tide'
  | 'bahamut_platinum_breath'
  | 'deneir_living_glyph'
  | 'eilistraee_moonlit_sword'
  | 'chauntea_golden_harvest'
  | 'amaunator_solar_noon'
  | 'mielikki_forest_pack'
  // 13 Damage-Type Synergy Engine Starting Boons (1 per 5e Damage Type)
  | 'azuth_arcane_bounty'
  | 'akadi_first_thunder'
  | 'red_knight_arterial_combo'
  | 'shevarash_pinning_volley'
  | 'clangeddin_concussive_echo'
  | 'imix_pyre_cascade'
  | 'levistus_glacial_echo'
  | 'valkur_arc_conduit'
  | 'ghaunadaur_corrosive_melt'
  | 'moander_venom_catalyst'
  | 'jergal_soul_ledger'
  | 'pelor_solar_prism'
  | 'savras_mind_fracture'
  // Sacrificial Dark-God & High-Tradeoff Pacts (15)
  | 'bhaal_crimson_tithe'
  | 'loviatar_agony_pact'
  | 'vecna_severed_eye'
  | 'asmodeus_infernal_ledger'
  | 'ilmater_martyrdom'
  | 'cyric_fractured_mind'
  | 'ao_mortal_avatar'
  | 'shar_empty_veil'
  | 'bane_iron_tyranny'
  | 'talos_cataclysm_oath'
  | 'tharizdun_entropic_rift'
  | 'tiamat_five_heads'
  | 'lolth_web_of_betrayal'
  | 'gruumsh_one_eyed_fury'
  | 'auril_frostmaiden_rime'
  // Patron Ascension Blessings (Post-Boss Act 1 / Act 2 / Act 3 escalations)
  | 'asc_domain_wrath'
  | 'asc_domain_aegis'
  | 'asc_domain_relic'
  | 'asc_domain_champion'
  | 'asc_pact_overload'
  | 'asc_pact_dominion'
  | 'asc_pact_treasury'
  // Legacy compatibility IDs (kept for older tests/saves)
  | 'blessing_shadow'
  | 'blessing_mercy'
  | 'blessing_war'
  | 'blessing_arcane'
  | 'blessing_bulwark'
  | 'blessing_fortune';

export interface BlessingDef {
  id: BlessingId;
  patronId: PatronId;
  name: string;
  patron: string;
  domain: string;
  sigil: string;
  accent: string;
  sacrificial: boolean;
  isAscension?: boolean;
  /** Optional primary D&D damage type anchored by this synergy-engine starting boon */
  damageType?: DamageType;
  /** True for dedicated damage-type synergy engine / combo starter boons */
  synergyEngine?: boolean;
  boonText: string;
  priceText?: string;
  summary: string;
  lore: string;
}

export interface PatronProfile {
  id: PatronId;
  name: string;
  domain: string;
  sigil: string;
  accent: string;
  sacrificial: boolean;
  startingBoonId: BlessingId;
  ascensionFlavor: {
    wrathName: string;
    aegisName: string;
    relicName: string;
    championName: string;
    lore: string;
  };
}

export const PATRON_PROFILES: Record<PatronId, PatronProfile> = {
  tymora: {
    id: 'tymora',
    name: 'Tymora, Lady Luck',
    domain: 'FORTUNE',
    sigil: '❂',
    accent: '#fbbf24',
    sacrificial: false,
    startingBoonId: 'tymora_wild_reroll',
    ascensionFlavor: {
      wrathName: "Tymora's Golden Cascade",
      aegisName: "Tymora's Charmed Ward",
      relicName: "Tymora's Jackpot Vault",
      championName: "Tymora's Fated Champion",
      lore: 'Luck favors the bold who keep rolling after the boss falls.',
    },
  },
  beshaba: {
    id: 'beshaba',
    name: 'Beshaba, Maid of Misfortune',
    domain: 'MISFORTUNE',
    sigil: '⚅',
    accent: '#c084fc',
    sacrificial: false,
    startingBoonId: 'beshaba_loaded_dice',
    ascensionFlavor: {
      wrathName: "Beshaba's Jinxed Ruin",
      aegisName: "Beshaba's Hex Barrier",
      relicName: "Beshaba's Stolen Reliquary",
      championName: "Beshaba's Cursed Outcast",
      lore: 'Every shattered boss crown invites deeper misfortune upon your next foes.',
    },
  },
  oghma: {
    id: 'oghma',
    name: 'Oghma, Lord of Knowledge',
    domain: 'KNOWLEDGE',
    sigil: '✦',
    accent: '#38bdf8',
    sacrificial: false,
    startingBoonId: 'oghma_forbidden_grimoire',
    ascensionFlavor: {
      wrathName: "Oghma's Runic Mastery",
      aegisName: "Oghma's Foresight Bulwark",
      relicName: "Oghma's Vaulted Codex",
      championName: "Oghma's Lorekeeper Champion",
      lore: 'With each conquered Act, another sealed folio opens in starlight.',
    },
  },
  talona: {
    id: 'talona',
    name: 'Talona, Lady of Poison',
    domain: 'PLAGUE',
    sigil: '☣',
    accent: '#4ade80',
    sacrificial: false,
    startingBoonId: 'talona_virulent_plague',
    ascensionFlavor: {
      wrathName: "Talona's Pandemic Surge",
      aegisName: "Talona's Venom-Hardened Carapace",
      relicName: "Talona's Blighted Reliquary",
      championName: "Talona's Plague-Bearer",
      lore: 'The contagion mutates and sharpens as the march deepens.',
    },
  },
  kossuth: {
    id: 'kossuth',
    name: 'Kossuth, Lord of Flames',
    domain: 'PYRE',
    sigil: '🔥',
    accent: '#f97316',
    sacrificial: false,
    startingBoonId: 'kossuth_pyrebrand',
    ascensionFlavor: {
      wrathName: "Kossuth's Conflagration",
      aegisName: "Kossuth's Cinder Aegis",
      relicName: "Kossuth's Crucible Spoils",
      championName: "Kossuth's Ashborn Champion",
      lore: 'Purified in bossfire, your flames burn hotter than obsidian.',
    },
  },
  umberlee: {
    id: 'umberlee',
    name: 'Umberlee, Bitch Queen',
    domain: 'TEMPEST',
    sigil: '〰',
    accent: '#22d3ee',
    sacrificial: false,
    startingBoonId: 'umberlee_crashing_tide',
    ascensionFlavor: {
      wrathName: "Umberlee's Maelstrom",
      aegisName: "Umberlee's Abyssal Undertow",
      relicName: "Umberlee's Sunken Hoard",
      championName: "Umberlee's Storm-Crowned Herald",
      lore: 'The storm swells into a hurricane as you breach the next Act.',
    },
  },
  myrkul: {
    id: 'myrkul',
    name: 'Myrkul, Lord of Bones',
    domain: 'HARVEST',
    sigil: '☠',
    accent: '#a78bfa',
    sacrificial: false,
    startingBoonId: 'myrkul_death_harvest',
    ascensionFlavor: {
      wrathName: "Myrkul's Scythe Ascension",
      aegisName: "Myrkul's Ossuary Shell",
      relicName: "Myrkul's Tomb Reliquary",
      championName: "Myrkul's Pale Revenant",
      lore: 'Every fallen warlord feeds the ledger of the pale crown.',
    },
  },
  mask: {
    id: 'mask',
    name: 'Mask, Lord of Shadows',
    domain: 'SHADOW',
    sigil: '◈',
    accent: '#818cf8',
    sacrificial: false,
    startingBoonId: 'mask_shadow_twin',
    ascensionFlavor: {
      wrathName: "Mask's Nightblade Ascension",
      aegisName: "Mask's Umbral Shroud",
      relicName: "Mask's Vault Heist",
      championName: "Mask's Phantom Operative",
      lore: 'Step through the boss’s falling shadow into the next Act unseen.',
    },
  },
  helm: {
    id: 'helm',
    name: 'Helm, The Vigilant One',
    domain: 'BASTION',
    sigil: '⛨',
    accent: '#facc15',
    sacrificial: false,
    startingBoonId: 'helm_bastion_tether',
    ascensionFlavor: {
      wrathName: "Helm's Righteous Smite",
      aegisName: "Helm's Unyielding Citadel",
      relicName: "Helm's Armory Decree",
      championName: "Helm's Sworn Sentinel",
      lore: 'The Watchful Eye elevates those who never yielded the line.',
    },
  },
  tempus: {
    id: 'tempus',
    name: 'Tempus, Lord of Battles',
    domain: 'WAR',
    sigil: '⚔',
    accent: '#ef4444',
    sacrificial: false,
    startingBoonId: 'tempus_bloodrush',
    ascensionFlavor: {
      wrathName: "Tempus's Warlord Ascendancy",
      aegisName: "Tempus's Iron Vanguard",
      relicName: "Tempus's Spoils of Victory",
      championName: "Tempus's Battle-Born Legend",
      lore: 'Honorable blood spilled in conquest demands sharper steel ahead.',
    },
  },
  mystra: {
    id: 'mystra',
    name: 'Mystra, Mother of All Magic',
    domain: 'WEAVE',
    sigil: '✧',
    accent: '#60a5fa',
    sacrificial: false,
    startingBoonId: 'mystra_spell_echo',
    ascensionFlavor: {
      wrathName: "Mystra's Grand Resonance",
      aegisName: "Mystra's Silver Mantle",
      relicName: "Mystra's Mythallar Relic",
      championName: "Mystra's Chosen Arcanist",
      lore: 'The Weave sings in higher octaves for those who shatter Act Wardens.',
    },
  },
  bhaal: {
    id: 'bhaal',
    name: 'Bhaal, Lord of Murder',
    domain: 'MURDER PACT',
    sigil: '🩸',
    accent: '#dc2626',
    sacrificial: true,
    startingBoonId: 'bhaal_crimson_tithe',
    ascensionFlavor: {
      wrathName: "Bhaal's Slaughter Ascension",
      aegisName: "Bhaal's Blood-Drink Dominion",
      relicName: "Bhaal's Red Offering",
      championName: "Bhaal's Murder-Born Legend",
      lore: 'The Lord of Murder rewards a boss’s skull with hungrier blades.',
    },
  },
  loviatar: {
    id: 'loviatar',
    name: 'Loviatar, Maiden of Pain',
    domain: 'AGONY PACT',
    sigil: '⛓',
    accent: '#be123c',
    sacrificial: true,
    startingBoonId: 'loviatar_agony_pact',
    ascensionFlavor: {
      wrathName: "Loviatar's Ecstasy of Ruin",
      aegisName: "Loviatar's Scourge Ward",
      relicName: "Loviatar's Iron Reliquary",
      championName: "Loviatar's Flagellant Legend",
      lore: 'Endure the lash of one Act to wield sharper agony in the next.',
    },
  },
  vecna: {
    id: 'vecna',
    name: 'Vecna, The Whispered One',
    domain: 'LICH PACT',
    sigil: '◉',
    accent: '#9333ea',
    sacrificial: true,
    startingBoonId: 'vecna_severed_eye',
    ascensionFlavor: {
      wrathName: "Vecna's Whispered Dominion",
      aegisName: "Vecna's Phylactery Veil",
      relicName: "Vecna's Forbidden Artifact",
      championName: "Vecna's Undying Scholar",
      lore: 'Secrets torn from fallen Act Lords empower the Whispered One’s chosen.',
    },
  },
  asmodeus: {
    id: 'asmodeus',
    name: 'Asmodeus, Archduke of Nessus',
    domain: 'INFERNAL PACT',
    sigil: '⚖',
    accent: '#b91c1c',
    sacrificial: true,
    startingBoonId: 'asmodeus_infernal_ledger',
    ascensionFlavor: {
      wrathName: "Asmodeus's Hellfire Clause",
      aegisName: "Asmodeus's Iron Contract",
      relicName: "Asmodeus's Sovereign Vault",
      championName: "Asmodeus's Infernal Contractor",
      lore: 'Every conquered Act compounds your infernal dividend.',
    },
  },
  ilmater: {
    id: 'ilmater',
    name: 'Ilmater, The Crying God',
    domain: 'MARTYR PACT',
    sigil: '✚',
    accent: '#e11d48',
    sacrificial: true,
    startingBoonId: 'ilmater_martyrdom',
    ascensionFlavor: {
      wrathName: "Ilmater's Burden of Grace",
      aegisName: "Ilmater's Unbreakable Vow",
      relicName: "Ilmater's Sacred Reliquary",
      championName: "Ilmater's Sworn Martyr",
      lore: 'Those who bear the wounds of an Act receive deeper grace.',
    },
  },
  cyric: {
    id: 'cyric',
    name: 'Cyric, Prince of Lies',
    domain: 'MADNESS PACT',
    sigil: '✺',
    accent: '#991b1b',
    sacrificial: true,
    startingBoonId: 'cyric_fractured_mind',
    ascensionFlavor: {
      wrathName: "Cyric's Delirium Spike",
      aegisName: "Cyric's Mirror Illusion",
      relicName: "Cyric's Stolen Crown-Spoil",
      championName: "Cyric's Unhinged Prodigy",
      lore: 'Sanity fractures further—and strikes twice as fast.',
    },
  },
  // === 11 NEW STANDARD PATRONS ===
  lathander: {
    id: 'lathander',
    name: 'Lathander, The Morninglord',
    domain: 'DAWN',
    sigil: '☀',
    accent: '#f59e0b',
    sacrificial: false,
    startingBoonId: 'lathander_dawn_rebirth',
    ascensionFlavor: {
      wrathName: "Lathander's Solar Flare",
      aegisName: "Lathander's Dawnbreak Ward",
      relicName: "Lathander's Sun-Forged Reliquary",
      championName: "Lathander's Dawnbringer",
      lore: 'Every shattered tyrant ushers in a brighter sunrise.',
    },
  },
  selune: {
    id: 'selune',
    name: 'Selûne, Our Lady of Silver',
    domain: 'MOONLIGHT',
    sigil: '☽',
    accent: '#93c5fd',
    sacrificial: false,
    startingBoonId: 'selune_silver_eclipse',
    ascensionFlavor: {
      wrathName: "Selûne's Moonfire Torrent",
      aegisName: "Selûne's Silver Crescent",
      relicName: "Selûne's Starlight Trove",
      championName: "Selûne's Moonblade Herald",
      lore: 'Wax and wane—yet the silver light endures every eclipse.',
    },
  },
  tyr: {
    id: 'tyr',
    name: 'Tyr, The Even-Handed',
    domain: 'JUSTICE',
    sigil: '⚖',
    accent: '#eab308',
    sacrificial: false,
    startingBoonId: 'tyr_scales_of_justice',
    ascensionFlavor: {
      wrathName: "Tyr's Hammer of Verdict",
      aegisName: "Tyr's Scales of Retribution",
      relicName: "Tyr's Vault of Law",
      championName: "Tyr's Sworn Justicar",
      lore: 'No blow against the innocent goes unweighed.',
    },
  },
  sune: {
    id: 'sune',
    name: 'Sune, Lady Firehair',
    domain: 'DEVOTION',
    sigil: '❤',
    accent: '#ec4899',
    sacrificial: false,
    startingBoonId: 'sune_rapturous_aura',
    ascensionFlavor: {
      wrathName: "Sune's Passionate Crescendo",
      aegisName: "Sune's Radiant Embrace",
      relicName: "Sune's Jeweled Reliquary",
      championName: "Sune's Heartwarder",
      lore: 'Stand shoulder to shoulder, and beauty itself becomes armor.',
    },
  },
  silvanus: {
    id: 'silvanus',
    name: 'Silvanus, The Oak Father',
    domain: 'WILDS',
    sigil: '🌿',
    accent: '#22c55e',
    sacrificial: false,
    startingBoonId: 'silvanus_living_roots',
    ascensionFlavor: {
      wrathName: "Silvanus's Briar Maelstrom",
      aegisName: "Silvanus's Ironwood Bark",
      relicName: "Silvanus's Ancient Heartwood",
      championName: "Silvanus's Wild Warden",
      lore: 'Even beneath stone citadels, the ancient roots remember.',
    },
  },
  gond: {
    id: 'gond',
    name: 'Gond, The Wonderbringer',
    domain: 'ARTIFICE',
    sigil: '⚙',
    accent: '#d97706',
    sacrificial: false,
    startingBoonId: 'gond_clockwork_arsenal',
    ascensionFlavor: {
      wrathName: "Gond's Overclocked Masterwork",
      aegisName: "Gond's Automaton Plate",
      relicName: "Gond's Grand Invention",
      championName: "Gond's Master Artificer",
      lore: 'Every gear refined in battle turns twice as sharp.',
    },
  },
  kelemvor: {
    id: 'kelemvor',
    name: 'Kelemvor, Lord of the Dead',
    domain: 'JUDGMENT',
    sigil: '⚰',
    accent: '#64748b',
    sacrificial: false,
    startingBoonId: 'kelemvor_fated_verdict',
    ascensionFlavor: {
      wrathName: "Kelemvor's Final Sentence",
      aegisName: "Kelemvor's Shroud of Balance",
      relicName: "Kelemvor's Spire Artifact",
      championName: "Kelemvor's Doomguide",
      lore: 'Death is neither curse nor gift—it is simply due.',
    },
  },
  moradin: {
    id: 'moradin',
    name: 'Moradin, The Soulforger',
    domain: 'FORGE',
    sigil: '⚒',
    accent: '#b45309',
    sacrificial: false,
    startingBoonId: 'moradin_anvil_heart',
    ascensionFlavor: {
      wrathName: "Moradin's Runehammer Strike",
      aegisName: "Moradin's Mithral Bastion",
      relicName: "Moradin's Forge-Heirloom",
      championName: "Moradin's Runesmith Champion",
      lore: 'Tempered in iron and oath, the mountain never kneels.',
    },
  },
  corellon: {
    id: 'corellon',
    name: 'Corellon Larethian',
    domain: 'GRACE',
    sigil: '✶',
    accent: '#38bdf8',
    sacrificial: false,
    startingBoonId: 'corellon_blade_dance',
    ascensionFlavor: {
      wrathName: "Corellon's Starblade Dance",
      aegisName: "Corellon's Feystep Veil",
      relicName: "Corellon's Astral Armament",
      championName: "Corellon's Bladesinger",
      lore: 'Steel and song move faster than mortal sight.',
    },
  },
  waukeen: {
    id: 'waukeen',
    name: "Waukeen, Merchant's Friend",
    domain: 'COMMERCE',
    sigil: '◈',
    accent: '#eab308',
    sacrificial: false,
    startingBoonId: 'waukeen_gilded_tide',
    ascensionFlavor: {
      wrathName: "Waukeen's Gilded Dividend",
      aegisName: "Waukeen's Vaulted Charter",
      relicName: "Waukeen's Golden Monopoly",
      championName: "Waukeen's Guild Sovereign",
      lore: 'Every coin invested in victory pays compound interest.',
    },
  },
  bahamut: {
    id: 'bahamut',
    name: 'Bahamut, Platinum Dragon',
    domain: 'PLATINUM',
    sigil: '🐉',
    accent: '#60a5fa',
    sacrificial: false,
    startingBoonId: 'bahamut_platinum_breath',
    ascensionFlavor: {
      wrathName: "Bahamut's Radiant Breath",
      aegisName: "Bahamut's Platinum Scales",
      relicName: "Bahamut's Hoard of Honor",
      championName: "Bahamut's Platinum Knight",
      lore: 'Seven golden canaries sing where tyranny falls.',
    },
  },
  // === 6 NEW SACRIFICIAL / HIGH-TRADEOFF PATRONS ===
  ao: {
    id: 'ao',
    name: 'Ao, The Incarnate Overgod',
    domain: 'AVATAR PACT',
    sigil: '☉',
    accent: '#d97706',
    sacrificial: true,
    startingBoonId: 'ao_mortal_avatar',
    ascensionFlavor: {
      wrathName: "Ao's Manifest Omnipotence",
      aegisName: "Ao's Tablet of Fate",
      relicName: "Ao's Primordial Relic",
      championName: "Ao's Second Aspect",
      lore: 'When the Overgod walks in mortal clay, no crown stands unchallenged.',
    },
  },
  shar: {
    id: 'shar',
    name: 'Shar, Mistress of the Night',
    domain: 'LOSS PACT',
    sigil: '●',
    accent: '#581c87',
    sacrificial: true,
    startingBoonId: 'shar_empty_veil',
    ascensionFlavor: {
      wrathName: "Shar's Eclipse Rend",
      aegisName: "Shar's Shadow Weave",
      relicName: "Shar's Forgotten Reliquary",
      championName: "Shar's Dark Justiciar",
      lore: 'Embrace the void of what you surrendered, and strike unseen.',
    },
  },
  bane: {
    id: 'bane',
    name: 'Bane, The Black Lord',
    domain: 'TYRANNY PACT',
    sigil: '✊',
    accent: '#7f1d1d',
    sacrificial: true,
    startingBoonId: 'bane_iron_tyranny',
    ascensionFlavor: {
      wrathName: "Bane's Gauntlet of Conquest",
      aegisName: "Bane's Dread Dominion",
      relicName: "Bane's Warlord Spoils",
      championName: "Bane's Black-Hand Champion",
      lore: 'Fear breaks ranks faster than any siege engine.',
    },
  },
  talos: {
    id: 'talos',
    name: 'Talos, The Stormlord',
    domain: 'STORM PACT',
    sigil: '⚡',
    accent: '#2563eb',
    sacrificial: true,
    startingBoonId: 'talos_cataclysm_oath',
    ascensionFlavor: {
      wrathName: "Talos's Chain Cataclysm",
      aegisName: "Talos's Eye of the Gale",
      relicName: "Talos's Shattered Fulcrum",
      championName: "Talos's Tempest Herald",
      lore: 'Call down the bolt—and pray it prefers your foes.',
    },
  },
  tharizdun: {
    id: 'tharizdun',
    name: 'Tharizdun, Chained Oblivion',
    domain: 'ENTROPY PACT',
    sigil: '❖',
    accent: '#4c1d95',
    sacrificial: true,
    startingBoonId: 'tharizdun_entropic_rift',
    ascensionFlavor: {
      wrathName: "Tharizdun's Unmaking",
      aegisName: "Tharizdun's Shattered Chain",
      relicName: "Tharizdun's Void Shard",
      championName: "Tharizdun's Doom Herald",
      lore: 'Unbind the edges of reality—both blade and wound grow absolute.',
    },
  },
  tiamat: {
    id: 'tiamat',
    name: 'Tiamat, Queen of Chaos',
    domain: 'DRAGON PACT',
    sigil: '❖',
    accent: '#b91c1c',
    sacrificial: true,
    startingBoonId: 'tiamat_five_heads',
    ascensionFlavor: {
      wrathName: "Tiamat's Chromatic Cataclysm",
      aegisName: "Tiamat's Fivefold Scales",
      relicName: "Tiamat's Wyrm Hoard",
      championName: "Tiamat's Dragonborn Aspect",
      lore: 'Five heads demand tribute in gold—and answer in elemental ruin.',
    },
  },
  deneir: {
    id: 'deneir',
    name: 'Deneir, Lord of Glyphs',
    domain: 'GLYPH DOMAIN',
    sigil: '◈',
    accent: '#2563eb',
    sacrificial: false,
    startingBoonId: 'deneir_living_glyph',
    ascensionFlavor: {
      wrathName: "Deneir's Runic Detonation",
      aegisName: "Deneir's Warding Sigil",
      relicName: "Deneir's Illuminated Codex",
      championName: "Deneir's Glyph-Scribe",
      lore: 'Every battlefield is a page waiting for a single blazing rune.',
    },
  },
  eilistraee: {
    id: 'eilistraee',
    name: 'Eilistraee, Dark Maiden',
    domain: 'MOONBLADE DOMAIN',
    sigil: '☾',
    accent: '#7c3aed',
    sacrificial: false,
    startingBoonId: 'eilistraee_moonlit_sword',
    ascensionFlavor: {
      wrathName: "Eilistraee's Silver Pirouette",
      aegisName: "Eilistraee's Starlight Grace",
      relicName: "Eilistraee's Moonsilver Blade",
      championName: "Eilistraee's Sword Dancer",
      lore: 'Dance between fallen foes in silver moonlight and never break stride.',
    },
  },
  chauntea: {
    id: 'chauntea',
    name: 'Chauntea, The Earthmother',
    domain: 'HARVEST DOMAIN',
    sigil: '❀',
    accent: '#65a30d',
    sacrificial: false,
    startingBoonId: 'chauntea_golden_harvest',
    ascensionFlavor: {
      wrathName: "Chauntea's Reaping Scythe",
      aegisName: "Chauntea's Hearth-Bounty",
      relicName: "Chauntea's Cornucopia",
      championName: "Chauntea's Harvest Warden",
      lore: 'Every campfire yields double plenty, and every victory mends the body.',
    },
  },
  amaunator: {
    id: 'amaunator',
    name: 'Amaunator, Eternal Sun',
    domain: 'SOLAR LAW DOMAIN',
    sigil: '☀',
    accent: '#d97706',
    sacrificial: false,
    startingBoonId: 'amaunator_solar_noon',
    ascensionFlavor: {
      wrathName: "Amaunator's Zenith Ray",
      aegisName: "Amaunator's Sundial Ward",
      relicName: "Amaunator's Solar Seal",
      championName: "Amaunator's Sun-Justicar",
      lore: 'When the sundial strikes High Noon, shadow and affliction burn away.',
    },
  },
  mielikki: {
    id: 'mielikki',
    name: 'Mielikki, Lady of the Forest',
    domain: 'WILDERNESS DOMAIN',
    sigil: '✦',
    accent: '#15803d',
    sacrificial: false,
    startingBoonId: 'mielikki_forest_pack',
    ascensionFlavor: {
      wrathName: "Mielikki's Pack Hunt",
      aegisName: "Mielikki's Canopy Shelter",
      relicName: "Mielikki's Unicorn Horn",
      championName: "Mielikki's Alpha Ranger",
      lore: 'No ranger walks alone when the forest itself answers the horn.',
    },
  },
  lolth: {
    id: 'lolth',
    name: 'Lolth, Spider Queen',
    domain: 'DEMONWEB PACT',
    sigil: '❖',
    accent: '#6b21a8',
    sacrificial: true,
    startingBoonId: 'lolth_web_of_betrayal',
    ascensionFlavor: {
      wrathName: "Lolth's Venomous Fang",
      aegisName: "Lolth's Silk Shroud",
      relicName: "Lolth's Obsidian Weaver",
      championName: "Lolth's Drider Matron",
      lore: 'Snare the prey in Demonweb silk—but expect no mercy for your own wounds.',
    },
  },
  gruumsh: {
    id: 'gruumsh',
    name: 'Gruumsh, One-Eyed Fury',
    domain: 'CONQUEST PACT',
    sigil: '❖',
    accent: '#991b1b',
    sacrificial: true,
    startingBoonId: 'gruumsh_one_eyed_fury',
    ascensionFlavor: {
      wrathName: "Gruumsh's Bloodied Spear",
      aegisName: "Gruumsh's Unbroken Rage",
      relicName: "Gruumsh's Iron Eye",
      championName: "Gruumsh's War-Chief",
      lore: 'Bleed first, charge heedless, and shatter every skull in your path.',
    },
  },
  auril: {
    id: 'auril',
    name: 'Auril, The Frostmaiden',
    domain: 'WINTER PACT',
    sigil: '❖',
    accent: '#0284c7',
    sacrificial: true,
    startingBoonId: 'auril_frostmaiden_rime',
    ascensionFlavor: {
      wrathName: "Auril's Glacial Shatter",
      aegisName: "Auril's Rime Carapace",
      relicName: "Auril's Everfrost Shard",
      championName: "Auril's Coldlight Walker",
      lore: 'Freeze the world brittle until every dying foe shatters into lethal ice.',
    },
  },
  // === 13 DAMAGE-TYPE SYNERGY ENGINE PATRONS ===
  azuth: {
    id: 'azuth',
    name: 'Azuth, Lord of Spells',
    domain: 'FORCE · SYNERGY ENGINE',
    sigil: '✧',
    accent: '#8b5cf6',
    sacrificial: false,
    startingBoonId: 'azuth_arcane_bounty',
    ascensionFlavor: {
      wrathName: "Azuth's Sovereign Force",
      aegisName: "Azuth's Forcefield Mantle",
      relicName: "Azuth's Gilded Grimoire",
      championName: "Azuth's High Magister",
      lore: 'Pure arcane Force mints both coin and supremacy.',
    },
  },
  akadi: {
    id: 'akadi',
    name: 'Akadi, Queen of Air',
    domain: 'THUNDER · SYNERGY ENGINE',
    sigil: '⚡',
    accent: '#6366f1',
    sacrificial: false,
    startingBoonId: 'akadi_first_thunder',
    ascensionFlavor: {
      wrathName: "Akadi's Sonic Cataclysm",
      aegisName: "Akadi's Cyclone Wall",
      relicName: "Akadi's Thunderhead Relic",
      championName: "Akadi's Storm Herald",
      lore: 'Strike with the first clap of thunder and let every echo grow louder.',
    },
  },
  red_knight: {
    id: 'red_knight',
    name: 'Red Knight, Lady of Strategy',
    domain: 'SLASHING · SYNERGY ENGINE',
    sigil: '⚔',
    accent: '#dc2626',
    sacrificial: false,
    startingBoonId: 'red_knight_arterial_combo',
    ascensionFlavor: {
      wrathName: "Red Knight's Checkmating Edge",
      aegisName: "Red Knight's Tactical Guard",
      relicName: "Red Knight's Crimson Gambit",
      championName: "Red Knight's Grandmaster",
      lore: 'Every cut prepares the killing stroke three moves ahead.',
    },
  },
  shevarash: {
    id: 'shevarash',
    name: 'Shevarash, The Black Archer',
    domain: 'PIERCING · SYNERGY ENGINE',
    sigil: '➶',
    accent: '#0f766e',
    sacrificial: false,
    startingBoonId: 'shevarash_pinning_volley',
    ascensionFlavor: {
      wrathName: "Shevarash's Heartseeker Volley",
      aegisName: "Shevarash's Black Quiver",
      relicName: "Shevarash's Oathbow Vault",
      championName: "Shevarash's Night-Arrow",
      lore: 'Find one chink in their mail, and every arrow after finds the heart.',
    },
  },
  clangeddin: {
    id: 'clangeddin',
    name: 'Clangeddin, Father of Battle',
    domain: 'BLUDGEONING · SYNERGY ENGINE',
    sigil: '⚒',
    accent: '#b45309',
    sacrificial: false,
    startingBoonId: 'clangeddin_concussive_echo',
    ascensionFlavor: {
      wrathName: "Clangeddin's Earthshaker Blow",
      aegisName: "Clangeddin's Iron Anvil",
      relicName: "Clangeddin's Twin Warhammers",
      championName: "Clangeddin's Stonebreaker",
      lore: 'Crack the helm, rattle the bones, drop the giant to its knees.',
    },
  },
  imix: {
    id: 'imix',
    name: 'Imix, Prince of Elemental Fire',
    domain: 'FIRE · SYNERGY ENGINE',
    sigil: '🔥',
    accent: '#ea580c',
    sacrificial: false,
    startingBoonId: 'imix_pyre_cascade',
    ascensionFlavor: {
      wrathName: "Imix's Wildfire Chain",
      aegisName: "Imix's Magma Mantle",
      relicName: "Imix's Furnace Heart",
      championName: "Imix's Pyre Sovereign",
      lore: 'When one ember lights the dry brush, the whole field burns together.',
    },
  },
  levistus: {
    id: 'levistus',
    name: 'Levistus, Prince of Stygia',
    domain: 'COLD · SYNERGY ENGINE',
    sigil: '❄',
    accent: '#0284c7',
    sacrificial: false,
    startingBoonId: 'levistus_glacial_echo',
    ascensionFlavor: {
      wrathName: "Levistus's Permafrost Surge",
      aegisName: "Levistus's Glacier Tomb",
      relicName: "Levistus's Stygian Prism",
      championName: "Levistus's Frostbound Champion",
      lore: 'Lock them in Stygian ice and strike twice before they thaw.',
    },
  },
  valkur: {
    id: 'valkur',
    name: 'Valkur, Captain of the Waves',
    domain: 'LIGHTNING · SYNERGY ENGINE',
    sigil: '⚡',
    accent: '#2563eb',
    sacrificial: false,
    startingBoonId: 'valkur_arc_conduit',
    ascensionFlavor: {
      wrathName: "Valkur's Fulminating Chain",
      aegisName: "Valkur's Storm-Rigging",
      relicName: "Valkur's Compass of Sparks",
      championName: "Valkur's Arc-Navigator",
      lore: 'One spark across wet iron leaps through the entire boarding crew.',
    },
  },
  ghaunadaur: {
    id: 'ghaunadaur',
    name: 'Ghaunadaur, That Which Lurks',
    domain: 'ACID · SYNERGY ENGINE',
    sigil: '☣',
    accent: '#65a30d',
    sacrificial: false,
    startingBoonId: 'ghaunadaur_corrosive_melt',
    ascensionFlavor: {
      wrathName: "Ghaunadaur's Dissolving Tide",
      aegisName: "Ghaunadaur's Caustic Film",
      relicName: "Ghaunadaur's Vitriol Vat",
      championName: "Ghaunadaur's Ooze-Touched",
      lore: 'Melt plate to slag until every blow strikes raw flesh.',
    },
  },
  moander: {
    id: 'moander',
    name: 'Moander, The Jawed God',
    domain: 'POISON · SYNERGY ENGINE',
    sigil: '☠',
    accent: '#16a34a',
    sacrificial: false,
    startingBoonId: 'moander_venom_catalyst',
    ascensionFlavor: {
      wrathName: "Moander's Spore Cataclysm",
      aegisName: "Moander's Blight Shell",
      relicName: "Moander's Rotten Seed",
      championName: "Moander's Venom-Harvester",
      lore: 'One toxin in the bloodstream makes every drop of venom burst in unison.',
    },
  },
  jergal: {
    id: 'jergal',
    name: 'Jergal, Scribe of the Doomed',
    domain: 'NECROTIC · SYNERGY ENGINE',
    sigil: '☠',
    accent: '#7c3aed',
    sacrificial: false,
    startingBoonId: 'jergal_soul_ledger',
    ascensionFlavor: {
      wrathName: "Jergal's Final Tally",
      aegisName: "Jergal's Ossuary Ledger",
      relicName: "Jergal's Bone Quill",
      championName: "Jergal's Grim Seneschal",
      lore: 'Count three marks of decay, then collect the soul in full.',
    },
  },
  pelor: {
    id: 'pelor',
    name: 'Pelor, The Dawnfather',
    domain: 'RADIANT · SYNERGY ENGINE',
    sigil: '☀',
    accent: '#f59e0b',
    sacrificial: false,
    startingBoonId: 'pelor_solar_prism',
    ascensionFlavor: {
      wrathName: "Pelor's Zenith Corona",
      aegisName: "Pelor's Sunlit Aegis",
      relicName: "Pelor's Golden Prism",
      championName: "Pelor's Sun-Bearer",
      lore: 'Every ray of dawn mends the faithful and builds toward blinding noon.',
    },
  },
  savras: {
    id: 'savras',
    name: 'Savras, The All-Seeing',
    domain: 'PSYCHIC · SYNERGY ENGINE',
    sigil: '◉',
    accent: '#db2777',
    sacrificial: false,
    startingBoonId: 'savras_mind_fracture',
    ascensionFlavor: {
      wrathName: "Savras's Shattered Oracle",
      aegisName: "Savras's Crystal Third-Eye",
      relicName: "Savras's Scepter of Sight",
      championName: "Savras's Mind-Seer",
      lore: 'Break their concentration, steal their tempo, foresee their ruin.',
    },
  },
};

export const BLESSINGS: Record<BlessingId, BlessingDef> = {
  // === 11 STANDARD RULE-BENDING GODLY BOONS ===
  tymora_wild_reroll: {
    id: 'tymora_wild_reroll',
    patronId: 'tymora',
    name: "Tymora's Wild Re-Roll",
    patron: 'Tymora, Lady Luck',
    domain: 'FORTUNE',
    sigil: '❂',
    accent: '#fbbf24',
    sacrificial: false,
    boonText:
      'Immediately rerolls party spells, fighting styles, and traits within each hero’s class, grants +1 Max DM Inspiration, AND unlocks 1 free Pre-Fight-1 Class & Subclass Swap on your Character Sheet [I].',
    summary:
      'Rerolls party spells/styles/traits, +1 Max DM Inspiration, & unlocks 1 free Pre-Fight-1 Class/Subclass Swap [I].',
    lore: 'Toss the silver coin high enough and even destiny forgets its script.',
  },
  beshaba_loaded_dice: {
    id: 'beshaba_loaded_dice',
    patronId: 'beshaba',
    name: "Beshaba's Loaded Dice",
    patron: 'Beshaba, Maid of Misfortune',
    domain: 'MISFORTUNE',
    sigil: '⚅',
    accent: '#c084fc',
    sacrificial: false,
    boonText:
      'Rolling a Nat 1 triggers an immediate free counter-attack or cantrip; every enemy Nat 20 backfires for 2d6 Psychic backlash.',
    summary:
      'Hero Nat 1 triggers free counter-attack/cantrip; enemy Nat 20 deals 2d6 Psychic backlash.',
    lore: 'When the die betrays you, let the antlered shadow bite back.',
  },
  oghma_forbidden_grimoire: {
    id: 'oghma_forbidden_grimoire',
    patronId: 'oghma',
    name: "Oghma's Forbidden Grimoire",
    patron: 'Oghma, Lord of Knowledge',
    domain: 'KNOWLEDGE',
    sigil: '✦',
    accent: '#38bdf8',
    sacrificial: false,
    boonText:
      '+2 prepared spell slots and 2 bonus cross-class spells per caster; non-cantrip casts have a 20% chance to trigger a Wild Magic Surge.',
    summary:
      '+2 prepared slots & 2 bonus spells; 20% Wild Magic Surge on non-cantrip casts.',
    lore: 'Pages inked in starlight rarely stay neatly inside their margins.',
  },
  talona_virulent_plague: {
    id: 'talona_virulent_plague',
    patronId: 'talona',
    name: "Talona's Virulent Plague",
    patron: 'Talona, Lady of Poison',
    domain: 'PLAGUE',
    sigil: '☣',
    accent: '#4ade80',
    sacrificial: false,
    boonText:
      'Poison/Acid damage or Poisoned spreads to the nearest foe within 15 ft; Poisoned enemies suffer 1d6 Necrotic rot whenever they act.',
    summary:
      'Poison/Acid & Poisoned spread within 15 ft; Poisoned foes take 1d6 Necrotic rot when acting.',
    lore: 'A single drop on the blade turns a shield wall into a fever ward.',
  },
  kossuth_pyrebrand: {
    id: 'kossuth_pyrebrand',
    patronId: 'kossuth',
    name: "Kossuth's Pyrebrand",
    patron: 'Kossuth, Lord of Flames',
    domain: 'PYRE',
    sigil: '🔥',
    accent: '#f97316',
    sacrificial: false,
    boonText:
      'Fire damage ignites targets with Burning; melee hits against Burning foes detonate a 10 ft 1d8 Fire Cinder Blast.',
    summary:
      'Fire damage applies Burning; melee hits vs Burning targets detonate a 10 ft 1d8 Fire Cinder Blast.',
    lore: 'Strike the ember hard enough and the whole line catches.',
  },
  umberlee_crashing_tide: {
    id: 'umberlee_crashing_tide',
    patronId: 'umberlee',
    name: "Umberlee's Crashing Tide",
    patron: 'Umberlee, Bitch Queen',
    domain: 'TEMPEST',
    sigil: '〰',
    accent: '#22d3ee',
    sacrificial: false,
    boonText:
      'Cold and Lightning hits hurl foes back 10 ft; slamming into arena borders or another unit deals 2d6 Bludgeoning damage and knocks them Prone.',
    summary:
      'Cold/Lightning hits knock back 10 ft; slamming into walls/units deals 2d6 Bludgeoning + Prone.',
    lore: 'The breaker drags iron and bone alike across the reef.',
  },
  myrkul_death_harvest: {
    id: 'myrkul_death_harvest',
    patronId: 'myrkul',
    name: "Myrkul's Death Harvest",
    patron: 'Myrkul, Lord of Bones',
    domain: 'HARVEST',
    sigil: '☠',
    accent: '#a78bfa',
    sacrificial: false,
    boonText:
      'Whenever any unit dies, the lowest-HP hero gains 1d8+3 Temp HP and the next party hit deals +1d6 Necrotic damage (stacks up to 3x).',
    summary:
      'Any death grants lowest-HP hero 1d8+3 Temp HP and +1d6 Necrotic on next party hit (up to 3x).',
    lore: 'Nothing falls in vain while the pale scythe keeps tally.',
  },
  mask_shadow_twin: {
    id: 'mask_shadow_twin',
    patronId: 'mask',
    name: "Mask's Shadow Twin",
    patron: 'Mask, Lord of Shadows',
    domain: 'SHADOW',
    sigil: '◈',
    accent: '#818cf8',
    sacrificial: false,
    boonText:
      'Spawns a front-line Shadow Decoy at battle start that bursts into blinding smoke on death; Sneak Attack works without an adjacent ally.',
    summary:
      'Spawns front-line Shadow Decoy that bursts into smoke on death; Sneak Attack works solo.',
    lore: 'Why trade blows in the light when your shadow can take the first blade?',
  },
  helm_bastion_tether: {
    id: 'helm_bastion_tether',
    patronId: 'helm',
    name: "Helm's Bastion Tether",
    patron: 'Helm, The Vigilant One',
    domain: 'BASTION',
    sigil: '⛨',
    accent: '#facc15',
    sacrificial: false,
    boonText:
      'Projects a radiant Force tether between your two frontmost heroes, damaging/slowing crossing foes and granting +2 AC Half Cover to backliners.',
    summary:
      'Force tether between frontmost heroes damages/slows crossing foes & gives backliners +2 AC.',
    lore: 'None pass the gauntlet unmeasured.',
  },
  tempus_bloodrush: {
    id: 'tempus_bloodrush',
    patronId: 'tempus',
    name: "Tempus's Bloodrush",
    patron: 'Tempus, Lord of Battles',
    domain: 'WAR',
    sigil: '⚔',
    accent: '#ef4444',
    sacrificial: false,
    boonText:
      'Once per battle per hero, dropping below 50% HP immediately resets 50% of their Action timer and grants +15 ft movement speed.',
    summary:
      'Dropping below 50% HP (1/fight) resets 50% Action cooldown and grants +15 ft speed.',
    lore: 'The horn sounds loudest when the shield cracks.',
  },
  mystra_spell_echo: {
    id: 'mystra_spell_echo',
    patronId: 'mystra',
    name: "Mystra's Spell-Echo",
    patron: 'Mystra, Mother of All Magic',
    domain: 'WEAVE',
    sigil: '✧',
    accent: '#60a5fa',
    sacrificial: false,
    boonText:
      'Every 3rd spell cast by a hero automatically echoes for free at 60% power without consuming an additional spell slot.',
    summary:
      'Every 3rd spell cast echoes automatically at 60% power for free.',
    lore: 'Pluck one silver thread of the Weave and a harmonic answers.',
  },

  // === 6 SACRIFICIAL DARK-GOD PACTS ===
  bhaal_crimson_tithe: {
    id: 'bhaal_crimson_tithe',
    patronId: 'bhaal',
    name: "Bhaal's Crimson Tithe",
    patron: 'Bhaal, Lord of Murder',
    domain: 'MURDER PACT',
    sigil: '🩸',
    accent: '#dc2626',
    sacrificial: true,
    boonText:
      '+1d8 Necrotic damage on single-target/melee hits, expanded 19–20 Crit range, and full Action reset on kill.',
    priceText:
      'All heroes suffer 2 bleed damage every combat cycle and receive -50% healing.',
    summary:
      'BOON: +1d8 Necrotic on hits, 19–20 Crit, action reset on kill | PRICE: 2 bleed/cycle & -50% healing.',
    lore: 'He asks only that the floor stay wet—whose blood matters little.',
  },
  loviatar_agony_pact: {
    id: 'loviatar_agony_pact',
    patronId: 'loviatar',
    name: "Loviatar's Agony Pact",
    patron: 'Loviatar, Maiden of Pain',
    domain: 'AGONY PACT',
    sigil: '⛓',
    accent: '#be123c',
    sacrificial: true,
    boonText:
      'Taking damage grants +2 Attack & Spell Save DC (stacking up to +6) and reflects 50% of melee damage taken as Psychic.',
    priceText:
      'No Medium or Heavy armor AC bonus, and -15% Max HP across the party.',
    summary:
      'BOON: Taking damage grants +2 Atk/DC (max +6) & 50% melee Psychic reflect | PRICE: No Med/Heavy armor AC & -15% Max HP.',
    lore: 'Shed the plate. Feel the edge. Return every lash twofold.',
  },
  vecna_severed_eye: {
    id: 'vecna_severed_eye',
    patronId: 'vecna',
    name: "Vecna's Severed Eye",
    patron: 'Vecna, The Whispered One',
    domain: 'LICH PACT',
    sigil: '◉',
    accent: '#9333ea',
    sacrificial: true,
    boonText:
      '+2 Spell Save DC, 2 bonus higher-tier spells per caster, and an instant ready Action timer on the opening cast of battle.',
    priceText:
      'Party loses Darkvision and heroes perish after only 2 failed Death Saves instead of 3.',
    summary:
      'BOON: +2 Spell DC, 2 bonus higher-tier spells, instant first cast | PRICE: Lose Darkvision & die at 2 failed Death Saves.',
    lore: 'Trade one mortal eye for the whispered secrets of the tomb.',
  },
  asmodeus_infernal_ledger: {
    id: 'asmodeus_infernal_ledger',
    patronId: 'asmodeus',
    name: "Asmodeus's Infernal Ledger",
    patron: 'Asmodeus, Archduke of Nessus',
    domain: 'INFERNAL PACT',
    sigil: '⚖',
    accent: '#b91c1c',
    sacrificial: true,
    boonText:
      '+120 starting Gold immediately, +1 Attunement slot per hero (4 max), and 1 free Town Tavern board reroll per visit.',
    priceText:
      'Lose 15% of current Gold after every fight; entering combat with 0 Gold inflicts Frightened for 1 cycle.',
    summary:
      'BOON: +120 Gold, +1 Attunement slot, 1 free Town reroll | PRICE: -15% Gold after every fight (0 Gold = Frightened).',
    lore: 'Sign on the brimstone line—interest compounds after every clash.',
  },
  ilmater_martyrdom: {
    id: 'ilmater_martyrdom',
    patronId: 'ilmater',
    name: "Ilmater's Martyrdom",
    patron: 'Ilmater, The Crying God',
    domain: 'MARTYR PACT',
    sigil: '✚',
    accent: '#e11d48',
    sacrificial: true,
    boonText:
      'Healthiest ally intercepts lethal blows meant for companions, +3 to all Saving Throws, and 1d6 HP regeneration per cycle.',
    priceText:
      'Heroes cannot equip Magic Weapons and deal -25% damage to targets above 75% HP.',
    summary:
      'BOON: Healthiest ally intercepts lethal blows, +3 Saves, 1d6 regen/cycle | PRICE: No Magic Weapons & -25% dmg vs >75% HP foes.',
    lore: 'Bear the lash for your kin; let plain iron suffice.',
  },
  cyric_fractured_mind: {
    id: 'cyric_fractured_mind',
    patronId: 'cyric',
    name: "Cyric's Fractured Mind",
    patron: 'Cyric, Prince of Lies',
    domain: 'MADNESS PACT',
    sigil: '✺',
    accent: '#991b1b',
    sacrificial: true,
    boonText:
      '35% faster action cycles (0.65x cooldowns) and every 3rd action unleashes a free bonus attack or cantrip.',
    priceText:
      'Every action has a 15% chance to target a random valid unit—including allies.',
    summary:
      'BOON: 35% faster actions & free bonus attack/cantrip every 3rd action | PRICE: 15% chance to target any random unit (allies included).',
    lore: 'Speed beyond reason—and reason is the first casualty.',
  },

  // === 11 STANDARD RULE-BENDING GODLY BOONS (INTERACTIVE & BUILD-DEFINING) ===
  lathander_dawn_rebirth: {
    id: 'lathander_dawn_rebirth',
    patronId: 'lathander',
    name: "Lathander's Apothecary Pack",
    patron: 'Lathander, The Morninglord',
    domain: 'DAWN',
    sigil: '☀',
    accent: '#f59e0b',
    sacrificial: false,
    boonText:
      'Every party member immediately starts with 2 Healing Potions equipped in their Quick-Belt, and your party automatically receives a free Short Rest after every 2nd combat victory.',
    summary:
      'Every hero starts with 2 Healing Potions in Quick-Belt & auto Short Rest every 2nd victory.',
    lore: 'The Morninglord packs the saddlebags before the dawn march begins.',
  },
  selune_silver_eclipse: {
    id: 'selune_silver_eclipse',
    patronId: 'selune',
    name: "Selûne's Tidal Pull",
    patron: 'Selûne, Our Lady of Silver',
    domain: 'MOONLIGHT',
    sigil: '☽',
    accent: '#93c5fd',
    sacrificial: false,
    boonText:
      'At the start of every battle, silver moonlight pulls the farthest enemy 15 ft forward toward your frontmost hero—yanking enemy archers and casters straight into melee reach.',
    summary:
      'Battle start pulls the farthest enemy 15 ft forward into your frontline.',
    lore: 'No archer hides long beneath the pull of a full silver tide.',
  },
  tyr_scales_of_justice: {
    id: 'tyr_scales_of_justice',
    patronId: 'tyr',
    name: "Tyr's Focus Verdict",
    patron: 'Tyr, The Even-Handed',
    domain: 'JUSTICE',
    sigil: '⚖',
    accent: '#eab308',
    sacrificial: false,
    boonText:
      'Marks the highest-threat enemy (Boss/Elite/Caster) at battle start: your party AI prioritizes focusing them down first and ignores Opportunity Attacks while moving to reach them.',
    summary:
      'Marks highest-threat foe at battle start; party focuses them & ignores Opportunity Attacks.',
    lore: 'Cut the head from the serpent, and the rest scatters.',
  },
  sune_rapturous_aura: {
    id: 'sune_rapturous_aura',
    patronId: 'sune',
    name: "Sune's Bench Inspiration",
    patron: 'Sune, Lady Firehair',
    domain: 'DEVOTION',
    sigil: '❤',
    accent: '#ec4899',
    sacrificial: false,
    boonText:
      'Immediately recruits 1 extra Level 3 companion onto your Reserve Bench; heroes waiting on your Bench still lend their Background perk and toss a free 1d6+2 heal to a wounded ally once per battle.',
    summary:
      '+1 Level 3 Bench companion; Bench heroes lend Background perks & toss a 1d6+2 heal once per fight.',
    lore: 'Even from the sidelines, devoted voices steady the line.',
  },
  silvanus_living_roots: {
    id: 'silvanus_living_roots',
    patronId: 'silvanus',
    name: "Silvanus's Forager Pouch",
    patron: 'Silvanus, The Oak Father',
    domain: 'WILDS',
    sigil: '🌿',
    accent: '#22c55e',
    sacrificial: false,
    boonText:
      'After every combat victory, your party forages 1 free random consumable (potion, oil, or bomb) straight into an open Quick-Belt or Party Pouch slot.',
    summary:
      'Forage 1 free random consumable after every combat victory.',
    lore: 'The wilds provide for those who know which roots to pull.',
  },
  gond_clockwork_arsenal: {
    id: 'gond_clockwork_arsenal',
    patronId: 'gond',
    name: "Gond's Clockwork Construct",
    patron: 'Gond, The Wonderbringer',
    domain: 'ARTIFICE',
    sigil: '⚙',
    accent: '#d97706',
    sacrificial: false,
    boonText:
      'Spawns a friendly Clockwork Automaton on your frontline at the start of every battle that draws enemy fire and launches 1d6+2 brass bolts.',
    summary:
      'Spawns a friendly Clockwork Automaton on your frontline at battle start.',
    lore: 'Brass gears never flinch, never tire, and happily catch the first arrow.',
  },
  kelemvor_fated_verdict: {
    id: 'kelemvor_fated_verdict',
    patronId: 'kelemvor',
    name: "Kelemvor's Spare the Dying",
    patron: 'Kelemvor, Lord of the Dead',
    domain: 'JUDGMENT',
    sigil: '⚰',
    accent: '#64748b',
    sacrificial: false,
    boonText:
      'Downed heroes automatically stabilize instead of risking failed Death Saves, and revived heroes rise with +10 Temporary HP.',
    summary:
      'Downed heroes auto-stabilize immediately & revived heroes gain +10 Temp HP.',
    lore: 'When it is not yet your hour, the Judge holds the scales still.',
  },
  moradin_anvil_heart: {
    id: 'moradin_anvil_heart',
    patronId: 'moradin',
    name: "Moradin's Masterwork Fit",
    patron: 'Moradin, The Soulforger',
    domain: 'FORGE',
    sigil: '⚒',
    accent: '#b45309',
    sacrificial: false,
    boonText:
      'Removes all Weapon & Armor proficiency restrictions across your entire party (any hero can wield Plate or Greataxes without penalty) and places 1 Uncommon item in your Party Pack.',
    summary:
      'Removes all Weapon & Armor proficiency restrictions for the party + 1 Uncommon Pack item.',
    lore: 'Balanced on the Soulforger’s anvil, heavy plate fits even a scholar like linen.',
  },
  corellon_blade_dance: {
    id: 'corellon_blade_dance',
    patronId: 'corellon',
    name: "Corellon's Subclass Mastery",
    patron: 'Corellon Larethian',
    domain: 'GRACE',
    sigil: '✶',
    accent: '#38bdf8',
    sacrificial: false,
    boonText:
      'Immediately choose a new natural Subclass for each of your starting party members from the full 5e catalog, letting you tailor your party’s exact build from Fight 1.',
    summary:
      'Choose a new natural Subclass for every starting party member right away.',
    lore: 'Grace is not what you were handed—it is the discipline you choose.',
  },
  waukeen_gilded_tide: {
    id: 'waukeen_gilded_tide',
    patronId: 'waukeen',
    name: "Waukeen's Merchant Charter",
    patron: "Waukeen, Merchant's Friend",
    domain: 'COMMERCE',
    sigil: '◈',
    accent: '#eab308',
    sacrificial: false,
    boonText:
      'Every Town Outfitter & Tavern stocks +2 extra options, grants 1 free board reroll per visit, and lets you sell Party Pack items for 100% full Gold value (instead of 50%).',
    summary:
      'Towns stock +2 extra items/recruits, 1 free reroll/visit, & 100% full Pack sellback.',
    lore: 'Buy, test, resell at par—only fools stay married to yesterday’s steel.',
  },
  bahamut_platinum_breath: {
    id: 'bahamut_platinum_breath',
    patronId: 'bahamut',
    name: "Bahamut's Guardian Wings",
    patron: 'Bahamut, Platinum Dragon',
    domain: 'PLATINUM',
    sigil: '🐉',
    accent: '#60a5fa',
    sacrificial: false,
    boonText:
      'Once per battle, the first time an enemy attacks your lowest-HP backliner in melee, your healthiest frontliner instantly swaps positions with them to intercept the blow.',
    summary:
      '1/battle: healthiest frontliner swaps places to intercept a melee strike on your lowest-HP backliner.',
    lore: 'Seven golden canaries sing whenever a shield steps into the breach.',
  },

  // === 6 SACRIFICIAL / HIGH-TRADEOFF PACTS ===
  ao_mortal_avatar: {
    id: 'ao_mortal_avatar',
    patronId: 'ao',
    name: "Ao's Mortal Avatar",
    patron: 'Ao, The Incarnate Overgod',
    domain: 'AVATAR PACT',
    sigil: '☉',
    accent: '#d97706',
    sacrificial: true,
    boonText:
      'Dismiss 1 starting party member so the God descends in a Mortal Avatar: craft a custom Level 3 D&D Character Sheet from scratch (Race, Class, Subclass, Background, 27-Point Buy Stats, Spells & 1 Bonus Feat)!',
    priceText:
      'Lose 1 starting companion and forfeit ALL Gold rewards from your first 2 combat victories.',
    summary:
      'BOON: Replace 1 hero with a custom-built Mortal Avatar D&D Sheet (+1 Bonus Feat) | PRICE: 0 Gold from first 2 fights.',
    lore: 'A mortal vessel steps aside so the Overgod may walk the battlefield beside you.',
  },
  shar_empty_veil: {
    id: 'shar_empty_veil',
    patronId: 'shar',
    name: "Shar's Vow of Poverty",
    patron: 'Shar, Mistress of the Night',
    domain: 'LOSS PACT',
    sigil: '●',
    accent: '#581c87',
    sacrificial: true,
    boonText:
      'All combat Gold spoils convert into +40% bonus XP for your entire roster, and any hero wearing NO Armor gains Unarmored Defense (10 + DEX + CON/WIS).',
    priceText:
      'You earn 0 Gold from combat victories for the entire run.',
    summary:
      'BOON: +40% combat XP & Unarmored Defense when unarmored | PRICE: 0 Gold from combat victories.',
    lore: 'Empty your purse and shed your mail; only memory and mastery remain.',
  },
  bane_iron_tyranny: {
    id: 'bane_iron_tyranny',
    patronId: 'bane',
    name: "Bane's Press-Gang",
    patron: 'Bane, The Black Lord',
    domain: 'TYRANNY PACT',
    sigil: '✊',
    accent: '#7f1d1d',
    sacrificial: true,
    boonText:
      'Immediately adds a 5th Level 3 hero to your Reserve Bench and makes ALL Town Tavern hero recruits cost 0 Gold.',
    priceText:
      'You cannot dismiss heroes from your roster, and in-combat healing is reduced by 50%.',
    summary:
      'BOON: +1 Bench hero now & 0G Town recruits | PRICE: Cannot dismiss heroes & -50% combat healing.',
    lore: 'Everyone serves the Black Hand—and no one leaves the ranks alive.',
  },
  talos_cataclysm_oath: {
    id: 'talos_cataclysm_oath',
    patronId: 'talos',
    name: "Talos's Wild Lightning",
    patron: 'Talos, The Stormlord',
    domain: 'STORM PACT',
    sigil: '⚡',
    accent: '#2563eb',
    sacrificial: true,
    boonText:
      'Every 6 seconds in combat, a wild lightning bolt strikes a random unit on the battlefield for 2d6 Lightning damage and blasts them back 10 ft.',
    priceText:
      'The storm does not discriminate—bolts can strike heroes as well as enemies.',
    summary:
      'BOON/CHAOS: Every 6s, random unit (friend or foe) is struck for 2d6 Lightning + 10 ft knockback.',
    lore: 'The thunder never asks whose banner stands beneath the cloud.',
  },
  tharizdun_entropic_rift: {
    id: 'tharizdun_entropic_rift',
    patronId: 'tharizdun',
    name: "Tharizdun's Inverted d20",
    patron: 'Tharizdun, Chained Oblivion',
    domain: 'ENTROPY PACT',
    sigil: '❖',
    accent: '#4c1d95',
    sacrificial: true,
    boonText:
      'Flips the d20 upside down for BOTH sides: rolling 1–2 scores a Critical Hit (2x dice), while rolling 19–20 becomes an automatic Critical Miss!',
    priceText:
      'Enemies also Crit on 1–2 (and miss on 19–20) — turning every fight into pure Nat 1 chaos.',
    summary:
      'BOTH SIDES: d20 rolls of 1–2 are Critical Hits, and 19–20 are Critical Misses!',
    lore: 'Unchain the die and let the worst roll in history become legend.',
  },
  tiamat_five_heads: {
    id: 'tiamat_five_heads',
    patronId: 'tiamat',
    name: "Tiamat's Fivefold Tithe",
    patron: 'Tiamat, Queen of Chaos',
    domain: 'DRAGON PACT',
    sigil: '❖',
    accent: '#b91c1c',
    sacrificial: true,
    boonText:
      'The sole raw-power patron: all heroes gain +2 to ALL 6 Ability Scores (up to 20) and cycle Fire/Cold/Lightning/Acid/Poison +1d4 damage on hits.',
    priceText:
      'Town Tavern hiring & Outfitter prices cost +50% more Gold, and fighting with fewer than 4 heroes inflicts -20% Max HP.',
    summary:
      'BOON: +2 to ALL 6 stats (cap 20) & cycling +1d4 elemental dmg | PRICE: +50% Town prices & -20% HP if <4 heroes.',
    lore: 'Five chromatic heads bestow draconic might—and demand an emperor’s ransom.',
  },
  deneir_living_glyph: {
    id: 'deneir_living_glyph',
    patronId: 'deneir',
    name: "Deneir's Living Glyph of Warding",
    patron: 'Deneir, Lord of Glyphs',
    domain: 'GLYPH DOMAIN',
    sigil: '◈',
    accent: '#2563eb',
    sacrificial: false,
    boonText:
      'Inscribes an Arcane Glyph of Warding in the arena center every battle: the first enemy to approach detonates it for 2d8 Force (+1d8/Act) in a 12 ft blast & knocks them Prone!',
    summary:
      'Arena-center Glyph of Warding detonates on the first approaching foe for 2d8 (+1d8/Act) Force AoE & Prone.',
    lore: 'One rune drawn in ink is worth a company of halberdiers.',
  },
  eilistraee_moonlit_sword: {
    id: 'eilistraee_moonlit_sword',
    patronId: 'eilistraee',
    name: "Eilistraee's Moonlit Sword Dance",
    patron: 'Eilistraee, Dark Maiden',
    domain: 'MOONBLADE DOMAIN',
    sigil: '☾',
    accent: '#7c3aed',
    sacrificial: false,
    boonText:
      'Whenever any hero slays an enemy, they immediately dance up to 15 ft toward the next foe, gain 1d8 + Level Temp HP, and surge 50% of their Action cooldown!',
    summary:
      'On Kill: leap 15 ft toward next foe, gain 1d8 + Level Temp HP & +50% Action cooldown surge.',
    lore: 'Her silver blade never rests while the moon still shines.',
  },
  chauntea_golden_harvest: {
    id: 'chauntea_golden_harvest',
    patronId: 'chauntea',
    name: "Chauntea's Bountiful Harvest",
    patron: 'Chauntea, The Earthmother',
    domain: 'HARVEST DOMAIN',
    sigil: '❀',
    accent: '#65a30d',
    sacrificial: false,
    boonText:
      'Town Camp Actions yield DOUBLE bounty (+2 Potions & +12G Forage, full Inspiration + Temp HP Briefing, or double Sharpen) AND every battle victory heals living heroes for 20% Max HP.',
    summary:
      'Double Town Camp Action rewards + 20% Max HP party heal after every combat victory.',
    lore: 'Where the Earthmother treads, the road itself feeds the weary.',
  },
  amaunator_solar_noon: {
    id: 'amaunator_solar_noon',
    patronId: 'amaunator',
    name: "Amaunator's High Noon Verdict",
    patron: 'Amaunator, Eternal Sun',
    domain: 'SOLAR LAW DOMAIN',
    sigil: '☀',
    accent: '#d97706',
    sacrificial: false,
    boonText:
      'At 12s into every battle, the Eternal Sun blazes overhead: cleanses Poisoned, Frightened & Restrained from all heroes, sears all foes for 2d6 Radiant (+1d6/Act), and marks the strongest foe!',
    summary:
      'At 12s every fight: cleanse hero debuffs & sear all enemies for 2d6 (+1d6/Act) Radiant damage.',
    lore: 'No shadow survives the stroke of High Noon.',
  },
  mielikki_forest_pack: {
    id: 'mielikki_forest_pack',
    patronId: 'mielikki',
    name: "Mielikki's Timber Wolf Pack",
    patron: 'Mielikki, Lady of the Forest',
    domain: 'WILDERNESS DOMAIN',
    sigil: '✦',
    accent: '#15803d',
    sacrificial: false,
    boonText:
      'Summons a loyal Silverback Timber Wolf companion at the start of every battle that flanks enemy backliners with Pack Tactics Advantage & knockdown bites.',
    summary:
      'Summons a flanking Silverback Timber Wolf ally with Pack Tactics & Prone-knockdown bite every battle.',
    lore: 'The woodland pack hunts beside those who keep the old trails.',
  },
  lolth_web_of_betrayal: {
    id: 'lolth_web_of_betrayal',
    patronId: 'lolth',
    name: "Lolth's Demonweb Snare",
    patron: 'Lolth, Spider Queen',
    domain: 'DEMONWEB PACT',
    sigil: '❖',
    accent: '#6b21a8',
    sacrificial: true,
    boonText:
      'At battle start, drops a Demonweb Zone onto the enemy backline (Restrained) and adds +1d6 Poison damage to every hero hit against Restrained or Poisoned foes.',
    priceText:
      'Heroes can NEVER be healed above 75% of their Max HP during combat (the Spider Queen despises mercy).',
    summary:
      'BOON: Battle-start enemy Web Zone & +1d6 Poison vs Webbed/Poisoned foes | PRICE: Combat healing capped at 75% Max HP.',
    lore: 'Tangle their legs in venom and silk—and never beg for a clean recovery.',
  },
  gruumsh_one_eyed_fury: {
    id: 'gruumsh_one_eyed_fury',
    patronId: 'gruumsh',
    name: "Gruumsh's Bloodied Fury",
    patron: 'Gruumsh, One-Eyed Fury',
    domain: 'CONQUEST PACT',
    sigil: '❖',
    accent: '#991b1b',
    sacrificial: true,
    boonText:
      'Whenever any hero is below 50% HP, they enter Bloodied Fury: permanent Advantage on weapon attacks and +1d8 brutal bonus damage on every hit!',
    priceText:
      'Your entire party suffers -3 Initiative every battle (reckless charge) and takes +15% incoming damage while above 50% HP.',
    summary:
      'BOON: Below 50% HP = Weapon Advantage & +1d8 dmg | PRICE: -3 Party Initiative & +15% dmg taken while above 50% HP.',
    lore: 'Pain is the only teacher Gruumsh respects.',
  },
  auril_frostmaiden_rime: {
    id: 'auril_frostmaiden_rime',
    patronId: 'auril',
    name: "Auril's Everfrost Shatter",
    patron: 'Auril, The Frostmaiden',
    domain: 'WINTER PACT',
    sigil: '❖',
    accent: '#0284c7',
    sacrificial: true,
    boonText:
      'Hero hits coat foes in Rime Frost (-10 ft Speed); striking a Rime-chilled foe below 30% HP shatters them for 3d6 Cold AoE splash (10 ft)!',
    priceText:
      'All heroes start chilled (-10 ft Speed for the first 8s of every battle) and take +25% damage from Fire.',
    summary:
      'BOON: Hits chill (-10 ft) & shatter foes <30% HP for 3d6 Cold AoE | PRICE: Heroes chilled 8s at start & +25% Fire vuln.',
    lore: 'Endure the bite of endless winter and watch your enemies crack like glass.',
  },

  // === 13 DAMAGE-TYPE SYNERGY ENGINE STARTING BOONS (1 PER 5E DAMAGE TYPE) ===
  azuth_arcane_bounty: {
    id: 'azuth_arcane_bounty',
    patronId: 'azuth',
    name: "Azuth's Force Bounty",
    patron: 'Azuth, Lord of Spells',
    domain: 'FORCE · SYNERGY ENGINE',
    sigil: '✧',
    accent: '#8b5cf6',
    sacrificial: false,
    damageType: 'force',
    synergyEngine: true,
    boonText:
      'Every time your party kills an enemy with Force damage, gain +5 Gold immediately! Additionally, all party Force damage deals +1 bonus Force damage per 20 Gold carried (up to +12).',
    summary:
      'FORCE ENGINE: +5 Gold per Force kill & +1 Force damage per 20 Gold carried (cap +12).',
    lore: 'Weave raw Force into coin, and let a heavy purse sharpen every bolt.',
  },
  akadi_first_thunder: {
    id: 'akadi_first_thunder',
    patronId: 'akadi',
    name: "Akadi's First Thunder",
    patron: 'Akadi, Queen of Air',
    domain: 'THUNDER · SYNERGY ENGINE',
    sigil: '⚡',
    accent: '#6366f1',
    sacrificial: false,
    damageType: 'thunder',
    synergyEngine: true,
    boonText:
      'At the start of every battle, a divine Thunder Strike blasts ALL enemies for 2d6 (+1d6/Act) Thunder damage (instantly banking party Thunder hits for combo items!). Every 3rd party Thunder hit unleashes a 12 ft Sonic Shockwave (1d8 Thunder + Prone).',
    summary:
      'THUNDER ENGINE: Battle-start AoE 2d6 (+1d6/Act) Thunder Strike + every 3rd Thunder hit blasts 12 ft 1d8 Thunder & Prone.',
    lore: 'The first clap shakes the valley; every echo after shatters the line.',
  },
  red_knight_arterial_combo: {
    id: 'red_knight_arterial_combo',
    patronId: 'red_knight',
    name: "Red Knight's Arterial Gambit",
    patron: 'Red Knight, Lady of Strategy',
    domain: 'SLASHING · SYNERGY ENGINE',
    sigil: '⚔',
    accent: '#dc2626',
    sacrificial: false,
    damageType: 'slashing',
    synergyEngine: true,
    boonText:
      'Every Slashing hit carves a stacking Hemorrhage mark onto that foe (+2 bonus Slashing damage per prior Slashing hit on them, up to +12). Killing an enemy with 3+ Hemorrhage marks surges the slayer’s Action Timer +50%!',
    summary:
      'SLASHING ENGINE: Stacking +2 Slashing per hit on target (cap +12); killing at 3+ stacks surges Action Timer +50%.',
    lore: 'Open the flank, press the wound, and take the board in one tempo.',
  },
  shevarash_pinning_volley: {
    id: 'shevarash_pinning_volley',
    patronId: 'shevarash',
    name: "Shevarash's Weakpoint Volley",
    patron: 'Shevarash, The Black Archer',
    domain: 'PIERCING · SYNERGY ENGINE',
    sigil: '➶',
    accent: '#0f766e',
    sacrificial: false,
    damageType: 'piercing',
    synergyEngine: true,
    boonText:
      'Every Piercing hit opens a Weakpoint on that enemy, expanding Crit range against them by +1 per Piercing hit (up to 16–20)! Every Piercing Crit fires a free 1d8 Piercing Ricochet Bolt at the next closest enemy.',
    summary:
      'PIERCING ENGINE: +1 Crit range per Piercing hit on foe (up to 16–20) & Piercing Crits ricochet 1d8 Piercing.',
    lore: 'Pin one seam in their armor and watch the volley thread the whole squad.',
  },
  clangeddin_concussive_echo: {
    id: 'clangeddin_concussive_echo',
    patronId: 'clangeddin',
    name: "Clangeddin's Concussive Hammer",
    patron: 'Clangeddin, Father of Battle',
    domain: 'BLUDGEONING · SYNERGY ENGINE',
    sigil: '⚒',
    accent: '#b45309',
    sacrificial: false,
    damageType: 'bludgeoning',
    synergyEngine: true,
    boonText:
      'Every Bludgeoning hit shatters enemy armor (-1 AC per hit on that foe, up to -5). Every 3rd Bludgeoning hit on the same enemy Stuns them for 2.5s and triggers a 10 ft 1d8 Bludgeoning Tremor!',
    summary:
      'BLUDGEONING ENGINE: -1 AC per hit (cap -5); every 3rd hit on a foe Stuns 2.5s & blasts 10 ft 1d8 Bludgeoning.',
    lore: 'Dent the breastplate, ring the bell, and let the floorboards quake.',
  },
  imix_pyre_cascade: {
    id: 'imix_pyre_cascade',
    patronId: 'imix',
    name: "Imix's Wildfire Cascade",
    patron: 'Imix, Prince of Elemental Fire',
    domain: 'FIRE · SYNERGY ENGINE',
    sigil: '🔥',
    accent: '#ea580c',
    sacrificial: false,
    damageType: 'fire',
    synergyEngine: true,
    boonText:
      'At battle start, a Cinder Wave hits 2 random enemies for 1d6 Fire & ignites them (Burning). Whenever your party deals Fire damage to a Burning foe, ALL Burning enemies erupt for +1d4 Fire cascade damage!',
    summary:
      'FIRE ENGINE: Battle-start ignites 2 foes (1d6 Fire + Burning); Fire hits vs Burning cascade +1d4 Fire to ALL Burning foes.',
    lore: 'Light two torches at the bell, then fan the whole room into an inferno.',
  },
  levistus_glacial_echo: {
    id: 'levistus_glacial_echo',
    patronId: 'levistus',
    name: "Levistus's Stygian Tempo",
    patron: 'Levistus, Prince of Stygia',
    domain: 'COLD · SYNERGY ENGINE',
    sigil: '❄',
    accent: '#0284c7',
    sacrificial: false,
    damageType: 'cold',
    synergyEngine: true,
    boonText:
      'At battle start, encases the strongest enemy in Stygian Ice (1d8 Cold + Restrained 4s). Every Cold hit chills foes (-5 ft speed), deals +2 bonus Cold per Chilled/Restrained enemy on the field, and surges the attacker’s Action Timer +15%!',
    summary:
      'COLD ENGINE: Battle-start Restrain (1d8 Cold); Cold hits chill, deal +2 Cold per chilled foe & surge Timer +15%.',
    lore: 'Steal their warmth and spend it as speed.',
  },
  valkur_arc_conduit: {
    id: 'valkur_arc_conduit',
    patronId: 'valkur',
    name: "Valkur's Chain Conduit",
    patron: 'Valkur, Captain of the Waves',
    domain: 'LIGHTNING · SYNERGY ENGINE',
    sigil: '⚡',
    accent: '#2563eb',
    sacrificial: false,
    damageType: 'lightning',
    synergyEngine: true,
    boonText:
      'At battle start, charges every hero with Static Conduit (each hero’s first hit deals +1d8 Lightning). Every Lightning hit arcs 50% damage (min 2) as Lightning to the nearest enemy within 15 ft—doubling Lightning combo hits!',
    summary:
      'LIGHTNING ENGINE: Every hero’s 1st hit adds +1d8 Lightning; all Lightning hits chain 50% Lightning within 15 ft.',
    lore: 'Touch one mast with the storm and every blade on deck sparks in unison.',
  },
  ghaunadaur_corrosive_melt: {
    id: 'ghaunadaur_corrosive_melt',
    patronId: 'ghaunadaur',
    name: "Ghaunadaur's Acidic Meltdown",
    patron: 'Ghaunadaur, That Which Lurks',
    domain: 'ACID · SYNERGY ENGINE',
    sigil: '☣',
    accent: '#65a30d',
    sacrificial: false,
    damageType: 'acid',
    synergyEngine: true,
    boonText:
      'At battle start, drenches ALL enemies in Corrosive Ooze (1d4 Acid & -2 AC). Every Acid hit strips an extra -1 AC (up to -6 total) and increases ALL damage that foe takes from your party by +5% per Acid hit received (up to +35%)!',
    summary:
      'ACID ENGINE: Battle-start AoE 1d4 Acid (-2 AC); Acid hits shred AC (cap -6) & amplify all incoming damage up to +35%.',
    lore: 'Dissolve the shield first—everything else falls twice as fast.',
  },
  moander_venom_catalyst: {
    id: 'moander_venom_catalyst',
    patronId: 'moander',
    name: "Moander's Venom Catalyst",
    patron: 'Moander, The Jawed God',
    domain: 'POISON · SYNERGY ENGINE',
    sigil: '☠',
    accent: '#16a34a',
    sacrificial: false,
    damageType: 'poison',
    synergyEngine: true,
    boonText:
      'At battle start, releases a Blight Spore cloud (1d4 Poison & Poisons 2 random foes for 12s). Whenever your party deals Poison damage to a Poisoned enemy, Venom Catalyst detonates 1d6 Poison across ALL Poisoned foes!',
    summary:
      'POISON ENGINE: Battle-start Poisons 2 foes (1d4 Poison); Poison hits vs Poisoned trigger 1d6 Poison on ALL Poisoned foes.',
    lore: 'Seed the lungs early, then let every fang detonate the plague.',
  },
  jergal_soul_ledger: {
    id: 'jergal_soul_ledger',
    patronId: 'jergal',
    name: "Jergal's Soul Ledger",
    patron: 'Jergal, Scribe of the Doomed',
    domain: 'NECROTIC · SYNERGY ENGINE',
    sigil: '☠',
    accent: '#7c3aed',
    sacrificial: false,
    damageType: 'necrotic',
    synergyEngine: true,
    boonText:
      'At battle start, marks the highest-HP enemy with Doom Toll (1d8 Necrotic). Every 3rd Necrotic hit dealt by your party triggers Soul Harvest—draining 2d6 Necrotic from the lowest-HP foe and healing your lowest-HP hero for 100% of the drain!',
    summary:
      'NECROTIC ENGINE: Battle-start 1d8 Necrotic; every 3rd party Necrotic hit drains 2d6 Necrotic & heals lowest-HP hero 100%.',
    lore: 'Three strokes of the bone quill balance life against death.',
  },
  pelor_solar_prism: {
    id: 'pelor_solar_prism',
    patronId: 'pelor',
    name: "Pelor's Solar Prism",
    patron: 'Pelor, The Dawnfather',
    domain: 'RADIANT · SYNERGY ENGINE',
    sigil: '☀',
    accent: '#f59e0b',
    sacrificial: false,
    damageType: 'radiant',
    synergyEngine: true,
    boonText:
      'At battle start, a Sunbeam strikes the frontmost enemy for 2d6 Radiant & Marks them. Every Radiant hit heals your lowest-HP hero for 3 HP, and every 4th party Radiant hit unleashes a 14 ft Solar Nova (2d6 Radiant)!',
    summary:
      'RADIANT ENGINE: Battle-start 2d6 Radiant + Mark; Radiant hits heal 3 HP & every 4th Radiant hit triggers 14 ft 2d6 Radiant Nova.',
    lore: 'Refract one beam of dawn into healing light and blinding novas.',
  },
  savras_mind_fracture: {
    id: 'savras_mind_fracture',
    patronId: 'savras',
    name: "Savras's Mind Fracture",
    patron: 'Savras, The All-Seeing',
    domain: 'PSYCHIC · SYNERGY ENGINE',
    sigil: '◉',
    accent: '#db2777',
    sacrificial: false,
    damageType: 'psychic',
    synergyEngine: true,
    boonText:
      'At battle start, a Psychic Tremor hits ALL enemies for 1d6 Psychic. Every Psychic hit fractures enemy focus (-1 Attack & Spell DC on that foe, up to -4) and surges your slowest hero’s Action Timer +12%!',
    summary:
      'PSYCHIC ENGINE: Battle-start AoE 1d6 Psychic; Psychic hits inflict -1 Atk/DC (cap -4) & surge slowest hero’s Timer +12%.',
    lore: 'Shatter their foresight and spend their hesitation as extra turns.',
  },

  // === PATRON ASCENSION BLESSINGS (Post-Boss Same-Patron Escalations) ===
  asc_domain_wrath: {
    id: 'asc_domain_wrath',
    patronId: 'tempus',
    name: 'Patron Ascension: Domain Wrath',
    patron: 'Chosen Patron',
    domain: 'ASCENSION · WRATH',
    sigil: '✦',
    accent: '#f59e0b',
    sacrificial: false,
    isAscension: true,
    boonText:
      'Party permanently gains +2 Weapon & Spell Attack, +2 Spell Save DC, and +1d6 bonus damage on every attack & offensive spell.',
    summary: '+2 Atk/Spell DC and +1d6 damage across the party.',
    lore: 'Your Patron’s domain swells to overwhelm the next Act.',
  },
  asc_domain_aegis: {
    id: 'asc_domain_aegis',
    patronId: 'helm',
    name: 'Patron Ascension: Sanctified Aegis',
    patron: 'Chosen Patron',
    domain: 'ASCENSION · AEGIS',
    sigil: '⛨',
    accent: '#38bdf8',
    sacrificial: false,
    isAscension: true,
    boonText:
      'All heroes gain +15% Max HP, +2 AC, +2 to all Saving Throws, +1 Max DM Inspiration, and begin every fight with +12 Temporary HP.',
    summary: '+15% Max HP, +2 AC/Saves, +1 Max Inspiration & +12 Temp HP each fight.',
    lore: 'Your Patron wraps your champions in an unyielding Mantle of Ascension.',
  },
  asc_domain_relic: {
    id: 'asc_domain_relic',
    patronId: 'tymora',
    name: 'Patron Ascension: Vault of Legend',
    patron: 'Chosen Patron',
    domain: 'ASCENSION · RELIC',
    sigil: '👑',
    accent: '#f5c443',
    sacrificial: false,
    isAscension: true,
    boonText:
      'Immediately bestows 1 guaranteed Golden Legendary Equipment relic into your Party Pack, +85 Gold, and refills all Spell Slots & Class Charges.',
    summary: 'Grants 1 Legendary Equipment item, +85 Gold, and full resource recovery.',
    lore: 'A relic forged at your Patron’s altar drops into your hands.',
  },
  asc_domain_champion: {
    id: 'asc_domain_champion',
    patronId: 'oghma',
    name: 'Patron Ascension: Herald of Legend',
    patron: 'Chosen Patron',
    domain: 'ASCENSION · HERALD',
    sigil: '★',
    accent: '#fbbf24',
    sacrificial: false,
    isAscension: true,
    boonText:
      'Summons a named Legendary Recruit (with a Bonus Feat) directly to your roster (or grants +1 Bonus Feat to every living hero if roster is full) & heals 100% HP.',
    summary: 'Recruits a Legendary Champion (or grants +1 Bonus Feat to all heroes) + full heal.',
    lore: 'A fabled servant of your Patron answers the trumpet of your victory.',
  },
  asc_pact_overload: {
    id: 'asc_pact_overload',
    patronId: 'bhaal',
    name: 'Dark Pact Escalation: Blood Overload',
    patron: 'Dark Patron',
    domain: 'ASCENDED PACT',
    sigil: '🩸',
    accent: '#dc2626',
    sacrificial: true,
    isAscension: true,
    boonText:
      'All heroes gain +25% faster Action cycles, +3 Attack & Spell DC, and Crits on 19–20 across weapons & spells.',
    priceText:
      'All heroes have -10% Max HP in combat.',
    summary: 'BOON: +25% speed, +3 Atk/DC, 19–20 Crits | PRICE: -10% Max HP in combat.',
    lore: 'Sign the second clause in deeper crimson.',
  },
  asc_pact_dominion: {
    id: 'asc_pact_dominion',
    patronId: 'vecna',
    name: 'Dark Pact Escalation: Eldritch Dominion',
    patron: 'Dark Patron',
    domain: 'ASCENDED PACT',
    sigil: '◉',
    accent: '#9333ea',
    sacrificial: true,
    isAscension: true,
    boonText:
      '+1 bonus Spell Slot of Levels 1–4 for all casters, +1 Class Charge max for all martials, and +2d6 Necrotic/Psychic on first hit each turn.',
    priceText:
      'Healing received in combat is reduced by 20%.',
    summary: 'BOON: +1 Slots/Charges & +2d6 bonus dmg | PRICE: -20% healing received.',
    lore: 'Forbidden power floods every vein of your warband.',
  },
  asc_pact_treasury: {
    id: 'asc_pact_treasury',
    patronId: 'asmodeus',
    name: 'Dark Pact Escalation: Sovereign Tithe',
    patron: 'Dark Patron',
    domain: 'ASCENDED PACT',
    sigil: '⚖',
    accent: '#b91c1c',
    sacrificial: true,
    isAscension: true,
    boonText:
      'Immediately claims 1 Golden Legendary Equipment item + 140 Gold + 1 extra Attunement slot (up to 4).',
    priceText:
      'Enemies gain +10% damage against your party while you carry over 100 Gold.',
    summary: 'BOON: 1 Legendary Item + 140G + 4th Attunement | PRICE: Foes deal +10% dmg if >100G.',
    lore: 'Greed sharpens both blade and predator.',
  },

  // === LEGACY COMPATIBILITY ALIASES ===
  blessing_shadow: {
    id: 'blessing_shadow',
    patronId: 'mask',
    name: 'Boon of the Shadow Veil',
    patron: 'Lord of Shadows',
    domain: 'SHADOW',
    sigil: '◈',
    accent: '#a78bfa',
    sacrificial: false,
    boonText: 'Skirmishers & piercing attacks deal +3 damage with 19–20 Crit; +2 Initiative.',
    summary: 'Skirmishers & piercing attacks deal +3 damage (19–20 Crit); +2 Initiative.',
    lore: 'Strike before the lantern flickers, and leave only echoes.',
  },
  blessing_mercy: {
    id: 'blessing_mercy',
    patronId: 'ilmater',
    name: 'Grace of the Silver Chalice',
    patron: 'Lady of Mercy',
    domain: 'MERCY',
    sigil: '✚',
    accent: '#4cd97b',
    sacrificial: false,
    boonText: '+30% healing power and first revive per hero restores +50% bonus HP.',
    summary: '+30% healing power; first revive restores +50% bonus HP.',
    lore: 'No companion falls beyond the reach of silver light.',
  },
  blessing_war: {
    id: 'blessing_war',
    patronId: 'tempus',
    name: 'Fury of the Iron Banner',
    patron: 'Lord of Battles',
    domain: 'WAR',
    sigil: '⚔',
    accent: '#f97316',
    sacrificial: false,
    boonText: '+1 weapon hit, +2 melee damage, and +1 AC for Frontliners.',
    summary: '+1 weapon hit, +2 melee damage; Frontliners gain +1 AC.',
    lore: 'Steel rings truest where the shield wall refuses to bend.',
  },
  blessing_arcane: {
    id: 'blessing_arcane',
    patronId: 'mystra',
    name: 'Spark of the Weave',
    patron: 'Mistress of Magic',
    domain: 'ARCANE',
    sigil: '✦',
    accent: '#38bdf8',
    sacrificial: false,
    boonText: '+2 Spell Attack, +2 Spell DC, and +3 bonus spell damage.',
    summary: '+2 Spell Attack/DC and +3 bonus spell damage.',
    lore: 'Every syllable bends the borderland air into starfire.',
  },
  blessing_bulwark: {
    id: 'blessing_bulwark',
    patronId: 'helm',
    name: 'Aegis of the Mountain',
    patron: 'Soulforger',
    domain: 'BULWARK',
    sigil: '⛨',
    accent: '#facc15',
    sacrificial: false,
    boonText: '+15% Max HP in combat and +1 to all Saving Throws.',
    summary: '+15% Max HP in combat and +1 to all Saving Throws.',
    lore: 'Endure like old granite beneath the goblin tide.',
  },
  blessing_fortune: {
    id: 'blessing_fortune',
    patronId: 'tymora',
    name: 'Favor of the Laughing Coin',
    patron: 'Lady Luck',
    domain: 'FORTUNE',
    sigil: '❂',
    accent: '#fbbf24',
    sacrificial: false,
    boonText: '+1 Max DM Inspiration, +25% Gold spoils, and reroll first Nat 1 per fight.',
    summary: '+1 Max DM Inspiration, +25% Gold, and first Nat 1 reroll.',
    lore: 'Even a natural one can bounce onto the golden edge.',
  },
};

const ACTIVE_STANDARD_IDS: BlessingId[] = [
  'tymora_wild_reroll',
  'beshaba_loaded_dice',
  'oghma_forbidden_grimoire',
  'talona_virulent_plague',
  'kossuth_pyrebrand',
  'umberlee_crashing_tide',
  'myrkul_death_harvest',
  'mask_shadow_twin',
  'helm_bastion_tether',
  'tempus_bloodrush',
  'mystra_spell_echo',
  'lathander_dawn_rebirth',
  'selune_silver_eclipse',
  'tyr_scales_of_justice',
  'sune_rapturous_aura',
  'silvanus_living_roots',
  'gond_clockwork_arsenal',
  'kelemvor_fated_verdict',
  'moradin_anvil_heart',
  'corellon_blade_dance',
  'waukeen_gilded_tide',
  'bahamut_platinum_breath',
  'deneir_living_glyph',
  'eilistraee_moonlit_sword',
  'chauntea_golden_harvest',
  'amaunator_solar_noon',
  'mielikki_forest_pack',
];

const DAMAGE_SYNERGY_IDS: BlessingId[] = [
  'azuth_arcane_bounty',
  'akadi_first_thunder',
  'red_knight_arterial_combo',
  'shevarash_pinning_volley',
  'clangeddin_concussive_echo',
  'imix_pyre_cascade',
  'levistus_glacial_echo',
  'valkur_arc_conduit',
  'ghaunadaur_corrosive_melt',
  'moander_venom_catalyst',
  'jergal_soul_ledger',
  'pelor_solar_prism',
  'savras_mind_fracture',
];

const ACTIVE_SACRIFICIAL_IDS: BlessingId[] = [
  'bhaal_crimson_tithe',
  'loviatar_agony_pact',
  'vecna_severed_eye',
  'asmodeus_infernal_ledger',
  'ilmater_martyrdom',
  'cyric_fractured_mind',
  'ao_mortal_avatar',
  'shar_empty_veil',
  'bane_iron_tyranny',
  'talos_cataclysm_oath',
  'tharizdun_entropic_rift',
  'tiamat_five_heads',
  'lolth_web_of_betrayal',
  'gruumsh_one_eyed_fury',
  'auril_frostmaiden_rime',
];

export const DAMAGE_SYNERGY_BOONS: BlessingDef[] = DAMAGE_SYNERGY_IDS.map((id) => BLESSINGS[id]);
export const DAMAGE_TYPE_BOON_MAP: Record<DamageType, BlessingId> = {
  slashing: 'red_knight_arterial_combo',
  piercing: 'shevarash_pinning_volley',
  bludgeoning: 'clangeddin_concussive_echo',
  fire: 'imix_pyre_cascade',
  cold: 'levistus_glacial_echo',
  lightning: 'valkur_arc_conduit',
  acid: 'ghaunadaur_corrosive_melt',
  poison: 'moander_venom_catalyst',
  necrotic: 'jergal_soul_ledger',
  radiant: 'pelor_solar_prism',
  psychic: 'savras_mind_fracture',
  force: 'azuth_arcane_bounty',
  thunder: 'akadi_first_thunder',
};
export const CLASSIC_STANDARD_BOONS: BlessingDef[] = ACTIVE_STANDARD_IDS.map((id) => BLESSINGS[id]);
export const STANDARD_BOONS: BlessingDef[] = [...CLASSIC_STANDARD_BOONS, ...DAMAGE_SYNERGY_BOONS];
export const SACRIFICIAL_PACTS: BlessingDef[] = ACTIVE_SACRIFICIAL_IDS.map((id) => BLESSINGS[id]);
export const BLESSING_LIST: BlessingDef[] = [...STANDARD_BOONS, ...SACRIFICIAL_PACTS];

function shuffleWithRng<T>(items: T[], rng: RngLike): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.chance() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Drafts `count` Boons (default 3) guaranteeing at least 1 Classic Godly Boon,
 * at least 1 Damage-Type Synergy Engine Boon, and at least 1 Sacrificial Dark-God Pact
 * whenever available!
 */
export function pickBlessingChoices(
  rng: RngLike,
  owned: BlessingId[],
  count = 3,
): BlessingDef[] {
  const classicPool = shuffleWithRng(
    CLASSIC_STANDARD_BOONS.filter((b) => !owned.includes(b.id)),
    rng,
  );
  const synergyPool = shuffleWithRng(
    DAMAGE_SYNERGY_BOONS.filter((b) => !owned.includes(b.id)),
    rng,
  );
  const darkPool = shuffleWithRng(
    SACRIFICIAL_PACTS.filter((b) => !owned.includes(b.id)),
    rng,
  );

  const chosen: BlessingDef[] = [];
  if (synergyPool.length > 0 && chosen.length < count) {
    chosen.push(synergyPool.shift()!);
  }
  if (classicPool.length > 0 && chosen.length < count) {
    chosen.push(classicPool.shift()!);
  }
  if (darkPool.length > 0 && chosen.length < count) {
    chosen.push(darkPool.shift()!);
  }

  const remainder = shuffleWithRng([...classicPool, ...synergyPool, ...darkPool], rng);
  while (chosen.length < count && remainder.length > 0) {
    chosen.push(remainder.shift()!);
  }
  return shuffleWithRng(chosen, rng);
}

/**
 * Post-Boss Patron Continuity: returns 3 Patron Ascension Blessings exclusively from the
 * player's chosen Patron (thematic escalations of their God's domain or Dark-God Sacrificial Pact).
 */
export function pickPatronAscensionChoices(
  rng: RngLike,
  patronId: PatronId,
  owned: BlessingId[],
): BlessingDef[] {
  const profile = PATRON_PROFILES[patronId] ?? PATRON_PROFILES.tymora;
  const isDark = profile.sacrificial;

  const baseCandidates: BlessingId[] = isDark
    ? ['asc_pact_overload', 'asc_pact_dominion', 'asc_pact_treasury', 'asc_domain_champion']
    : ['asc_domain_wrath', 'asc_domain_aegis', 'asc_domain_relic', 'asc_domain_champion'];

  const unseen = baseCandidates.filter((id) => !owned.includes(id));
  const poolIds = unseen.length >= 3 ? unseen : baseCandidates;
  const pickedIds = shuffleWithRng(poolIds, rng).slice(0, 3);

  return pickedIds.map((id) => {
    const base = BLESSINGS[id];
    let thematicName = base.name;
    if (id === 'asc_domain_wrath' || id === 'asc_pact_overload') {
      thematicName = profile.ascensionFlavor.wrathName;
    } else if (id === 'asc_domain_aegis' || id === 'asc_pact_dominion') {
      thematicName = profile.ascensionFlavor.aegisName;
    } else if (id === 'asc_domain_relic' || id === 'asc_pact_treasury') {
      thematicName = profile.ascensionFlavor.relicName;
    } else if (id === 'asc_domain_champion') {
      thematicName = profile.ascensionFlavor.championName;
    }
    return {
      ...base,
      patronId: profile.id,
      name: thematicName,
      patron: profile.name,
      domain: `${profile.domain} · ASCENSION`,
      sigil: profile.sigil,
      accent: profile.accent,
      lore: profile.ascensionFlavor.lore,
    };
  });
}

/**
 * Static Act II and Act III Boon choices (always the same 3 Act-tier boons
 * regardless of starting patron or blessing). Paired in BlessingScreen with
 * a 4th option to pivot/reroll the player's starting build-defining boon.
 */
export function getStaticActBoons(act: 1 | 2 | 3): BlessingDef[] {
  if (act === 2) {
    return [
      {
        ...BLESSINGS.asc_domain_wrath,
        name: 'Act II · Vanguard of Wrath',
        patron: 'Borderlands Sanctum · Act II Boon',
        domain: 'ACT II · OFFENSE',
        sigil: '⚔',
        accent: '#f97316',
        sacrificial: false,
        isAscension: true,
        lore: 'Static Act II blessing forged for warbands breaching the mid-campaign.',
      },
      {
        ...BLESSINGS.asc_domain_aegis,
        name: 'Act II · Bastion of Endurance',
        patron: 'Borderlands Sanctum · Act II Boon',
        domain: 'ACT II · DEFENSE',
        sigil: '⛨',
        accent: '#38bdf8',
        sacrificial: false,
        isAscension: true,
        lore: 'Static Act II blessing tempering every adventurer for sustained dungeon delves.',
      },
      {
        ...BLESSINGS.asc_domain_relic,
        name: 'Act II · Reliquary of Spoils',
        patron: 'Borderlands Sanctum · Act II Boon',
        domain: 'ACT II · TREASURY',
        sigil: '✦',
        accent: '#fbbf24',
        sacrificial: false,
        isAscension: true,
        lore: 'Static Act II blessing unlocking rare arms and warband coffers.',
      },
    ];
  }

  return [
    {
      ...BLESSINGS.asc_domain_champion,
      name: 'Act III · Crown of the Champion',
      patron: 'Citadel Sanctum · Act III Boon',
      domain: 'ACT III · ASCENSION',
      sigil: '👑',
      accent: '#eab308',
      sacrificial: false,
      isAscension: true,
      lore: 'Static Act III blessing crowning your party for the Obsidian Citadel assault.',
    },
    {
      ...BLESSINGS.asc_pact_dominion,
      name: 'Act III · Iron Dominion',
      patron: 'Citadel Sanctum · Act III Boon',
      domain: 'ACT III · DOMINION',
      sigil: '⛨',
      accent: '#c084fc',
      sacrificial: true,
      isAscension: true,
      lore: 'Static Act III pact trading flesh for unbreakable steel and lethal momentum.',
    },
    {
      ...BLESSINGS.asc_pact_overload,
      name: 'Act III · Cataclysm Overload',
      patron: 'Citadel Sanctum · Act III Boon',
      domain: 'ACT III · CATACLYSM',
      sigil: '🔥',
      accent: '#f43f5e',
      sacrificial: true,
      isAscension: true,
      lore: 'Static Act III pact unleashing overwhelming destructive power against the final boss.',
    },
  ];
}

