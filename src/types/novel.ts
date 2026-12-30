export type WorldId = 'xianxia' | 'magic' | 'modern' | 'apocalypse';

export interface WorldDefinition {
  id: WorldId;
  name: string;
  englishTag: string;
  subtitle: string;
  atmosphere: string;
  visualPaletteHint: string;
  openingPrompt: string;
  starterInventory: string[];
  iconName: 'mountain' | 'sparkles' | 'building' | 'cpu';
}

export interface VaultRelic {
  id: string;
  name: string;
  originWorld: WorldId;
  originWorldName: string;
  description: string;
  acquiredAt: string;
}

export interface PastLifeArchive {
  lifeNumber: number;
  worldId: WorldId;
  worldName: string;
  endingTitle: string;
  chaptersRead: number;
  summary: string;
  relicsPreserved: string[];
  finishedAt: string;
}

export interface SoulVaultState {
  relics: VaultRelic[];
  pastLives: PastLifeArchive[];
  totalLives: number;
}

export interface ReaderSettings {
  workerUrl: string;
  autoIllustrate: boolean;
  preferOfflineDemo: boolean;
}

export interface ProtagonistState {
  name: string;
  worldId: WorldId;
  worldName: string;
  chapterCount: number;
  inventory: string[];
  equippedRelics: VaultRelic[];
  lifeEnded: boolean;
  endingTitle: string | null;
}

export interface Chapter {
  id: string;
  index: number;
  chapterTitle: string;
  prose: string;
  playerAction: string | null;
  imagePrompt: string;
  imageDataUrl: string | null;
  imageStatus: 'idle' | 'loading' | 'ready' | 'fallback';
  choices: [string, string, string];
  gainedItems: string[];
  lostItems: string[];
  memoryNote: string;
  lifeEnded: boolean;
  endingTitle: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface StorySession {
  id: string;
  worldId: WorldId;
  protagonist: ProtagonistState;
  chapters: Chapter[];
  memorySummary: string;
  updatedAt: string;
}

export interface RecentChapterContext {
  chapterTitle: string;
  prose: string;
  playerAction: string | null;
}

export interface TurnRequestPayload {
  world: WorldId;
  worldName: string;
  protagonistState: ProtagonistState;
  vaultItems: Array<{
    name: string;
    originWorldName: string;
    description: string;
  }>;
  recentChapters: RecentChapterContext[];
  memorySummary: string;
  playerAction: string;
}

export interface TurnResponse {
  chapterTitle: string;
  prose: string;
  imagePrompt: string;
  choices: [string, string, string];
  gainedItems: string[];
  lostItems: string[];
  memoryNote: string;
  lifeEnded: boolean;
  endingTitle: string | null;
}
