import { RELIC_BY_ID } from '../data/worlds';
import type { PastLifeSummary, Relic, SoulVaultState } from '../types/game';

const VAULT_STORAGE_KEY = 'multiverse_schemer_soul_vault_v1';
export const MAX_VAULT_SLOTS = 10;
export const MAX_KEEP_PER_RUN = 2;
export const MAX_EQUIP_PER_RUN = 2;
const MAX_PAST_LIVES = 50;

export function createEmptyVault(): SoulVaultState {
  return {
    relics: [],
    pastLives: [],
    totalLives: 0,
  };
}

export function loadSoulVault(): SoulVaultState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createEmptyVault();
    }
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return createEmptyVault();
    const parsed = JSON.parse(raw) as Partial<SoulVaultState>;
    const validRelics = Array.isArray(parsed.relics)
      ? parsed.relics
          .filter((id): id is string => typeof id === 'string' && Boolean(RELIC_BY_ID[id]))
          .slice(0, MAX_VAULT_SLOTS)
      : [];
    const validLives = Array.isArray(parsed.pastLives)
      ? parsed.pastLives.slice(0, MAX_PAST_LIVES)
      : [];
    const totalLives =
      typeof parsed.totalLives === 'number' && parsed.totalLives >= validLives.length
        ? parsed.totalLives
        : validLives.length;
    return {
      relics: Array.from(new Set(validRelics)),
      pastLives: validLives,
      totalLives,
    };
  } catch {
    return createEmptyVault();
  }
}

export function saveSoulVault(vault: SoulVaultState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const sanitized: SoulVaultState = {
      relics: Array.from(new Set(vault.relics))
        .filter((id) => Boolean(RELIC_BY_ID[id]))
        .slice(0, MAX_VAULT_SLOTS),
      pastLives: vault.pastLives.slice(0, MAX_PAST_LIVES),
      totalLives: vault.totalLives,
    };
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

export function addRelicsToVault(
  vault: SoulVaultState,
  relicIdsToKeep: string[],
  discardRelicIds: string[] = []
): SoulVaultState {
  const limitedKeep = Array.from(new Set(relicIdsToKeep))
    .filter((id) => Boolean(RELIC_BY_ID[id]))
    .slice(0, MAX_KEEP_PER_RUN);

  const nextRelics = vault.relics.filter((id) => !discardRelicIds.includes(id));

  for (const id of limitedKeep) {
    if (!nextRelics.includes(id)) {
      if (nextRelics.length >= MAX_VAULT_SLOTS) {
        // Evict oldest relic if full and caller did not explicitly discard
        nextRelics.shift();
      }
      nextRelics.push(id);
    }
  }

  return {
    ...vault,
    relics: nextRelics.slice(0, MAX_VAULT_SLOTS),
  };
}

export function removeRelicFromVault(vault: SoulVaultState, relicId: string): SoulVaultState {
  return {
    ...vault,
    relics: vault.relics.filter((id) => id !== relicId),
  };
}

export function recordPastLife(
  vault: SoulVaultState,
  summary: Omit<PastLifeSummary, 'lifeNumber'>
): SoulVaultState {
  const nextLifeNumber = vault.totalLives + 1;
  const fullSummary: PastLifeSummary = {
    ...summary,
    lifeNumber: nextLifeNumber,
  };
  return {
    ...vault,
    totalLives: nextLifeNumber,
    pastLives: [fullSummary, ...vault.pastLives].slice(0, MAX_PAST_LIVES),
  };
}

export function getVaultRelicObjects(vault: SoulVaultState): Relic[] {
  return vault.relics.map((id) => RELIC_BY_ID[id]).filter((r): r is Relic => Boolean(r));
}

export function clearSoulVault(): SoulVaultState {
  const empty = createEmptyVault();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(VAULT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return empty;
}
