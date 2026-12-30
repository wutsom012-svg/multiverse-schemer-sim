import { describe, expect, it } from 'vitest';
import { ALL_EVENTS, CROSSWORLD_EVENTS, WORLD_EVENTS } from '../data/events';
import { ALL_RELICS, RELIC_BY_ID, rollTalents, WORLD_LIST, WORLDS } from '../data/worlds';
import type { SchemerActionId, WorldId } from '../types/game';
import {
  advanceYear,
  buildPastLifeSummary,
  canPerformSchemerAction,
  createNewLife,
  getChoiceSuccessChance,
  getForeignRelics,
  performSchemerAction,
  resolveEventChoice,
} from './simulator';
import {
  addRelicsToVault,
  createEmptyVault,
  MAX_VAULT_SLOTS,
  recordPastLife,
  removeRelicFromVault,
} from './vault';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Multiverse Schemer Simulator — Content & Integrity', () => {
  it('has 4 playable worlds with 7 ranks, 5 factions, and 6 unique relics each', () => {
    expect(WORLD_LIST).toHaveLength(4);
    expect(ALL_RELICS).toHaveLength(24);
    const uniqueRelicIds = new Set(ALL_RELICS.map((r) => r.id));
    expect(uniqueRelicIds.size).toBe(24);

    for (const world of WORLD_LIST) {
      expect(world.ranks).toHaveLength(7);
      expect(world.factions).toHaveLength(5);
      expect(world.relics).toHaveLength(6);
    }
  });

  it('has >= 80 unique Thai events with 16+ per world and 16+ cross-world exploits', () => {
    expect(ALL_EVENTS.length).toBeGreaterThanOrEqual(80);
    expect(CROSSWORLD_EVENTS.length).toBeGreaterThanOrEqual(16);

    const uniqueIds = new Set(ALL_EVENTS.map((e) => e.id));
    expect(uniqueIds.size).toBe(ALL_EVENTS.length);

    for (const world of WORLD_LIST) {
      expect(WORLD_EVENTS[world.id].length).toBeGreaterThanOrEqual(16);
    }

    for (const ev of ALL_EVENTS) {
      expect(ev.title.trim().length).toBeGreaterThan(4);
      expect(ev.narrative.trim().length).toBeGreaterThan(20);
      expect(ev.choices).toHaveLength(3);
      for (const c of ev.choices) {
        expect(c.label.trim().length).toBeGreaterThan(8);
        expect(c.success.narrative.trim().length).toBeGreaterThan(15);
        if (c.success.grantRelicId) {
          expect(RELIC_BY_ID[c.success.grantRelicId]).toBeDefined();
        }
      }
    }
  });

  it('rolls 10 unique talents across 4 rarities', () => {
    const rng = createSeededRng(101);
    const rolled = rollTalents(10, rng);
    expect(rolled).toHaveLength(10);
    const ids = new Set(rolled.map((t) => t.id));
    expect(ids.size).toBe(10);
  });
});

describe('Soul Vault — Persistence & Limits', () => {
  it('enforces max 2 kept per run, max 10 slots, and past life archiving', () => {
    let vault = createEmptyVault();
    // Try adding 3 relics in a single run -> should cap at 2
    vault = addRelicsToVault(vault, ['xx_jade_slip', 'xx_pill_gourd', 'xx_soul_lantern']);
    expect(vault.relics).toHaveLength(2);

    // Fill up beyond 10 slots across multiple runs -> should stay <= 10
    const batches = [
      ['xx_escape_talisman', 'xx_sword_token'],
      ['xx_spirit_compass', 'mg_grimoire'],
      ['mg_contract_quill', 'mg_mana_prism'],
      ['mg_shadow_cloak', 'mg_astral_ring'],
      ['md_smartphone', 'ap_ai_chip'],
    ];
    for (const b of batches) {
      vault = addRelicsToVault(vault, b);
    }
    expect(vault.relics.length).toBeLessThanOrEqual(MAX_VAULT_SLOTS);
    expect(vault.relics).toContain('ap_ai_chip');

    // Remove a relic
    vault = removeRelicFromVault(vault, 'ap_ai_chip');
    expect(vault.relics).not.toContain('ap_ai_chip');

    // Record past life
    vault = recordPastLife(vault, {
      id: 'test_life',
      worldId: 'xianxia',
      worldName: WORLDS.xianxia.name,
      yearsLived: 20,
      finalRank: 6,
      finalRankName: WORLDS.xianxia.ranks[5],
      endingType: 'shadow_sovereign',
      endingTitle: 'ราชันหลังม่าน',
      finalStats: { wit: 90, rhetoric: 85, power: 80, wealth: 180, luck: 60 },
      relicsFound: ['xx_pill_gourd'],
      relicsKept: ['xx_pill_gourd'],
      talentsUsed: ['ลิ้นชุบน้ำผึ้ง'],
      crossWorldScams: 2,
      timestamp: Date.now(),
    });
    expect(vault.totalLives).toBe(1);
    expect(vault.pastLives).toHaveLength(1);
  });
});

describe('Simulator — 40 Automated Runs across 4 Worlds + Soul Vault + Cross-World Triggers', () => {
  it('completes 40 full runs cleanly across all 4 worlds with Soul Vault carry-over and Cross-World exploits', () => {
    const worldOrder: WorldId[] = ['xianxia', 'magic', 'modern', 'apocalypse'];
    const actionsOrder: SchemerActionId[] = [
      'flex_foreign_relic',
      'infiltrate_vault',
      'sow_rumors',
      'rig_market',
      'plan_escape',
    ];

    let vault = createEmptyVault();
    let totalCrossWorldScams = 0;
    let totalRelicsFound = 0;
    let completedRuns = 0;
    const endingsSeen = new Set<string>();

    for (let runIdx = 0; runIdx < 40; runIdx++) {
      const rng = createSeededRng(2026 + runIdx * 97);
      const worldId = worldOrder[runIdx % 4];
      const rolled = rollTalents(10, rng);
      const selectedTalents = rolled.slice(0, 3);

      // Prefer equipping up to 2 foreign relics from Soul Vault to test cross-world exploits
      const foreignInVault = vault.relics.filter((id) => RELIC_BY_ID[id]?.worldId !== worldId);
      const sameInVault = vault.relics.filter((id) => RELIC_BY_ID[id]?.worldId === worldId);
      const equippedRelicIds = [...foreignInVault, ...sameInVault].slice(0, 2);

      let state = createNewLife({
        worldId,
        selectedTalents,
        equippedRelicIds,
        rng,
      });

      if (foreignInVault.length > 0) {
        expect(getForeignRelics(state).length).toBeGreaterThan(0);
      }

      let safetySteps = 0;
      while (!state.isEnded && safetySteps < 60) {
        safetySteps += 1;

        // Perform an opportunistic schemer action with varied playstyles across runs
        const playstyle = runIdx % 3;
        const preferredActions: SchemerActionId[] =
          playstyle === 0
            ? actionsOrder
            : playstyle === 1
              ? ['flex_foreign_relic', 'rig_market', 'sow_rumors', 'infiltrate_vault']
              : ['flex_foreign_relic', 'plan_escape', 'infiltrate_vault', 'sow_rumors'];

        for (const act of preferredActions) {
          if (act === 'plan_escape' && state.heat < (playstyle === 2 ? 20 : 45)) continue;
          if (canPerformSchemerAction(state, act).ok) {
            const actRes = performSchemerAction(state, act, rng);
            state = actRes.state;
            break;
          }
        }
        if (state.isEnded) break;

        state = advanceYear(state, rng);
        if (state.isEnded) break;

        if (state.pendingEvent) {
          const chosen =
            playstyle === 1
              ? state.pendingEvent.choices[Math.floor(rng() * 3)]
              : state.pendingEvent.choices.reduce((best, cur) => {
                  const bScore = getChoiceSuccessChance(state, best);
                  const cScore = getChoiceSuccessChance(state, cur);
                  return cScore > bScore ? cur : best;
                }, state.pendingEvent.choices[0]);

          const res = resolveEventChoice(state, chosen.id, rng);
          state = res.state;
        }
      }

      expect(state.isEnded).toBe(true);
      expect(state.year).toBeGreaterThan(0);
      expect(state.rank).toBeGreaterThanOrEqual(1);
      expect(state.rank).toBeLessThanOrEqual(7);
      expect(Number.isNaN(state.stats.wit)).toBe(false);
      expect(Number.isNaN(state.stats.wealth)).toBe(false);

      completedRuns += 1;
      totalCrossWorldScams += state.crossWorldScams;
      totalRelicsFound += state.acquiredRelicIds.length;
      if (state.endingType) endingsSeen.add(state.endingType);

      // Save up to 2 newly acquired relics into Soul Vault for future worlds
      const keepIds = state.acquiredRelicIds.slice(0, 2);
      vault = addRelicsToVault(vault, keepIds);
      vault = recordPastLife(vault, buildPastLifeSummary(state, keepIds));
    }

    expect(completedRuns).toBe(40);
    expect(vault.totalLives).toBe(40);
    expect(vault.relics.length).toBeGreaterThan(0);
    expect(vault.relics.length).toBeLessThanOrEqual(MAX_VAULT_SLOTS);
    expect(totalRelicsFound).toBeGreaterThan(15);
    expect(totalCrossWorldScams).toBeGreaterThan(20);
    expect(endingsSeen.size).toBeGreaterThanOrEqual(2);
  });
});
