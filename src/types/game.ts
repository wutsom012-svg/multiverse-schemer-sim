export type WorldId = 'xianxia' | 'magic' | 'modern' | 'apocalypse';

export type Rarity = 'white' | 'blue' | 'purple' | 'gold';

export type StatKey = 'wit' | 'rhetoric' | 'power' | 'wealth' | 'luck';

export interface Stats {
  wit: number;      // ปัญญา/เล่ห์เหลี่ยม
  rhetoric: number; // วาทศิลป์
  power: number;    // พลัง
  wealth: number;   // ทรัพย์สมบัติ
  luck: number;     // วาสนา
}

export type TalentEffectTag =
  | 'rhetoric_boost'
  | 'wealth_skimmer'
  | 'escape_artist'
  | 'relic_magnet'
  | 'chaos_profiteer'
  | 'foreign_bluff'
  | 'low_profile'
  | 'fast_ascend'
  | 'double_dealer'
  | 'iron_nerves';

export interface Talent {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  statBonus: Partial<Stats>;
  effectTag?: TalentEffectTag;
  icon: string;
}

export interface Relic {
  id: string;
  name: string;
  worldId: WorldId;
  rarity: Rarity;
  description: string;
  bluffHint: string;
  statBonus: Partial<Stats>;
  tags: string[];
  icon: string;
}

export interface Faction {
  id: string;
  name: string;
  shortName: string;
  archetype: string;
  description: string;
  x: number; // 0..1 relative map coordinate
  y: number; // 0..1 relative map coordinate
  color: string;
  icon: string;
}

export interface WorldTheme {
  accent: string;
  accentSoft: string;
  secondary: string;
  bgDeep: string;
  bgSurface: string;
  canvasBgTop: string;
  canvasBgBottom: string;
  canvasGrid: string;
  canvasGlow: string;
  badgeText: string;
}

export interface WorldConfig {
  id: WorldId;
  name: string;
  subtitle: string;
  tagline: string;
  currencyName: string;
  powerUnit: string;
  ranks: [string, string, string, string, string, string, string];
  factions: [Faction, Faction, Faction, Faction, Faction];
  relics: [Relic, Relic, Relic, Relic, Relic, Relic];
  theme: WorldTheme;
}

export type SchemerActionId =
  | 'sow_rumors'
  | 'infiltrate_vault'
  | 'rig_market'
  | 'plan_escape'
  | 'flex_foreign_relic';

export interface SchemerActionDef {
  id: SchemerActionId;
  name: string;
  shortName: string;
  description: string;
  cooldown: number;
  icon: string;
  requiresForeignRelic?: boolean;
}

export interface EventChoiceOutcome {
  narrative: string;
  statDelta?: Partial<Stats>;
  heatDelta?: number;
  escapeDelta?: number;
  factionRepDelta?: Record<string, number>;
  grantRelicId?: string;
  grantRandomWorldRelic?: boolean;
  rankUp?: boolean;
  fatalIfUnprepared?: boolean;
}

export interface EventChoice {
  id: string;
  label: string;
  tacticTag: string;
  checkStat?: StatKey;
  checkDifficulty?: number;
  requiresRelicWorld?: WorldId;
  success: EventChoiceOutcome;
  failure?: EventChoiceOutcome;
}

export interface GameEvent {
  id: string;
  worldId: WorldId | 'crossworld';
  targetWorlds?: WorldId[];
  requiredForeignWorld?: WorldId;
  minRank?: number;
  maxRank?: number;
  factionId?: string;
  title: string;
  narrative: string;
  choices: [EventChoice, EventChoice, EventChoice];
}

export interface TimelineEntry {
  id: string;
  year: number;
  age: number;
  title: string;
  detail: string;
  kind: 'event' | 'action' | 'rank' | 'relic' | 'crossworld' | 'ending';
  worldId: WorldId;
  statSummary?: string;
}

export type RunEndingType =
  | 'multiverse_tycoon'
  | 'shadow_sovereign'
  | 'golden_escape'
  | 'backfired_scheme'
  | 'old_age_retire';

export interface PastLifeSummary {
  id: string;
  lifeNumber: number;
  worldId: WorldId;
  worldName: string;
  yearsLived: number;
  finalRank: number;
  finalRankName: string;
  endingType: RunEndingType;
  endingTitle: string;
  finalStats: Stats;
  relicsFound: string[];
  relicsKept: string[];
  talentsUsed: string[];
  crossWorldScams: number;
  timestamp: number;
}

export interface SoulVaultState {
  relics: string[];
  pastLives: PastLifeSummary[];
  totalLives: number;
}

export interface MapPulse {
  id: string;
  type: 'clash' | 'loot' | 'bluff' | 'escape' | 'move' | 'rankup';
  fromFactionId?: string;
  toFactionId: string;
  label: string;
  createdAt: number;
}

export type SimSpeed = 0 | 1 | 3;

export interface GameState {
  worldId: WorldId;
  year: number;
  age: number;
  maxAge: number;
  rank: number; // 1..7
  stats: Stats;
  heat: number;         // 0..100 ค่าความสงสัย/หมายหัว
  escapePrep: number;   // 0..100 แผนทางหนีทีไล่
  selectedTalents: Talent[];
  equippedRelicIds: string[]; // up to 2 brought from Soul Vault
  acquiredRelicIds: string[]; // earned during this run (candidates to save)
  factionRep: Record<string, number>; // -100..100
  activeFactionId: string;
  seenEventIds: string[];
  pendingEvent: GameEvent | null;
  actionCooldowns: Record<SchemerActionId, number>;
  actionUsedThisYear: boolean;
  timeline: TimelineEntry[];
  crossWorldScams: number;
  isEnded: boolean;
  endingType: RunEndingType | null;
  endingTitle: string;
  endingSummary: string;
  lastPulse: MapPulse | null;
}
