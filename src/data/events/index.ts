import type { GameEvent, WorldId } from '../../types/game';
import { APOCALYPSE_EVENTS } from './apocalypse';
import { CROSSWORLD_EVENTS } from './crossworld';
import { MAGIC_EVENTS } from './magic';
import { MODERN_EVENTS } from './modern';
import { XIANXIA_EVENTS } from './xianxia';

export const WORLD_EVENTS: Record<WorldId, GameEvent[]> = {
  xianxia: XIANXIA_EVENTS,
  magic: MAGIC_EVENTS,
  modern: MODERN_EVENTS,
  apocalypse: APOCALYPSE_EVENTS,
};

export {
  XIANXIA_EVENTS,
  MAGIC_EVENTS,
  MODERN_EVENTS,
  APOCALYPSE_EVENTS,
  CROSSWORLD_EVENTS,
};

export const ALL_EVENTS: GameEvent[] = [
  ...XIANXIA_EVENTS,
  ...MAGIC_EVENTS,
  ...MODERN_EVENTS,
  ...APOCALYPSE_EVENTS,
  ...CROSSWORLD_EVENTS,
];
