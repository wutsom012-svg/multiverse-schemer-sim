import { DEFAULT_SEED_RELICS } from '../data/worlds';
import type {
  PastLifeArchive,
  ReaderSettings,
  SoulVaultState,
  StorySession,
  VaultRelic,
  WorldId,
} from '../types/novel';

export const VAULT_STORAGE_KEY = 'multiverse_living_novel_vault_v1';
export const SETTINGS_STORAGE_KEY = 'multiverse_living_novel_settings_v1';
export const SESSION_STORAGE_KEY = 'multiverse_living_novel_session_v1';

export const MAX_VAULT_RELICS = 16;
export const MAX_EQUIP_RELICS = 2;
export const MAX_PAST_LIVES = 40;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createEmptyVault(): SoulVaultState {
  return {
    relics: [],
    pastLives: [],
    totalLives: 0,
  };
}

export function createSeededVault(): SoulVaultState {
  return {
    relics: DEFAULT_SEED_RELICS.map((r) => ({ ...r })),
    pastLives: [],
    totalLives: 0,
  };
}

function sanitizeRelic(raw: unknown): VaultRelic | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  const validWorlds: WorldId[] = ['xianxia', 'magic', 'modern', 'apocalypse'];
  const originWorld: WorldId = validWorlds.includes(obj.originWorld as WorldId)
    ? (obj.originWorld as WorldId)
    : 'xianxia';
  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `relic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: obj.name.trim(),
    originWorld,
    originWorldName:
      typeof obj.originWorldName === 'string' && obj.originWorldName.trim()
        ? obj.originWorldName.trim()
        : 'ต่างภพ',
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : 'วัตถุลึกลับที่ติดตัวข้ามมิติมาจากภพก่อน',
    acquiredAt:
      typeof obj.acquiredAt === 'string' && obj.acquiredAt.trim()
        ? obj.acquiredAt
        : new Date().toISOString(),
  };
}

export function loadSoulVault(
  storage?: StorageLike | null,
  seedIfMissing = true
): SoulVaultState {
  const store = resolveStorage(storage);
  if (!store) {
    return seedIfMissing ? createSeededVault() : createEmptyVault();
  }
  try {
    const raw = store.getItem(VAULT_STORAGE_KEY);
    if (!raw) {
      return seedIfMissing ? createSeededVault() : createEmptyVault();
    }
    const parsed = JSON.parse(raw) as Partial<SoulVaultState>;
    const relics = Array.isArray(parsed.relics)
      ? parsed.relics
          .map(sanitizeRelic)
          .filter((r): r is VaultRelic => Boolean(r))
          .slice(0, MAX_VAULT_RELICS)
      : [];
    const pastLives = Array.isArray(parsed.pastLives)
      ? (parsed.pastLives.slice(0, MAX_PAST_LIVES) as PastLifeArchive[])
      : [];
    const totalLives =
      typeof parsed.totalLives === 'number' && parsed.totalLives >= pastLives.length
        ? parsed.totalLives
        : pastLives.length;
    return {
      relics,
      pastLives,
      totalLives,
    };
  } catch {
    return seedIfMissing ? createSeededVault() : createEmptyVault();
  }
}

export function saveSoulVault(
  vault: SoulVaultState,
  storage?: StorageLike | null
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    const seen = new Set<string>();
    const uniqueRelics: VaultRelic[] = [];
    for (const relic of vault.relics) {
      const key = relic.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      uniqueRelics.push(relic);
      if (uniqueRelics.length >= MAX_VAULT_RELICS) break;
    }
    const payload: SoulVaultState = {
      relics: uniqueRelics,
      pastLives: vault.pastLives.slice(0, MAX_PAST_LIVES),
      totalLives: Math.max(vault.totalLives, vault.pastLives.length),
    };
    store.setItem(VAULT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function addRelicToVault(
  vault: SoulVaultState,
  relicInput: Omit<VaultRelic, 'id' | 'acquiredAt'> & { id?: string; acquiredAt?: string }
): SoulVaultState {
  const normalizedName = relicInput.name.trim();
  if (!normalizedName) return vault;

  const exists = vault.relics.some(
    (r) => r.name.trim().toLowerCase() === normalizedName.toLowerCase()
  );
  if (exists) return vault;

  const nextRelic: VaultRelic = {
    id: relicInput.id || `relic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: normalizedName,
    originWorld: relicInput.originWorld,
    originWorldName: relicInput.originWorldName,
    description: relicInput.description || `วัตถุที่เก็บรักษาไว้จาก${relicInput.originWorldName}`,
    acquiredAt: relicInput.acquiredAt || new Date().toISOString(),
  };

  const nextRelics = [nextRelic, ...vault.relics].slice(0, MAX_VAULT_RELICS);
  return {
    ...vault,
    relics: nextRelics,
  };
}

export function removeRelicFromVault(vault: SoulVaultState, relicId: string): SoulVaultState {
  return {
    ...vault,
    relics: vault.relics.filter((r) => r.id !== relicId),
  };
}

export function recordPastLife(
  vault: SoulVaultState,
  summary: Omit<PastLifeArchive, 'lifeNumber' | 'finishedAt'> & { finishedAt?: string }
): SoulVaultState {
  const nextLifeNumber = vault.totalLives + 1;
  const entry: PastLifeArchive = {
    ...summary,
    lifeNumber: nextLifeNumber,
    finishedAt: summary.finishedAt || new Date().toISOString(),
  };
  return {
    ...vault,
    totalLives: nextLifeNumber,
    pastLives: [entry, ...vault.pastLives].slice(0, MAX_PAST_LIVES),
  };
}

export function createDefaultSettings(): ReaderSettings {
  return {
    workerUrl: '',
    autoIllustrate: true,
    preferOfflineDemo: false,
  };
}

export function loadSettings(storage?: StorageLike | null): ReaderSettings {
  const store = resolveStorage(storage);
  if (!store) return createDefaultSettings();
  try {
    const raw = store.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return {
      workerUrl: typeof parsed.workerUrl === 'string' ? parsed.workerUrl.trim() : '',
      autoIllustrate:
        typeof parsed.autoIllustrate === 'boolean' ? parsed.autoIllustrate : true,
      preferOfflineDemo:
        typeof parsed.preferOfflineDemo === 'boolean' ? parsed.preferOfflineDemo : false,
    };
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(
  settings: ReaderSettings,
  storage?: StorageLike | null
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadSession(storage?: StorageLike | null): StorySession | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StorySession;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.chapters) ||
      !parsed.protagonist
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(
  session: StorySession,
  storage?: StorageLike | null
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;

  // Keep only the latest chapter's raster image in localStorage to respect iPad Safari 5MB cap.
  const compactSession: StorySession = {
    ...session,
    chapters: session.chapters.map((ch, idx) => {
      const isLatest = idx === session.chapters.length - 1;
      const isHugeRaster =
        typeof ch.imageDataUrl === 'string' &&
        ch.imageDataUrl.length > 35_000 &&
        !ch.imageDataUrl.startsWith('data:image/svg+xml');
      if (!isLatest && isHugeRaster) {
        return { ...ch, imageDataUrl: null, imageStatus: 'idle' as const };
      }
      return ch;
    }),
  };

  try {
    store.setItem(SESSION_STORAGE_KEY, JSON.stringify(compactSession));
    return true;
  } catch {
    // QuotaExceededError fallback: strip all large raster images and keep 100% of prose & state
    try {
      const textOnlySession: StorySession = {
        ...compactSession,
        chapters: compactSession.chapters.map((ch) => ({
          ...ch,
          imageDataUrl:
            typeof ch.imageDataUrl === 'string' &&
            ch.imageDataUrl.startsWith('data:image/svg+xml')
              ? ch.imageDataUrl
              : null,
          imageStatus:
            typeof ch.imageDataUrl === 'string' &&
            ch.imageDataUrl.startsWith('data:image/svg+xml')
              ? ch.imageStatus
              : 'idle',
        })),
      };
      store.setItem(SESSION_STORAGE_KEY, JSON.stringify(textOnlySession));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearSession(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
