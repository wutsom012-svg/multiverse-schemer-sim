import { CROSSWORLD_EVENTS, WORLD_EVENTS } from '../data/events';
import { RELIC_BY_ID, SCHEMER_ACTIONS, STAT_META, WORLDS } from '../data/worlds';
import type {
  EventChoice,
  EventChoiceOutcome,
  GameEvent,
  GameState,
  MapPulse,
  PastLifeSummary,
  Relic,
  RunEndingType,
  SchemerActionId,
  StatKey,
  Stats,
  Talent,
  TalentEffectTag,
  TimelineEntry,
  WorldId,
} from '../types/game';
import { MAX_EQUIP_PER_RUN } from './vault';

export interface StartLifeParams {
  worldId: WorldId;
  selectedTalents: Talent[];
  equippedRelicIds?: string[];
  rng?: () => number;
}

const RANK_THRESHOLDS = [0, 42, 74, 112, 156, 208, 268];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function makeId(prefix: string, year: number, rng: () => number): string {
  return `${prefix}_${year}_${Math.floor(rng() * 1_000_000)}`;
}

function hasTalentTag(state: Pick<GameState, 'selectedTalents'>, tag: TalentEffectTag): boolean {
  return state.selectedTalents.some((t) => t.effectTag === tag);
}

function applyStatDelta(stats: Stats, delta?: Partial<Stats>): Stats {
  if (!delta) return { ...stats };
  return {
    wit: Math.max(1, Math.round(stats.wit + (delta.wit ?? 0))),
    rhetoric: Math.max(1, Math.round(stats.rhetoric + (delta.rhetoric ?? 0))),
    power: Math.max(1, Math.round(stats.power + (delta.power ?? 0))),
    wealth: Math.max(0, Math.round(stats.wealth + (delta.wealth ?? 0))),
    luck: Math.max(1, Math.round(stats.luck + (delta.luck ?? 0))),
  };
}

function formatStatDelta(delta?: Partial<Stats>, heatDelta?: number, escapeDelta?: number): string {
  const parts: string[] = [];
  if (delta) {
    (Object.keys(delta) as StatKey[]).forEach((k) => {
      const v = delta[k];
      if (v && v !== 0) {
        parts.push(`${STAT_META[k].short} ${v > 0 ? `+${v}` : v}`);
      }
    });
  }
  if (heatDelta && heatDelta !== 0) {
    parts.push(`หมายหัว ${heatDelta > 0 ? `+${heatDelta}` : heatDelta}`);
  }
  if (escapeDelta && escapeDelta !== 0) {
    parts.push(`ทางหนี ${escapeDelta > 0 ? `+${escapeDelta}` : escapeDelta}`);
  }
  return parts.join(' • ');
}

export function getAllActiveRelics(state: GameState): Relic[] {
  const ids = Array.from(new Set([...state.equippedRelicIds, ...state.acquiredRelicIds]));
  return ids.map((id) => RELIC_BY_ID[id]).filter((r): r is Relic => Boolean(r));
}

export function getForeignRelics(state: GameState): Relic[] {
  return getAllActiveRelics(state).filter((r) => r.worldId !== state.worldId);
}

export function getUnownedWorldRelics(state: GameState): Relic[] {
  const owned = new Set([...state.equippedRelicIds, ...state.acquiredRelicIds]);
  return WORLDS[state.worldId].relics.filter((r) => !owned.has(r.id));
}

export function getRankName(worldId: WorldId, rank: number): string {
  const world = WORLDS[worldId];
  return world.ranks[clamp(rank, 1, 7) - 1];
}

export function calculateTargetRank(stats: Stats, fastAscend: boolean): number {
  const score =
    stats.power * 1.15 +
    stats.wit * 0.55 +
    stats.rhetoric * 0.35 +
    stats.wealth * 0.25 +
    (fastAscend ? 14 : 0);
  let rank = 1;
  for (let i = 1; i < RANK_THRESHOLDS.length; i++) {
    if (score >= RANK_THRESHOLDS[i]) {
      rank = i + 1;
    }
  }
  return clamp(rank, 1, 7);
}

export function createNewLife(params: StartLifeParams): GameState {
  const rng = params.rng ?? Math.random;
  const world = WORLDS[params.worldId];
  const equippedRelicIds = Array.from(new Set(params.equippedRelicIds ?? []))
    .filter((id) => Boolean(RELIC_BY_ID[id]))
    .slice(0, MAX_EQUIP_PER_RUN);

  let stats: Stats = {
    wit: 16,
    rhetoric: 16,
    power: 12,
    wealth: 14,
    luck: 14,
  };

  for (const talent of params.selectedTalents) {
    stats = applyStatDelta(stats, talent.statBonus);
  }
  for (const relicId of equippedRelicIds) {
    const relic = RELIC_BY_ID[relicId];
    if (relic) {
      stats = applyStatDelta(stats, relic.statBonus);
    }
  }

  let escapePrep = 24;
  if (params.selectedTalents.some((t) => t.effectTag === 'escape_artist')) {
    escapePrep += 18;
  }
  for (const relicId of equippedRelicIds) {
    const relic = RELIC_BY_ID[relicId];
    if (relic && (relic.tags.includes('escape') || relic.tags.includes('stealth'))) {
      escapePrep += 12;
    }
  }

  const factionRep: Record<string, number> = {};
  for (const faction of world.factions) {
    factionRep[faction.id] = 0;
  }

  const foreignRelics = equippedRelicIds
    .map((id) => RELIC_BY_ID[id])
    .filter((r): r is Relic => Boolean(r) && r.worldId !== params.worldId);

  const introDetail =
    foreignRelics.length > 0
      ? `เจ้าลืมตาขึ้นใน${world.name} พร้อมลักลอบพกสมบัติต่างมิติติดตัวมา (${foreignRelics
          .map((r) => r.name)
          .join(', ')}) ดวงตาเปล่งประกายเจ้าเล่ห์ — ถึงเวลากวาดสมบัติและปั่นหัวเจ้าถิ่นแล้ว!`
      : `เจ้าลืมตาขึ้นใน${world.name} ไม่มีพวกพ้อง ไม่มีน้ำตา มีเพียงสมองอันแหลมคม ลิ้นชุบน้ำผึ้ง และเป้าหมายเดียว: ตักตวงทุกอย่างให้ตัวเอง!`;

  const startRank = calculateTargetRank(
    stats,
    params.selectedTalents.some((t) => t.effectTag === 'fast_ascend')
  );

  return {
    worldId: params.worldId,
    year: 0,
    age: 18,
    maxAge: 42 + (startRank - 1) * 2,
    rank: startRank,
    stats,
    heat: 4,
    escapePrep: clamp(escapePrep, 0, 100),
    selectedTalents: [...params.selectedTalents],
    equippedRelicIds,
    acquiredRelicIds: [],
    factionRep,
    activeFactionId: world.factions[0].id,
    seenEventIds: [],
    pendingEvent: null,
    actionCooldowns: {
      sow_rumors: 0,
      infiltrate_vault: 0,
      rig_market: 0,
      plan_escape: 0,
      flex_foreign_relic: 0,
    },
    actionUsedThisYear: false,
    timeline: [
      {
        id: makeId('init', 0, rng),
        year: 0,
        age: 18,
        title: `จุติใหม่สู่${world.name}`,
        detail: introDetail,
        kind: foreignRelics.length > 0 ? 'crossworld' : 'event',
        worldId: params.worldId,
      },
    ],
    crossWorldScams: 0,
    isEnded: false,
    endingType: null,
    endingTitle: '',
    endingSummary: '',
    lastPulse: {
      id: makeId('pulse', 0, rng),
      type: 'move',
      toFactionId: world.factions[0].id,
      label: `เข้าสู่${world.name}`,
      createdAt: Date.now(),
    },
  };
}

export function getEligibleCrossWorldEvents(state: GameState): GameEvent[] {
  const foreignRelics = getForeignRelics(state);
  if (foreignRelics.length === 0) return [];
  const foreignWorlds = new Set(foreignRelics.map((r) => r.worldId));

  return CROSSWORLD_EVENTS.filter((ev) => {
    if (state.seenEventIds.includes(ev.id)) return false;
    if (ev.targetWorlds && !ev.targetWorlds.includes(state.worldId)) return false;
    if (ev.requiredForeignWorld && !foreignWorlds.has(ev.requiredForeignWorld)) return false;
    return true;
  });
}

function finalizeRun(
  state: GameState,
  endingType: RunEndingType,
  rng: () => number
): GameState {
  const world = WORLDS[state.worldId];
  const rankName = getRankName(state.worldId, state.rank);

  const endingMap: Record<RunEndingType, { title: string; summary: string }> = {
    multiverse_tycoon: {
      title: 'เจ้าสัวเงาผู้กวาดคลังทั้งภพ',
      summary: `เจ้าสูบทรัพย์สมบัติและผลประโยชน์จากทั้งห้าขั้วอำนาจใน${world.name}จนแทบหมดคลัง ในระดับ "${rankName}" ก่อนสลับตัวตนลอยตัวออกจากโลกนี้พร้อมสมบัติล้นมืออย่างน่าอิจฉา`,
    },
    shadow_sovereign: {
      title: 'ราชันหลังม่านเหนือห้าขั้วอำนาจ',
      summary: `ไม่มีใครกล้าต่อกรกับเล่ห์เหลี่ยมและพลังระดับ "${rankName}" ของเจ้า เจ้าชักใยทั้ง${world.name}อยู่หลังฉากอย่างสง่างามและพร้อมเปิดประตูข้ามสู่ภพถัดไป`,
    },
    golden_escape: {
      title: 'สลัดคราบหอบสมบัติหนีอย่างเหนือชั้น',
      summary: `เจ้าประเมินความเสี่ยงขาดกระจุย ทิ้งแพะรับบาปไว้เบื้องหลังแล้วหอบสมบัติที่ปล้นมาได้เผ่นออกจาก${world.name}ก่อนใครจะทันตั้งตัว สมกับคติ "รักตัวกลัวตาย รวยไว้ก่อน"`,
    },
    backfired_scheme: {
      title: 'แผนแตกกลางวงล้อม — คลังวิญญาณกู้คืน',
      summary: `ค่าหมายหัวพุ่งทะลุเพดานจนห้าขั้วอำนาจร่วมมือกันปิดล้อม แม้ร่างนี้จะจบลงกลางกองเพลิง แต่คลังวิญญาณของเจ้าก็ยังดึงสมบัติล้ำค่าติดวิญญาณข้ามไปล้างแค้นในภพหน้าได้`,
    },
    old_age_retire: {
      title: 'วางมืออย่างผู้ชนะแห่งยุค',
      summary: `ตลอดชีวิตใน${world.name} เจ้าใช้ปัญญาและวาทศิลป์เอาตัวรอดจากทุกวิกฤตจนบรรลุระดับ "${rankName}" จากไปอย่างสุขสบายพร้อมคลังสมบัติที่คู่ควรแก่การพกข้ามมิติ`,
    },
  };

  const info = endingMap[endingType];
  const entry: TimelineEntry = {
    id: makeId('end', state.year, rng),
    year: state.year,
    age: state.age,
    title: `ปิดฉากภพนี้: ${info.title}`,
    detail: info.summary,
    kind: 'ending',
    worldId: state.worldId,
  };

  return {
    ...state,
    pendingEvent: null,
    isEnded: true,
    endingType,
    endingTitle: info.title,
    endingSummary: info.summary,
    timeline: [entry, ...state.timeline].slice(0, 80),
  };
}

function checkAutoEnding(state: GameState, rng: () => number): GameState {
  if (state.isEnded) return state;

  if (state.heat >= 100) {
    if (state.escapePrep >= 55 || state.stats.wit + state.stats.luck >= 150) {
      return finalizeRun(state, 'golden_escape', rng);
    }
    return finalizeRun(state, 'backfired_scheme', rng);
  }

  if (state.rank >= 7 && state.year >= 16) {
    const ending: RunEndingType =
      state.stats.wealth >= state.stats.wit + state.stats.power + state.stats.rhetoric * 0.4
        ? 'multiverse_tycoon'
        : 'shadow_sovereign';
    return finalizeRun(state, ending, rng);
  }

  if (state.age >= state.maxAge) {
    if (state.stats.wealth >= state.stats.wit + state.stats.power + 60) {
      return finalizeRun(state, 'multiverse_tycoon', rng);
    }
    if (state.rank >= 6 || state.stats.wit >= 115) {
      return finalizeRun(state, 'shadow_sovereign', rng);
    }
    return finalizeRun(state, 'old_age_retire', rng);
  }

  return state;
}

export function triggerGoldenEscape(state: GameState, rng: () => number = Math.random): GameState {
  if (state.isEnded) return state;
  return finalizeRun(state, 'golden_escape', rng);
}

function pickNextEvent(state: GameState, rng: () => number): GameEvent {
  const crossPool = getEligibleCrossWorldEvents(state);
  const foreignBonusChance = hasTalentTag(state, 'foreign_bluff') ? 0.48 : 0.36;
  const forceFirstCrossWorld =
    crossPool.length > 0 && state.crossWorldScams === 0 && state.year >= 2;

  if (crossPool.length > 0 && (forceFirstCrossWorld || rng() < foreignBonusChance)) {
    const idx = Math.floor(rng() * crossPool.length);
    return crossPool[idx];
  }

  const worldPool = WORLD_EVENTS[state.worldId];
  const unseen = worldPool.filter((ev) => !state.seenEventIds.includes(ev.id));
  const pool = unseen.length > 0 ? unseen : worldPool;

  // Prefer earlier-tier events in the first few years, later events as rank grows
  const progressRatio = clamp((state.year - 1) / 18, 0, 1);
  const centerIdx = Math.floor(progressRatio * (pool.length - 1));
  const windowSize = Math.max(4, Math.floor(pool.length * 0.45));
  const start = clamp(centerIdx - Math.floor(windowSize / 2), 0, Math.max(0, pool.length - windowSize));
  const slice = pool.slice(start, start + windowSize);
  const candidates = slice.length > 0 ? slice : pool;
  return candidates[Math.floor(rng() * candidates.length)];
}

export function advanceYear(state: GameState, rng: () => number = Math.random): GameState {
  if (state.isEnded || state.pendingEvent) return state;

  const world = WORLDS[state.worldId];
  const nextYear = state.year + 1;
  const nextAge = state.age + 1;

  const nextCooldowns: Record<SchemerActionId, number> = {
    sow_rumors: Math.max(0, state.actionCooldowns.sow_rumors - 1),
    infiltrate_vault: Math.max(0, state.actionCooldowns.infiltrate_vault - 1),
    rig_market: Math.max(0, state.actionCooldowns.rig_market - 1),
    plan_escape: Math.max(0, state.actionCooldowns.plan_escape - 1),
    flex_foreign_relic: Math.max(0, state.actionCooldowns.flex_foreign_relic - 1),
  };

  let stats = { ...state.stats };
  let heat = state.heat;
  let escapePrep = state.escapePrep;

  // Passive schemer growth each year
  stats.wit += 1;
  if (hasTalentTag(state, 'wealth_skimmer')) stats.wealth += 2;
  if (hasTalentTag(state, 'fast_ascend')) stats.power += 2;
  if (hasTalentTag(state, 'escape_artist')) escapePrep = clamp(escapePrep + 3, 0, 100);
  if (hasTalentTag(state, 'low_profile')) heat = clamp(heat - 2, 0, 100);

  let nextState: GameState = {
    ...state,
    year: nextYear,
    age: nextAge,
    stats,
    heat,
    escapePrep,
    actionCooldowns: nextCooldowns,
    actionUsedThisYear: false,
  };

  // Check passive rank up
  const targetRank = calculateTargetRank(stats, hasTalentTag(nextState, 'fast_ascend'));
  if (targetRank > nextState.rank) {
    const newRank = targetRank;
    const rankName = getRankName(nextState.worldId, newRank);
    nextState = {
      ...nextState,
      rank: newRank,
      maxAge: nextState.maxAge + (newRank - nextState.rank) * 2,
      timeline: [
        {
          id: makeId('rank', nextYear, rng),
          year: nextYear,
          age: nextAge,
          title: `ทะลวงสู่ระดับ ${newRank}: ${rankName}`,
          detail: `พลังและบารมีของเจ้าก้าวข้ามขีดจำกัดเดิม บรรลุขั้น "${rankName}" แห่ง${world.name}`,
          kind: 'rank' as const,
          worldId: nextState.worldId,
        },
        ...nextState.timeline,
      ].slice(0, 80),
      lastPulse: {
        id: makeId('pulse', nextYear, rng),
        type: 'rankup',
        toFactionId: nextState.activeFactionId,
        label: `เลื่อนขั้น: ${rankName}`,
        createdAt: Date.now(),
      },
    };
  }

  nextState = checkAutoEnding(nextState, rng);
  if (nextState.isEnded) return nextState;

  const event = pickNextEvent(nextState, rng);
  const factionId =
    event.factionId ?? world.factions[Math.floor(rng() * world.factions.length)].id;

  return {
    ...nextState,
    activeFactionId: factionId,
    pendingEvent: event,
    lastPulse: {
      id: makeId('pulse', nextYear, rng),
      type: event.worldId === 'crossworld' ? 'bluff' : 'move',
      fromFactionId: nextState.activeFactionId,
      toFactionId: factionId,
      label: event.title,
      createdAt: Date.now(),
    },
  };
}

export function getChoiceSuccessChance(state: GameState, choice: EventChoice): number {
  if (!choice.checkStat || !choice.checkDifficulty) return 100;
  let score = state.stats[choice.checkStat] + state.stats.luck * 0.28 + state.rank * 2.5;

  if (choice.checkStat === 'rhetoric' && hasTalentTag(state, 'rhetoric_boost')) score += 10;
  if (choice.checkStat === 'wit' && hasTalentTag(state, 'chaos_profiteer')) score += 6;
  if (hasTalentTag(state, 'iron_nerves')) score += 4;
  if (state.pendingEvent?.worldId === 'crossworld' && hasTalentTag(state, 'foreign_bluff')) {
    score += 12;
  }

  const diff = score - choice.checkDifficulty;
  return clamp(Math.round(58 + diff * 2.1), 15, 96);
}

function grantRelicHelper(
  state: GameState,
  relicId: string,
  rng: () => number
): { state: GameState; grantedRelic: Relic | null } {
  const relic = RELIC_BY_ID[relicId];
  if (!relic) return { state, grantedRelic: null };
  if (state.acquiredRelicIds.includes(relicId) || state.equippedRelicIds.includes(relicId)) {
    // Already owned — convert to bonus wealth!
    return {
      state: {
        ...state,
        stats: applyStatDelta(state.stats, { wealth: 12 }),
      },
      grantedRelic: null,
    };
  }

  const updatedStats = applyStatDelta(state.stats, relic.statBonus);
  const entry: TimelineEntry = {
    id: makeId('relic', state.year, rng),
    year: state.year,
    age: state.age,
    title: `กวาดสมบัติ: ${relic.name}`,
    detail: `${relic.description} (สามารถเลือกเก็บเข้าคลังวิญญาณตอนจบภพเพื่อนำไปหลอกใช้ในโลกอื่นได้)`,
    kind: 'relic',
    worldId: state.worldId,
    statSummary: formatStatDelta(relic.statBonus),
  };

  return {
    state: {
      ...state,
      stats: updatedStats,
      acquiredRelicIds: [...state.acquiredRelicIds, relicId],
      timeline: [entry, ...state.timeline].slice(0, 80),
    },
    grantedRelic: relic,
  };
}

export function resolveEventChoice(
  state: GameState,
  choiceId: string,
  rng: () => number = Math.random
): { state: GameState; succeeded: boolean; outcome: EventChoiceOutcome; grantedRelic: Relic | null } {
  if (!state.pendingEvent || state.isEnded) {
    throw new Error('No pending event to resolve');
  }

  const event = state.pendingEvent;
  const choice = event.choices.find((c) => c.id === choiceId) ?? event.choices[0];

  const chance = getChoiceSuccessChance(state, choice);
  const roll = rng() * 100;
  const succeeded = !choice.failure || roll < chance;
  const outcome = succeeded ? choice.success : choice.failure!;

  let nextStats = applyStatDelta(state.stats, outcome.statDelta);
  if (succeeded && outcome.statDelta?.wealth && outcome.statDelta.wealth > 0) {
    if (hasTalentTag(state, 'wealth_skimmer')) {
      nextStats = applyStatDelta(nextStats, {
        wealth: Math.ceil(outcome.statDelta.wealth * 0.25),
      });
    }
  }
  if (succeeded && event.worldId === 'crossworld' && hasTalentTag(state, 'foreign_bluff')) {
    nextStats = applyStatDelta(nextStats, { wealth: 8, rhetoric: 3 });
  }

  let heatDelta = outcome.heatDelta ?? 0;
  if (heatDelta > 0 && hasTalentTag(state, 'double_dealer')) {
    heatDelta = Math.max(1, Math.floor(heatDelta * 0.7));
  }
  const nextHeat = clamp(state.heat + heatDelta, 0, 100);
  const nextEscape = clamp(state.escapePrep + (outcome.escapeDelta ?? 0), 0, 100);

  const nextFactionRep = { ...state.factionRep };
  if (outcome.factionRepDelta) {
    for (const [fId, delta] of Object.entries(outcome.factionRepDelta)) {
      if (fId in nextFactionRep) {
        nextFactionRep[fId] = clamp(nextFactionRep[fId] + delta, -100, 100);
      }
    }
  }

  const entry: TimelineEntry = {
    id: makeId('ev', state.year, rng),
    year: state.year,
    age: state.age,
    title: `${event.title} — [${choice.tacticTag}${succeeded ? '' : ' • พลาดเป้า'}]`,
    detail: outcome.narrative,
    kind: event.worldId === 'crossworld' ? 'crossworld' : 'event',
    worldId: state.worldId,
    statSummary: formatStatDelta(outcome.statDelta, heatDelta, outcome.escapeDelta),
  };

  let nextState: GameState = {
    ...state,
    stats: nextStats,
    heat: nextHeat,
    escapePrep: nextEscape,
    factionRep: nextFactionRep,
    seenEventIds: state.seenEventIds.includes(event.id)
      ? state.seenEventIds
      : [...state.seenEventIds, event.id],
    pendingEvent: null,
    crossWorldScams:
      event.worldId === 'crossworld' && succeeded
        ? state.crossWorldScams + 1
        : state.crossWorldScams,
    timeline: [entry, ...state.timeline].slice(0, 80),
  };

  let grantedRelic: Relic | null = null;
  if (outcome.grantRelicId) {
    const res = grantRelicHelper(nextState, outcome.grantRelicId, rng);
    nextState = res.state;
    grantedRelic = res.grantedRelic;
  } else if (outcome.grantRandomWorldRelic) {
    const unowned = getUnownedWorldRelics(nextState);
    if (unowned.length > 0) {
      const pick = unowned[Math.floor(rng() * unowned.length)];
      const res = grantRelicHelper(nextState, pick.id, rng);
      nextState = res.state;
      grantedRelic = res.grantedRelic;
    } else {
      nextState = {
        ...nextState,
        stats: applyStatDelta(nextState.stats, { wealth: 15 }),
      };
    }
  } else if (
    succeeded &&
    hasTalentTag(nextState, 'relic_magnet') &&
    rng() < 0.14
  ) {
    const unowned = getUnownedWorldRelics(nextState);
    if (unowned.length > 0) {
      const pick = unowned[Math.floor(rng() * unowned.length)];
      const res = grantRelicHelper(nextState, pick.id, rng);
      nextState = res.state;
      grantedRelic = res.grantedRelic;
    }
  }

  // Handle rank up from outcome or stats
  let nextRank = nextState.rank;
  if (outcome.rankUp && nextRank < 7) {
    nextRank += 1;
  }
  const statRank = calculateTargetRank(nextState.stats, hasTalentTag(nextState, 'fast_ascend'));
  if (statRank > nextRank) {
    nextRank = statRank;
  }
  if (nextRank > nextState.rank) {
    const rankName = getRankName(nextState.worldId, nextRank);
    nextState = {
      ...nextState,
      rank: nextRank,
      maxAge: nextState.maxAge + (nextRank - nextState.rank) * 2,
      timeline: [
        {
          id: makeId('rank', nextState.year, rng),
          year: nextState.year,
          age: nextState.age,
          title: `ทะลวงสู่ระดับ ${nextRank}: ${rankName}`,
          detail: `ผลจากแผนการอันเฉียบขาดทำให้ระดับของเจ้าเลื่อนสู่ "${rankName}"`,
          kind: 'rank' as const,
          worldId: nextState.worldId,
        },
        ...nextState.timeline,
      ].slice(0, 80),
    };
  }

  let pulseType: MapPulse['type'] = 'move';
  if (grantedRelic) pulseType = 'loot';
  else if (event.worldId === 'crossworld') pulseType = 'bluff';
  else if (outcome.rankUp) pulseType = 'rankup';
  else if ((outcome.escapeDelta ?? 0) > 0) pulseType = 'escape';
  else if ((outcome.heatDelta ?? 0) > 5) pulseType = 'clash';

  nextState = {
    ...nextState,
    lastPulse: {
      id: makeId('pulse', nextState.year, rng),
      type: pulseType,
      toFactionId: nextState.activeFactionId,
      label: grantedRelic ? `ชิง ${grantedRelic.name}` : choice.tacticTag,
      createdAt: Date.now(),
    },
  };

  // Fatal trap check if completely unprepared
  if (outcome.fatalIfUnprepared && nextState.heat >= 85 && nextState.escapePrep < 35) {
    nextState = finalizeRun(nextState, 'backfired_scheme', rng);
  } else {
    nextState = checkAutoEnding(nextState, rng);
  }

  return { state: nextState, succeeded, outcome, grantedRelic };
}

export function canPerformSchemerAction(state: GameState, actionId: SchemerActionId): {
  ok: boolean;
  reason?: string;
} {
  if (state.isEnded) return { ok: false, reason: 'จบภพนี้แล้ว' };
  if (state.pendingEvent) return { ok: false, reason: 'ต้องตัดสินใจเหตุการณ์ปัจจุบันก่อน' };
  if (state.actionUsedThisYear) return { ok: false, reason: 'ใช้แผนเจ้าเล่ห์ของปีนี้ไปแล้ว' };
  const cd = state.actionCooldowns[actionId];
  if (cd > 0) return { ok: false, reason: `รอคูลดาวน์อีก ${cd} ปี` };
  if (actionId === 'flex_foreign_relic' && getForeignRelics(state).length === 0) {
    return { ok: false, reason: 'ต้องพกสมบัติจากโลกอื่นอย่างน้อย 1 ชิ้น' };
  }
  return { ok: true };
}

export function performSchemerAction(
  state: GameState,
  actionId: SchemerActionId,
  rng: () => number = Math.random
): { state: GameState; title: string; detail: string; grantedRelic: Relic | null } {
  const check = canPerformSchemerAction(state, actionId);
  if (!check.ok) {
    throw new Error(check.reason ?? 'Cannot perform action');
  }

  const def = SCHEMER_ACTIONS.find((a) => a.id === actionId)!;
  const world = WORLDS[state.worldId];
  const factions = world.factions;
  const fA = factions[Math.floor(rng() * factions.length)];
  const otherFactions = factions.filter((f) => f.id !== fA.id);
  const fB = otherFactions[Math.floor(rng() * otherFactions.length)];

  let nextStats = { ...state.stats };
  let heatDelta = 0;
  let escapeDelta = 0;
  let detail = '';
  let statDelta: Partial<Stats> = {};
  let pulseType: MapPulse['type'] = 'move';
  let pulseFrom: string | undefined = undefined;
  let pulseTo = fA.id;
  let relicCandidate = false;
  let crossBonus = 0;
  const repDelta: Record<string, number> = {};

  switch (actionId) {
    case 'sow_rumors': {
      const success = state.stats.wit + state.stats.rhetoric + rng() * 35 >= 58;
      const chaosBonus = hasTalentTag(state, 'chaos_profiteer') ? 8 : 0;
      if (success) {
        statDelta = { wealth: 14 + chaosBonus, wit: 4, rhetoric: 3 };
        heatDelta = 6;
        repDelta[fA.id] = -6;
        repDelta[fB.id] = -6;
        detail = `เจ้าปล่อยข่าวลือปลอมยุให้${fA.shortName}กับ${fB.shortName}ซัดกันนัวกลางเมือง ก่อนแอบเข้าไปกวาดทรัพยากรที่ทั้งสองฝ่ายทำตกไว้เต็มกระเป๋า`;
        relicCandidate = rng() < (hasTalentTag(state, 'relic_magnet') ? 0.34 : 0.2);
      } else {
        statDelta = { wealth: 5, wit: 2 };
        heatDelta = 8;
        detail = `${fA.shortName}กับ${fB.shortName}แค่ส่งจดหมายด่ากันไปมาไม่ถึงขั้นวางมวย เจ้าเก็บตกกำไรเล็กน้อยแล้วรีบชิ่ง`;
      }
      pulseType = 'clash';
      pulseFrom = fA.id;
      pulseTo = fB.id;
      break;
    }

    case 'infiltrate_vault': {
      const success = state.stats.wit + state.stats.luck * 0.8 + rng() * 35 >= 55;
      if (success) {
        statDelta = { wealth: 16, wit: 5, luck: 3 };
        heatDelta = 9;
        detail = `เจ้าปลอมตัวเป็นคนตรวจบัญชีเดินเข้าคลังสมบัติของ${fA.name}อย่างเนียนกริบ ยักยอกของดีออกมาได้โดยยามยังโค้งคำนับส่ง`;
        relicCandidate = rng() < (hasTalentTag(state, 'relic_magnet') ? 0.62 : 0.45);
      } else {
        statDelta = { wit: 3 };
        heatDelta = 12;
        detail = `ระบบเฝ้ายามของ${fA.shortName}เข้มงวดผิดปกติ เจ้าแกล้งเป็นช่างซ่อมท่อเดินตัวปลิวออกมาทันก่อนโดนจับพิรุธ`;
      }
      pulseType = 'loot';
      pulseTo = fA.id;
      break;
    }

    case 'rig_market': {
      const success = state.stats.rhetoric + state.stats.wealth * 0.4 + rng() * 32 >= 50;
      const skim = hasTalentTag(state, 'wealth_skimmer') ? 9 : 0;
      if (success) {
        statDelta = { wealth: 20 + skim, rhetoric: 4, wit: 3 };
        heatDelta = 5;
        detail = `เจ้ากักตุนสินค้าหายากแล้วจ้างหน้าม้าปั่นกระแสในตลาดมืด เศรษฐีหน้าโง่แห่กันแย่งซื้อราคาสามเท่าจนเจ้าฟันกำไรเละ`;
      } else {
        statDelta = { wealth: 8, rhetoric: 2 };
        heatDelta = 4;
        detail = `คู่แข่งตลาดมืดแอบเทขายตัดราคา เจ้าไหวตัวทันปิดดีลออกมาก่อนขาดทุน ได้กำไรติดมือพอหอมปากหอมคอ`;
      }
      pulseType = 'loot';
      pulseTo = fA.id;
      break;
    }

    case 'plan_escape': {
      const bonus = hasTalentTag(state, 'escape_artist') ? 8 : 0;
      statDelta = { wit: 3, luck: 2 };
      heatDelta = -(15 + bonus);
      escapeDelta = 20 + bonus;
      detail = `เจ้าซื้อบ้านลับสามหลัง เตรียมโฉนดปลอม และซ้อมเส้นทางหนีรอบอาณาเขต${fA.shortName} หมายหัวลดฮวบและแผนทางหนีแน่นปึ้ก`;
      pulseType = 'escape';
      pulseTo = fA.id;
      break;
    }

    case 'flex_foreign_relic': {
      const foreignRelics = getForeignRelics(state);
      const relic = foreignRelics[Math.floor(rng() * foreignRelics.length)];
      const bluffBonus = hasTalentTag(state, 'foreign_bluff') ? 10 : 0;
      statDelta = {
        wealth: 22 + bluffBonus,
        rhetoric: 6,
        power: 5,
        luck: 3,
      };
      heatDelta = 4;
      crossBonus = 1;
      detail = `เจ้างัด "${relic.name}" จาก${WORLDS[relic.worldId].name} ออกมาปั้นสตอรี่ข่มขวัญ${fA.name} — ${relic.bluffHint} เจ้าถิ่นตะลึงรีบประเคนทรัพย์สินให้แทบไม่ทัน!`;
      relicCandidate = rng() < 0.35;
      pulseType = 'bluff';
      pulseTo = fA.id;
      break;
    }
  }

  nextStats = applyStatDelta(nextStats, statDelta);
  if (heatDelta > 0 && hasTalentTag(state, 'double_dealer')) {
    heatDelta = Math.max(1, Math.floor(heatDelta * 0.7));
  }

  const nextFactionRep = { ...state.factionRep };
  for (const [k, v] of Object.entries(repDelta)) {
    nextFactionRep[k] = clamp((nextFactionRep[k] ?? 0) + v, -100, 100);
  }

  const entry: TimelineEntry = {
    id: makeId('act', state.year, rng),
    year: state.year,
    age: state.age,
    title: `แผนเจ้าเล่ห์: ${def.name}`,
    detail,
    kind: actionId === 'flex_foreign_relic' ? 'crossworld' : 'action',
    worldId: state.worldId,
    statSummary: formatStatDelta(statDelta, heatDelta, escapeDelta),
  };

  let nextState: GameState = {
    ...state,
    stats: nextStats,
    heat: clamp(state.heat + heatDelta, 0, 100),
    escapePrep: clamp(state.escapePrep + escapeDelta, 0, 100),
    factionRep: nextFactionRep,
    activeFactionId: pulseTo,
    actionUsedThisYear: true,
    crossWorldScams: state.crossWorldScams + crossBonus,
    actionCooldowns: {
      ...state.actionCooldowns,
      [actionId]: def.cooldown,
    },
    timeline: [entry, ...state.timeline].slice(0, 80),
    lastPulse: {
      id: makeId('pulse', state.year, rng),
      type: pulseType,
      fromFactionId: pulseFrom,
      toFactionId: pulseTo,
      label: def.shortName,
      createdAt: Date.now(),
    },
  };

  let grantedRelic: Relic | null = null;
  if (relicCandidate) {
    const unowned = getUnownedWorldRelics(nextState);
    if (unowned.length > 0) {
      const pick = unowned[Math.floor(rng() * unowned.length)];
      const res = grantRelicHelper(nextState, pick.id, rng);
      nextState = res.state;
      grantedRelic = res.grantedRelic;
    }
  }

  const targetRank = calculateTargetRank(nextState.stats, hasTalentTag(nextState, 'fast_ascend'));
  if (targetRank > nextState.rank) {
    const rankName = getRankName(nextState.worldId, targetRank);
    nextState = {
      ...nextState,
      rank: targetRank,
      maxAge: nextState.maxAge + (targetRank - nextState.rank) * 2,
      timeline: [
        {
          id: makeId('rank', nextState.year, rng),
          year: nextState.year,
          age: nextState.age,
          title: `ทะลวงสู่ระดับ ${targetRank}: ${rankName}`,
          detail: `ผลพวงจากแผนการอันแยบยลส่งให้เจ้าบรรลุขั้น "${rankName}"`,
          kind: 'rank' as const,
          worldId: nextState.worldId,
        },
        ...nextState.timeline,
      ].slice(0, 80),
    };
  }

  nextState = checkAutoEnding(nextState, rng);

  return {
    state: nextState,
    title: def.name,
    detail,
    grantedRelic,
  };
}

export function buildPastLifeSummary(
  state: GameState,
  relicsKept: string[]
): Omit<PastLifeSummary, 'lifeNumber'> {
  const world = WORLDS[state.worldId];
  return {
    id: `life_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    worldId: state.worldId,
    worldName: world.name,
    yearsLived: state.year,
    finalRank: state.rank,
    finalRankName: getRankName(state.worldId, state.rank),
    endingType: state.endingType ?? 'old_age_retire',
    endingTitle: state.endingTitle || 'ปิดฉากภพนี้',
    finalStats: { ...state.stats },
    relicsFound: [...state.acquiredRelicIds],
    relicsKept: [...relicsKept],
    talentsUsed: state.selectedTalents.map((t) => t.name),
    crossWorldScams: state.crossWorldScams,
    timestamp: Date.now(),
  };
}
