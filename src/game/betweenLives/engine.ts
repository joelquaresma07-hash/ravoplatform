import {
  EL_BIEMY_QUOTES,
  SHOP_ITEMS,
  type EmotionId,
  type EndingId,
  type PetId,
  type WeatherId,
  type ZoneId,
} from './data.ts';
import type { FactionCanon } from './craviaCanon.ts';

export type FactionId = FactionCanon['id'];

export const BETWEEN_LIVES_STORAGE_KEY = 'ravo_between_lives_state_v1';

export function createInitialFactionRep(): Record<FactionId, number> {
  return {
    policia: 0,
    gangues: 0,
    hunters: 0,
    empresarios: 0,
    freelancers: 0,
    ordem_da_fenda: 0,
  };
}

export interface InventoryEntry {
  id: string;
  name: string;
  digital: boolean;
  consumable: boolean;
  qty: number;
}

export interface LinkMessage {
  id: string;
  from: string;
  text: string;
  time: string;
  read: boolean;
  glitch?: boolean;
}

export interface GameState {
  started: boolean;
  avatarName: string;
  lifeNumber: number;
  day: number;
  hour: number;
  minute: number;
  weather: WeatherId;
  zone: ZoneId;
  px: number;
  py: number;
  energia: number;
  nutricao: number;
  higiene: number;
  vitalidade: number;
  stress: number;
  esperanca: number;
  emotion: EmotionId;
  livs: number;
  integridade: number;
  audacia: number;
  soulScanUnlocked: boolean;
  hasDiploma: boolean;
  vilaUnlocked: boolean;
  hasBackpack: boolean;
  maxSlots: number;
  inventory: InventoryEntry[];
  pet: PetId | null;
  wantedLevel: number;
  manuelPriceMult: number;
  manuelDilemmaDone: boolean;
  lockerNoteRead: boolean;
  mirrorSeen: boolean;
  warehouseClueFound: boolean;
  threeAmTriggeredDay: number;
  checkpointNote: string;
  messages: LinkMessage[];
  memories: string[];
  activeEnding: EndingId | null;
  bestExamScore: number;
  droneAlert: boolean;
  meditating: boolean;
  signalZone: 'forte' | 'morta';
  xp: number;
  martialArt: string;
  activeHunterContracts: number;
  maxHunterContracts: number;
  factionRep: Record<FactionId, number>;
}

export function formatClock(hour: number, minute: number): string {
  return `${String(hour % 24).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`;
}

export function computeEmotion(stress: number, esperanca: number): EmotionId {
  if (stress >= 75) return 'ansiedade';
  if (stress >= 55 && esperanca < 35) return 'raiva';
  if (esperanca <= 25) return 'tristeza';
  if (esperanca >= 82 && stress < 35) return 'alegria';
  if (esperanca >= 62) return 'esperanca';
  return 'neutro';
}

export function createMessage(from: string, text: string, hour: number, minute: number, glitch = false): LinkMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    from,
    text,
    time: formatClock(hour, minute),
    read: false,
    glitch,
  };
}

export function usedSlots(inventory: InventoryEntry[]): number {
  return inventory.reduce((sum, item) => sum + item.qty, 0);
}

export function pesoDaAlma(state: GameState): number {
  return state.integridade - state.audacia;
}

export function createInitialState(): GameState {
  return {
    started: false,
    avatarName: 'Viajante',
    lifeNumber: 1,
    day: 1,
    hour: 8,
    minute: 0,
    weather: 'sol',
    zone: 'mares',
    px: 190,
    py: 245,
    energia: 92,
    nutricao: 82,
    higiene: 88,
    vitalidade: 100,
    stress: 18,
    esperanca: 58,
    emotion: 'neutro',
    livs: 50,
    integridade: 0,
    audacia: 0,
    soulScanUnlocked: false,
    hasDiploma: false,
    vilaUnlocked: false,
    hasBackpack: false,
    maxSlots: 2,
    inventory: [
      { id: 'racao', name: 'Ração Sintética', digital: false, consumable: true, qty: 1 },
    ],
    pet: null,
    wantedLevel: 0,
    manuelPriceMult: 1,
    manuelDilemmaDone: false,
    lockerNoteRead: false,
    mirrorSeen: false,
    warehouseClueFound: false,
    threeAmTriggeredDay: -1,
    checkpointNote: 'Nenhum descanso registado ainda.',
    messages: [
      createMessage(
        'Desconhecido',
        'Você não está nascendo. Está voltando. Começa pelo espelho em Casa ou fala com Manuel no Último Porto.',
        8,
        0,
        true
      ),
    ],
    memories: ['Despertou no Bairro das Marés.'],
    activeEnding: null,
    bestExamScore: 0,
    droneAlert: false,
    meditating: false,
    signalZone: 'forte',
    xp: 0,
    martialArt: 'boxe',
    activeHunterContracts: 0,
    maxHunterContracts: 3,
    factionRep: createInitialFactionRep(),
  };
}

export function loadGameState(): GameState {
  try {
    const raw = window.localStorage.getItem(BETWEEN_LIVES_STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : base.inventory,
      messages: Array.isArray(parsed.messages) ? parsed.messages : base.messages,
      memories: Array.isArray(parsed.memories) ? parsed.memories : base.memories,
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      martialArt: typeof parsed.martialArt === 'string' && parsed.martialArt ? parsed.martialArt : 'boxe',
      activeHunterContracts:
        typeof parsed.activeHunterContracts === 'number' && Number.isFinite(parsed.activeHunterContracts)
          ? Math.max(0, Math.floor(parsed.activeHunterContracts))
          : 0,
      maxHunterContracts:
        typeof parsed.maxHunterContracts === 'number' && Number.isFinite(parsed.maxHunterContracts)
          ? Math.max(1, Math.floor(parsed.maxHunterContracts))
          : 3,
      factionRep: {
        ...createInitialFactionRep(),
        ...(parsed.factionRep && typeof parsed.factionRep === 'object' ? parsed.factionRep : {}),
      },
      activeEnding: null,
    };
  } catch {
    return createInitialState();
  }
}

export function saveGameState(state: GameState): void {
  try {
    window.localStorage.setItem(BETWEEN_LIVES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function addInventoryItem(state: GameState, itemId: string): { state: GameState; ok: boolean; reason?: string } {
  const spec = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!spec) return { state, ok: false, reason: 'Item não encontrado.' };

  if (spec.id === 'mochila') {
    if (state.hasBackpack) return { state, ok: false, reason: 'Já tens a Mochila Velha equipada.' };
    return {
      ok: true,
      state: {
        ...state,
        hasBackpack: true,
        maxSlots: 2 + (spec.slotsBonus ?? 4),
      },
    };
  }

  if (usedSlots(state.inventory) >= state.maxSlots) {
    return { state, ok: false, reason: 'Bolsos cheios! Usa um item ou compra a Mochila Velha (100 L$).' };
  }

  const existing = state.inventory.find((i) => i.id === spec.id);
  const nextInv = existing
    ? state.inventory.map((i) => (i.id === spec.id ? { ...i, qty: i.qty + 1 } : i))
    : [
        ...state.inventory,
        {
          id: spec.id,
          name: spec.name,
          digital: Boolean(spec.digital),
          consumable: Boolean(spec.consumable),
          qty: 1,
        },
      ];

  return { state: { ...state, inventory: nextInv }, ok: true };
}

export function useInventoryItem(state: GameState, itemId: string): GameState {
  const spec = SHOP_ITEMS.find((i) => i.id === itemId);
  const existing = state.inventory.find((i) => i.id === itemId);
  if (!spec || !existing || !spec.consumable) return state;

  const nextInv = state.inventory
    .map((i) => (i.id === itemId ? { ...i, qty: i.qty - 1 } : i))
    .filter((i) => i.qty > 0);

  return {
    ...state,
    inventory: nextInv,
    nutricao: Math.min(100, Math.max(0, state.nutricao + (spec.nutritionDelta ?? 0))),
    energia: Math.min(100, Math.max(0, state.energia + (spec.energyDelta ?? 0))),
    vitalidade: Math.min(100, Math.max(0, state.vitalidade + (spec.vitalityDelta ?? 0))),
    esperanca: Math.min(100, state.esperanca + (spec.id === 'peixe' ? 8 : 2)),
    emotion: computeEmotion(state.stress, Math.min(100, state.esperanca + (spec.id === 'peixe' ? 8 : 2))),
  };
}

export function advanceGameTime(state: GameState, deltaMinutes: number): {
  state: GameState;
  glitchQuote: string | null;
} {
  let minute = state.minute + deltaMinutes;
  let hour = state.hour;
  let day = state.day;
  let weather = state.weather;
  let energia = state.energia;
  let nutricao = state.nutricao;
  let higiene = state.higiene;
  let vitalidade = state.vitalidade;
  let stress = state.stress;
  let esperanca = state.esperanca;
  let glitchQuote: string | null = null;
  let threeAmTriggeredDay = state.threeAmTriggeredDay;
  let messages = state.messages;
  let soulScanUnlocked = state.soulScanUnlocked;

  while (minute >= 60) {
    minute -= 60;
    hour += 1;
    energia = Math.max(0, energia - (state.meditating ? 0.5 : 1.9));
    nutricao = Math.max(0, nutricao - 2.3);
    higiene = Math.max(0, higiene - 1.1);
    if (weather === 'chuva' && state.zone === 'mares' && !state.meditating) {
      vitalidade = Math.max(0, vitalidade - 1.6);
    }
    if (hour >= 24) {
      hour = 0;
      day += 1;
      const roll = Math.random();
      weather = roll < 0.25 ? 'nevoeiro' : roll < 0.58 ? 'chuva' : 'sol';
      if (weather === 'nevoeiro') {
        soulScanUnlocked = true;
        glitchQuote = EL_BIEMY_QUOTES[1];
      }
    }
    if (hour === 3 && threeAmTriggeredDay !== day) {
      threeAmTriggeredDay = day;
      soulScanUnlocked = true;
      const msgText = EL_BIEMY_QUOTES[2];
      glitchQuote = msgText;
      messages = [createMessage('El Biemy', msgText, hour, minute, true), ...messages].slice(0, 18);
    }
  }

  if (nutricao <= 5) vitalidade = Math.max(0, vitalidade - 0.12 * deltaMinutes);
  if (energia <= 10) stress = Math.min(100, stress + 0.08 * deltaMinutes);
  if (state.droneAlert) stress = Math.min(100, stress + 0.35 * deltaMinutes);
  if (state.meditating) {
    stress = Math.max(0, stress - 0.4 * deltaMinutes);
    esperanca = Math.min(100, esperanca + 0.25 * deltaMinutes);
  }

  const nextState: GameState = {
    ...state,
    day,
    hour,
    minute,
    weather,
    energia,
    nutricao,
    higiene,
    vitalidade,
    stress,
    esperanca,
    emotion: computeEmotion(stress, esperanca),
    threeAmTriggeredDay,
    soulScanUnlocked,
    messages,
  };

  if (vitalidade <= 0 && !state.activeEnding) {
    nextState.activeEnding = 'reversao';
  }

  return { state: nextState, glitchQuote };
}

export function evaluateEndingCandidate(state: GameState): EndingId {
  const peso = pesoDaAlma(state);
  if (state.mirrorSeen && state.warehouseClueFound && state.soulScanUnlocked && state.lifeNumber >= 2) {
    return 'revelacao';
  }
  if (state.manuelDilemmaDone && state.audacia >= state.integridade + 10) {
    return 'fuga';
  }
  if (state.hasDiploma && peso >= 4 && state.esperanca >= 55) {
    return 'realizacao';
  }
  if (state.lifeNumber >= 3) {
    return 'eterno';
  }
  return 'reversao';
}

export function reincarnateState(prev: GameState, ending: EndingId): GameState {
  const digitalItems = prev.inventory.filter((i) => i.digital);
  const weight = pesoDaAlma(prev);
  const bonusLivs = weight >= 6 ? 35 : 0;
  const bonusInt = weight >= 6 ? 4 : 0;
  const bonusAud = weight <= -6 ? 4 : 0;
  const nextLife = prev.lifeNumber + 1;

  return {
    ...createInitialState(),
    started: true,
    avatarName: prev.avatarName,
    lifeNumber: nextLife,
    livs: 50 + bonusLivs,
    integridade: bonusInt,
    audacia: bonusAud,
    soulScanUnlocked: true,
    hasBackpack: prev.hasBackpack,
    maxSlots: prev.hasBackpack ? 6 : 2,
    inventory: [
      ...digitalItems,
      { id: 'racao', name: 'Ração Sintética', digital: false, consumable: true, qty: 1 },
    ].slice(0, prev.hasBackpack ? 6 : 2),
    pet: prev.pet,
    wantedLevel: bonusAud > 0 ? 1 : 0,
    mirrorSeen: prev.mirrorSeen,
    warehouseClueFound: prev.warehouseClueFound,
    vilaUnlocked: prev.vilaUnlocked,
    memories: [
      ...prev.memories.slice(-6),
      `Vida #${prev.lifeNumber} encerrada (${ending}). Reencarnou na Vida #${nextLife}.`,
    ],
    messages: [
      createMessage(
        'El Biemy',
        `Vida #${nextLife}: "Você não está nascendo. Está voltando." Nada é grátis. Deves-me uma.`,
        8,
        0,
        true
      ),
      ...prev.messages.slice(0, 6),
    ],
    checkpointNote: `Renascido em Casa (Vida #${nextLife}).`,
    xp: prev.xp + 120,
    martialArt: prev.martialArt,
    activeHunterContracts: 0,
    maxHunterContracts: prev.maxHunterContracts,
    factionRep: {
      ...createInitialFactionRep(),
      ordem_da_fenda: Math.max(-100, Math.min(100, Math.round(prev.factionRep.ordem_da_fenda * 0.5) + 10)),
      hunters: Math.max(-100, Math.min(100, Math.round(prev.factionRep.hunters * 0.25))),
    },
  };
}
