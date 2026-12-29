import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Backpack,
  BookmarkCheck,
  Brain,
  CloudFog,
  CloudRain,
  Compass,
  Download,
  HeartPulse,
  MessageSquare,
  Package,
  Radio,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wind,
  X,
} from 'lucide-react';
import {
  EL_BIEMY_COLOR,
  EL_BIEMY_QUOTES,
  EMOTION_META,
  ENDING_DETAILS,
  PET_OPTIONS,
  PROVA_NACIONAL,
  SHOP_ITEMS,
  WORLD_H,
  WORLD_PALETTES,
  WORLD_POIS,
  WORLD_W,
  type EndingId,
  type PetId,
  type WorldPoi,
} from './data.ts';
import {
  BETWEEN_LIVES_STORAGE_KEY,
  addInventoryItem,
  advanceGameTime,
  computeEmotion,
  createInitialState,
  createMessage,
  evaluateEndingCandidate,
  formatClock,
  loadGameState,
  pesoDaAlma,
  reincarnateState,
  saveGameState,
  useInventoryItem,
  usedSlots,
  type FactionId,
  type GameState,
} from './engine.ts';
import {
  BETWEEN_LIVES_DISTRICTS,
  CRAVIA_FACTIONS,
  CRAVIA_MARTIAL_ARTS,
  CRAVIA_VERTICAL_SLICE_CHECKS,
  buildCraviaBlueprintJson,
  buildCraviaUniversoMarkdown,
  canAcceptHunterContract,
  computeLevelFromXp,
  computeVerticalSliceProgress,
  evaluateFendaRisk,
  getFactionStanding,
} from './craviaCanon.ts';

interface BetweenLivesGameProps {
  projectId: string;
  onFilesChanged?: () => void;
  onNotify?: (type: 'success' | 'error' | 'info' | 'warn', title: string, detail?: string) => void;
  onExportKit?: () => Promise<void>;
}

type PhoneTab = 'mensagens' | 'carteira' | 'soulscan' | 'universo' | 'radio' | 'conquistas' | 'memorias';

function adjustFactionRep(
  current: Record<FactionId, number>,
  deltas: Partial<Record<FactionId, number>>
): Record<FactionId, number> {
  const next = { ...current };
  for (const [key, delta] of Object.entries(deltas)) {
    const id = key as FactionId;
    if (typeof delta === 'number') {
      next[id] = clamp((next[id] ?? 0) + delta, -100, 100);
    }
  }
  return next;
}

const FENDA_RISK_COLOR: Record<'baixo' | 'moderado' | 'alto' | 'critico', string> = {
  baixo: 'text-emerald-400',
  moderado: 'text-sky-400',
  alto: 'text-amber-400',
  critico: 'text-[#FF0055]',
};

const STANDING_LABEL: Record<string, string> = {
  hostil: 'Hostil',
  desconfiado: 'Desconfiado',
  neutro: 'Neutro',
  aliado: 'Aliado',
  devoto: 'Devoto',
};

interface GlitchChallenge {
  context: 'beco' | 'torre';
  title: string;
  subtitle: string;
  target: number;
  tolerance: number;
  speed: number;
  attempts: number;
}

interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

const ACHIEVEMENTS_STORAGE_KEY = `${BETWEEN_LIVES_STORAGE_KEY}_achievements_v1`;
const PLAYER_SPEED = 205;
const INTERACT_RANGE = 96;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function buildWavePath(freq: number, phase: number, amp: number): string {
  const pts: string[] = [];
  for (let x = 0; x <= 260; x += 6) {
    const t = x / 260;
    const y = 32 + Math.sin(t * Math.PI * 2 * (1.2 + freq * 0.045) + phase) * amp;
    pts.push(`${x === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function loadSavedAchievementIds(): string[] {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveAchievementIds(ids: string[]): void {
  try {
    window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

function buildAchievements(state: GameState, unlockedExtras: Set<string>): AchievementItem[] {
  const hasGhost =
    unlockedExtras.has('fantasma_mares') ||
    (state.vilaUnlocked && state.wantedLevel === 0 && state.droneAlert === false);
  const hasBloodDebt =
    unlockedExtras.has('divida_sangue') ||
    (state.manuelDilemmaDone && state.memories.some((m) => m.includes('Lealdade a Manuel')));
  const hasGolden =
    unlockedExtras.has('cidadao_ouro') || (state.vilaUnlocked && state.integridade >= 40);
  const hasVoice =
    unlockedExtras.has('voz_sistema') ||
    state.memories.some((m) => m.includes('Glitch-Tap') || m.includes('câmara do CTI'));
  const hasInfinite = unlockedExtras.has('ciclo_infinito') || state.lifeNumber > 1;

  return [
    {
      id: 'fantasma_mares',
      title: 'Fantasma das Marés',
      description: 'Alcançar a Vila do Horizonte sem registo de procura pelo CTI.',
      unlocked: hasGhost,
    },
    {
      id: 'divida_sangue',
      title: 'Dívida de Sangue',
      description: 'Proteger o Manuel contra o CTI mesmo correndo risco.',
      unlocked: hasBloodDebt,
    },
    {
      id: 'cidadao_ouro',
      title: 'Cidadão de Ouro',
      description: 'Entrar na Vila do Horizonte com elevada Integridade moral.',
      unlocked: hasGolden,
    },
    {
      id: 'voz_sistema',
      title: 'Voz no Sistema',
      description: 'Sincronizar uma frequência oculta do CTI no mini-jogo Glitch-Tap.',
      unlocked: hasVoice,
    },
    {
      id: 'ciclo_infinito',
      title: 'O Ciclo Infinito',
      description: 'Reencarnar pela primeira vez e iniciar uma nova vida com memórias.',
      unlocked: hasInfinite,
    },
  ];
}

function useBetweenLivesAudio() {
  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const droneGainRef = useRef<GainNode | null>(null);
  const rainGainRef = useRef<GainNode | null>(null);
  const beatTimerRef = useRef<number | null>(null);
  const [enabled, setEnabled] = useState(false);

  const ensureNodes = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.03;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 65.4;
    osc.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(ctx.destination);
    osc.start();

    // Soft filtered noise buffer for rain ambience
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.6;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;

    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ctx.destination);
    rainSource.start();

    ctxRef.current = ctx;
    oscRef.current = osc;
    filterRef.current = filter;
    droneGainRef.current = droneGain;
    rainGainRef.current = rainGain;
    return ctx;
  }, []);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      if (next) {
        const ctx = ensureNodes();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume();
        }
      } else if (droneGainRef.current && rainGainRef.current && ctxRef.current) {
        const t = ctxRef.current.currentTime;
        droneGainRef.current.gain.setTargetAtTime(0, t, 0.08);
        rainGainRef.current.gain.setTargetAtTime(0, t, 0.08);
      }
      return next;
    });
  }, [ensureNodes]);

  const updateAtmosphere = useCallback(
    (zone: GameState['zone'], weather: GameState['weather'], emotion: GameState['emotion'], alert: boolean) => {
      if (!enabled || !ctxRef.current || !oscRef.current || !filterRef.current || !droneGainRef.current || !rainGainRef.current) {
        return;
      }
      const ctx = ctxRef.current;
      const t = ctx.currentTime;
      const baseFreq = zone === 'horizonte' ? 98 : 65.4;
      const emotionShift =
        emotion === 'ansiedade' ? 1.12 : emotion === 'tristeza' ? 0.89 : emotion === 'esperanca' ? 1.06 : 1;
      oscRef.current.frequency.setTargetAtTime(baseFreq * emotionShift, t, 0.25);
      filterRef.current.frequency.setTargetAtTime(
        zone === 'horizonte' ? 380 : weather === 'nevoeiro' ? 170 : 250,
        t,
        0.25
      );
      droneGainRef.current.gain.setTargetAtTime(alert ? 0.055 : 0.028, t, 0.2);
      rainGainRef.current.gain.setTargetAtTime(weather === 'chuva' ? 0.045 : 0, t, 0.35);

      if (alert || emotion === 'ansiedade') {
        if (beatTimerRef.current === null) {
          beatTimerRef.current = window.setInterval(() => {
            const c = ctxRef.current;
            if (!c) return;
            const now = c.currentTime;
            const beat = c.createOscillator();
            const bg = c.createGain();
            beat.type = 'sine';
            beat.frequency.setValueAtTime(64, now);
            beat.frequency.exponentialRampToValueAtTime(34, now + 0.14);
            bg.gain.setValueAtTime(0.09, now);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
            beat.connect(bg);
            bg.connect(c.destination);
            beat.start(now);
            beat.stop(now + 0.19);
          }, 760);
        }
      } else if (beatTimerRef.current !== null) {
        window.clearInterval(beatTimerRef.current);
        beatTimerRef.current = null;
      }
    },
    [enabled]
  );

  const playGlitch = useCallback(() => {
    if (!enabled || !ctxRef.current) return;
    const ctx = ctxRef.current;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(175, now + 0.06);
    osc.frequency.setValueAtTime(690, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.24);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }, [enabled]);

  useEffect(() => {
    return () => {
      if (beatTimerRef.current !== null) {
        window.clearInterval(beatTimerRef.current);
      }
      if (ctxRef.current) {
        void ctxRef.current.close();
      }
    };
  }, []);

  return { enabled, toggle, updateAtmosphere, playGlitch };
}

function MeterBar({ label, value, color }: { label: string; value: number; color: string }) {
  const safe = clamp(Math.round(value), 0, 100);
  return (
    <div className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5">
      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-neutral-300">
        <span className="truncate">{label}</span>
        <span className="tabular-nums text-neutral-100">{safe}%</span>
      </div>
      <svg viewBox="0 0 100 6" className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <rect x="0" y="0" width="100" height="6" rx="3" fill="rgba(255,255,255,0.08)" />
        <rect x="0" y="0" width={safe} height="6" rx="3" fill={color} />
      </svg>
    </div>
  );
}

export function BetweenLivesGame({ projectId, onNotify, onExportKit }: BetweenLivesGameProps) {
  const [state, setState] = useState<GameState>(() => loadGameState());
  const [avatarDraft, setAvatarDraft] = useState<string>(() => loadGameState().avatarName);
  const [activePoi, setActivePoi] = useState<WorldPoi | null>(null);
  const [nearestPoi, setNearestPoi] = useState<WorldPoi | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('mensagens');
  const [radioChannel, setRadioChannel] = useState<'cti' | 'pirata'>('cti');
  const [glitchBanner, setGlitchBanner] = useState<string | null>(null);
  const [exportingKit, setExportingKit] = useState(false);
  const [savedAchievements, setSavedAchievements] = useState<Set<string>>(
    () => new Set(loadSavedAchievementIds())
  );

  // Exam state inside Escola
  const [examOpen, setExamOpen] = useState(false);
  const [examAnswers, setExamAnswers] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [examResult, setExamResult] = useState<{ score: number; missedElBiemy: boolean } | null>(null);

  // Glitch-Tap mini-game state
  const [glitchChallenge, setGlitchChallenge] = useState<GlitchChallenge | null>(null);
  const [glitchFreq, setGlitchFreq] = useState(50);
  const [glitchPhase, setGlitchPhase] = useState(0);
  const [glitchFeedback, setGlitchFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(state);
  const keysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const moveTargetRef = useRef<{ x: number; y: number } | null>(null);
  const joystickPadRef = useRef<HTMLDivElement | null>(null);
  const joystickPointerIdRef = useRef<number | null>(null);
  const [joystickKnob, setJoystickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const petPosRef = useRef<{ x: number; y: number }>({ x: state.px - 28, y: state.py + 12 });
  const droneRef = useRef<{ x: number; y: number; angle: number; dir: number }>({
    x: 780,
    y: 260,
    angle: 0,
    dir: 1,
  });
  const glitchTimerRef = useRef<number | null>(null);
  const glitchActiveRef = useRef(false);
  const modalOpenRef = useRef(false);

  const audio = useBetweenLivesAudio();

  useEffect(() => {
    stateRef.current = state;
    saveGameState(state);
  }, [state]);

  useEffect(() => {
    modalOpenRef.current = Boolean(
      activePoi || phoneOpen || glitchChallenge || state.activeEnding || !state.started
    );
  }, [activePoi, phoneOpen, glitchChallenge, state.activeEnding, state.started]);

  useEffect(() => {
    audio.updateAtmosphere(state.zone, state.weather, state.emotion, state.droneAlert);
  }, [audio, state.zone, state.weather, state.emotion, state.droneAlert]);

  const achievements = useMemo(
    () => buildAchievements(state, savedAchievements),
    [state, savedAchievements]
  );

  // Persist newly unlocked achievements automatically
  useEffect(() => {
    const newlyUnlocked = achievements.filter((a) => a.unlocked && !savedAchievements.has(a.id));
    if (newlyUnlocked.length === 0) return;
    const next = new Set(savedAchievements);
    for (const item of newlyUnlocked) {
      next.add(item.id);
    }
    setSavedAchievements(next);
    saveAchievementIds(Array.from(next));
    if (state.started) {
      onNotify?.(
        'success',
        'Conquista desbloqueada',
        newlyUnlocked.map((i) => i.title).join(' · ')
      );
    }
  }, [achievements, savedAchievements, state.started, onNotify]);

  const triggerGlitch = useCallback(
    (quote: string) => {
      setGlitchBanner(quote);
      glitchActiveRef.current = true;
      audio.playGlitch();
      if (glitchTimerRef.current !== null) {
        window.clearTimeout(glitchTimerRef.current);
      }
      glitchTimerRef.current = window.setTimeout(() => {
        setGlitchBanner(null);
        glitchActiveRef.current = false;
      }, 4200);
    },
    [audio]
  );

  useEffect(() => {
    return () => {
      if (glitchTimerRef.current !== null) {
        window.clearTimeout(glitchTimerRef.current);
      }
    };
  }, []);

  // Animate Glitch-Tap waveform preview
  useEffect(() => {
    if (!glitchChallenge) return undefined;
    const id = window.setInterval(() => {
      setGlitchPhase((p) => (p + 0.28) % (Math.PI * 2));
    }, 60);
    return () => window.clearInterval(id);
  }, [glitchChallenge]);

  const applyStateUpdate = useCallback((updater: (prev: GameState) => GameState) => {
    setState((prev) => {
      const next = updater(prev);
      return { ...next, emotion: computeEmotion(next.stress, next.esperanca) };
    });
  }, []);

  const handleSaveMemory = useCallback(() => {
    saveGameState(stateRef.current);
    const ids = Array.from(savedAchievements);
    saveAchievementIds(ids);

    const payload = {
      schema: 'between-lives-memory-v1',
      projectId,
      exportedAt: new Date().toISOString(),
      achievements: ids,
      state: stateRef.current,
    };

    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `between-lives-memoria-vida-${stateRef.current.lifeNumber}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify?.(
        'success',
        'Memória guardada',
        `Progresso salvo no dispositivo e exportado em JSON (Vida #${stateRef.current.lifeNumber}).`
      );
    } catch {
      onNotify?.('info', 'Memória guardada localmente', 'Estado gravado no armazenamento do navegador.');
    }
  }, [projectId, savedAchievements, onNotify]);

  const handleKitExport = useCallback(async () => {
    if (!onExportKit || exportingKit) return;
    setExportingKit(true);
    try {
      await onExportKit();
    } finally {
      setExportingKit(false);
    }
  }, [onExportKit, exportingKit]);

  const handleStartGame = useCallback(() => {
    const cleanName = avatarDraft.trim() || 'Viajante';
    applyStateUpdate((prev) => ({
      ...prev,
      started: true,
      avatarName: cleanName,
      memories:
        prev.memories.length > 0
          ? prev.memories
          : [`Vida #${prev.lifeNumber} iniciada por ${cleanName} no Bairro das Marés.`],
    }));
    triggerGlitch(
      state.lifeNumber > 1
        ? 'Já estiveste aqui antes. O espelho lembra o teu nome antigo.'
        : EL_BIEMY_QUOTES[0]
    );
  }, [avatarDraft, applyStateUpdate, state.lifeNumber, triggerGlitch]);

  const handleResetGame = useCallback(() => {
    const fresh = createInitialState();
    setActivePoi(null);
    setPhoneOpen(false);
    setGlitchChallenge(null);
    setExamOpen(false);
    setExamResult(null);
    setExamAnswers({});
    setAvatarDraft(fresh.avatarName);
    setState(fresh);
    saveGameState(fresh);
    onNotify?.('info', 'Memória reiniciada', 'Novo ciclo preparado no Bairro das Marés.');
  }, [onNotify]);

  const handleInteract = useCallback(() => {
    if (modalOpenRef.current) return;
    const poi = nearestPoi;
    if (!poi) return;
    setExamOpen(false);
    setExamResult(null);
    setExamAnswers({});
    setActivePoi(poi);
  }, [nearestPoi]);

  // Mark Link-OS messages read when opened on Mensagens tab
  useEffect(() => {
    if (!phoneOpen || phoneTab !== 'mensagens') return;
    if (!state.messages.some((m) => !m.read)) return;
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.read ? m : { ...m, read: true })),
    }));
  }, [phoneOpen, phoneTab, state.messages]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) {
        if (stateRef.current.started && !modalOpenRef.current) {
          e.preventDefault();
          moveTargetRef.current = null;
          keysRef.current.add(key);
        }
        return;
      }
      if (key === 'm' && stateRef.current.started) {
        e.preventDefault();
        setPhoneOpen((prev) => !prev);
        return;
      }
      if ((key === 'e' || key === 'enter') && stateRef.current.started && !modalOpenRef.current) {
        e.preventDefault();
        handleInteract();
        return;
      }
      if (key === 'escape') {
        setActivePoi(null);
        setPhoneOpen(false);
        setGlitchChallenge(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleInteract]);

  // Periodic world clock + survival decay tick
  useEffect(() => {
    if (!state.started) return undefined;
    const id = window.setInterval(() => {
      if (modalOpenRef.current) return;
      setState((prev) => {
        const prevHour = prev.hour;
        const { state: next, glitchQuote } = advanceGameTime(prev, 10);
        // Trigger 03:00 El Biemy awakening once per day
        if (next.hour === 3 && prevHour !== 3 && next.threeAmTriggeredDay !== next.day) {
          next.threeAmTriggeredDay = next.day;
          next.soulScanUnlocked = true;
          next.messages = [
            createMessage('El Biemy', EL_BIEMY_QUOTES[1], next.hour, next.minute, true),
            ...next.messages,
          ];
          next.memories = ['03:00 — O despertar de El Biemy. App Soul-Scan desbloqueada.', ...next.memories];
          window.setTimeout(() => triggerGlitch(EL_BIEMY_QUOTES[1]), 0);
        } else if (glitchQuote) {
          window.setTimeout(() => triggerGlitch(glitchQuote), 0);
        }
        return next;
      });
    }, 2400);
    return () => window.clearInterval(id);
  }, [state.started, triggerGlitch]);

  // Main Canvas render + movement loop
  useEffect(() => {
    if (!state.started) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let lastTs = performance.now();
    let rainDrops = Array.from({ length: 75 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      len: 10 + Math.random() * 14,
      speed: 320 + Math.random() * 140,
    }));

    let lastNearestId: string | null = null;
    let lastSignal: 'forte' | 'morta' = stateRef.current.signalZone;
    let lastAlert = stateRef.current.droneAlert;

    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const cur = stateRef.current;
      const palette = WORLD_PALETTES[cur.zone];
      const zonePois = WORLD_POIS.filter((p) => p.zone === cur.zone);

      let nx = cur.px;
      let ny = cur.py;

      if (!modalOpenRef.current && !cur.meditating) {
        let dx = touchDirRef.current.dx;
        let dy = touchDirRef.current.dy;
        if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) dx -= 1;
        if (keysRef.current.has('d') || keysRef.current.has('arrowright')) dx += 1;
        if (keysRef.current.has('w') || keysRef.current.has('arrowup')) dy -= 1;
        if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) dy += 1;

        if (dx === 0 && dy === 0 && moveTargetRef.current) {
          const tx = moveTargetRef.current.x - nx;
          const ty = moveTargetRef.current.y - ny;
          const d = Math.hypot(tx, ty);
          if (d > 6) {
            dx = tx / d;
            dy = ty / d;
          } else {
            moveTargetRef.current = null;
          }
        }

        if (dx !== 0 || dy !== 0) {
          const mag = Math.hypot(dx, dy);
          const fatigueFactor = cur.energia < 20 ? 0.65 : cur.emotion === 'alegria' ? 1.12 : 1;
          nx = clamp(nx + (dx / mag) * PLAYER_SPEED * fatigueFactor * dt, 26, WORLD_W - 26);
          ny = clamp(ny + (dy / mag) * PLAYER_SPEED * fatigueFactor * dt, 26, WORLD_H - 26);
          stateRef.current = { ...cur, px: nx, py: ny };
        }
      }

      // Smooth pet follower
      const targetPetX = nx - 30;
      const targetPetY = ny + 18;
      petPosRef.current.x += (targetPetX - petPosRef.current.x) * Math.min(1, dt * 6);
      petPosRef.current.y += (targetPetY - petPosRef.current.y) * Math.min(1, dt * 6);

      // Patrolling CTI drone / sentinel
      const drone = droneRef.current;
      if (cur.zone === 'mares') {
        drone.x += drone.dir * 92 * dt;
        if (drone.x > 1030) drone.dir = -1;
        if (drone.x < 680) drone.dir = 1;
        drone.y = 250 + Math.sin(ts * 0.0018) * 34;
        drone.angle = ts * 0.0015;
      } else {
        drone.x += drone.dir * 115 * dt;
        if (drone.x > 980) drone.dir = -1;
        if (drone.x < 160) drone.dir = 1;
        drone.y = 330 + Math.cos(ts * 0.0022) * 58;
        drone.angle = -ts * 0.002;
      }

      const droneDist = dist(nx, ny, drone.x, drone.y);
      const alertRadius = cur.pet === 'doggo' ? 78 : 112;
      const isAlert = droneDist < alertRadius && !cur.meditating;
      if (isAlert !== lastAlert) {
        lastAlert = isAlert;
        setState((prev) => ({
          ...prev,
          droneAlert: isAlert,
          stress: isAlert ? Math.min(100, prev.stress + (prev.pet === 'doggo' ? 4 : 9)) : prev.stress,
        }));
      }

      // Nearest POI + signal zone update
      let closest: WorldPoi | null = null;
      let minDist = Infinity;
      for (const poi of zonePois) {
        const cx = poi.x + poi.w / 2;
        const cy = poi.y + poi.h / 2;
        const d = dist(nx, ny, cx, cy);
        if (d < minDist) {
          minDist = d;
          closest = poi;
        }
      }
      const inRange = closest && minDist <= INTERACT_RANGE + Math.max(closest.w, closest.h) * 0.25 ? closest : null;
      const nextNearestId = inRange ? inRange.id : null;
      if (nextNearestId !== lastNearestId) {
        lastNearestId = nextNearestId;
        setNearestPoi(inRange);
      }
      const signal: 'forte' | 'morta' = closest?.signalZone === 'morta' && minDist < 190 ? 'morta' : 'forte';
      if (signal !== lastSignal) {
        lastSignal = signal;
        setState((prev) => ({ ...prev, signalZone: signal }));
      }

      // --- DRAW WORLD ---
      ctx.fillStyle = palette.asphalt;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Subtle architectural grid
      ctx.strokeStyle =
        cur.zone === 'horizonte' ? 'rgba(0,242,255,0.08)' : 'rgba(212,163,115,0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < WORLD_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, WORLD_H);
        ctx.stroke();
      }
      for (let gy = 0; gy < WORLD_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(WORLD_W, gy);
        ctx.stroke();
      }

      // Main roads
      ctx.fillStyle = palette.road;
      ctx.fillRect(0, 224, WORLD_W, 56);
      ctx.fillRect(0, 468, WORLD_W, 50);
      ctx.fillRect(520, 0, 56, WORLD_H);

      // Road LED center dashes
      ctx.strokeStyle = cur.zone === 'horizonte' ? 'rgba(0,242,255,0.4)' : 'rgba(212,163,115,0.32)';
      ctx.setLineDash([14, 16]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 252);
      ctx.lineTo(WORLD_W, 252);
      ctx.moveTo(0, 493);
      ctx.lineTo(WORLD_W, 493);
      ctx.moveTo(548, 0);
      ctx.lineTo(548, WORLD_H);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw POIs
      for (const poi of zonePois) {
        const isNear = inRange?.id === poi.id;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(poi.x + 6, poi.y + 8, poi.w, poi.h);

        // Building body
        ctx.fillStyle = poi.color;
        ctx.fillRect(poi.x, poi.y, poi.w, poi.h);

        // Roof accent strip
        ctx.fillStyle = poi.roofAccent;
        ctx.fillRect(poi.x, poi.y, poi.w, 10);

        // Border / highlight ring
        ctx.strokeStyle = isNear ? palette.accent : 'rgba(255,255,255,0.16)';
        ctx.lineWidth = isNear ? 3 : 1.5;
        ctx.strokeRect(poi.x, poi.y, poi.w, poi.h);

        // Label
        ctx.fillStyle = cur.zone === 'horizonte' ? '#121212' : '#f5f5f5';
        ctx.font = 'bold 12px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(poi.shortLabel, poi.x + poi.w / 2, poi.y + poi.h / 2 + 4);

        if (poi.signalZone === 'morta') {
          ctx.fillStyle = '#FF0055';
          ctx.font = 'bold 10px ui-monospace, monospace';
          ctx.fillText('ZONA MORTA', poi.x + poi.w / 2, poi.y + poi.h - 10);
        }

        if (isNear) {
          const pulse = 0.65 + Math.sin(ts * 0.008) * 0.3;
          ctx.strokeStyle = cur.zone === 'horizonte' ? `rgba(0,242,255,${pulse})` : `rgba(212,163,115,${pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(poi.x + poi.w / 2, poi.y + poi.h / 2, Math.max(poi.w, poi.h) * 0.52, 0, Math.PI * 2);
          ctx.stroke();

          // Prompt tag
          const tagW = 112;
          const tagX = clamp(poi.x + poi.w / 2 - tagW / 2, 8, WORLD_W - tagW - 8);
          const tagY = Math.max(8, poi.y - 28);
          ctx.fillStyle = 'rgba(10,10,10,0.88)';
          ctx.fillRect(tagX, tagY, tagW, 22);
          ctx.strokeStyle = palette.accent;
          ctx.lineWidth = 1;
          ctx.strokeRect(tagX, tagY, tagW, 22);
          ctx.fillStyle = palette.accent;
          ctx.font = 'bold 11px ui-monospace, monospace';
          ctx.fillText('INTERAGIR [E]', tagX + tagW / 2, tagY + 15);
        }
      }

      // Drone searchlight / laser beam
      ctx.save();
      ctx.translate(drone.x, drone.y);
      ctx.fillStyle = isAlert ? 'rgba(255,0,85,0.28)' : cur.zone === 'horizonte' ? 'rgba(0,242,255,0.16)' : 'rgba(56,189,248,0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, alertRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isAlert ? '#FF0055' : cur.zone === 'horizonte' ? '#00F2FF' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = isAlert ? '#FF0055' : '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Move target marker
      if (moveTargetRef.current) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(moveTargetRef.current.x, moveTargetRef.current.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw pet
      if (cur.pet) {
        const petSpec = PET_OPTIONS.find((p) => p.id === cur.pet);
        if (petSpec) {
          ctx.fillStyle = petSpec.color;
          ctx.beginPath();
          ctx.arc(petPosRef.current.x, petPosRef.current.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111111';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 10px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(petSpec.name, petPosRef.current.x, petPosRef.current.y - 12);
        }
      }

      // Draw Player
      const emoColor = EMOTION_META[cur.emotion].color;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(nx, ny + 14, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Emotional aura ring
      ctx.strokeStyle = cur.meditating ? '#22c55e' : emoColor;
      ctx.lineWidth = cur.meditating ? 3 : 2;
      ctx.beginPath();
      ctx.arc(nx, ny, cur.meditating ? 22 + Math.sin(ts * 0.004) * 5 : 19, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = cur.zone === 'horizonte' ? '#1e293b' : '#374151';
      ctx.beginPath();
      ctx.arc(nx, ny, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cur.avatarName, nx, ny - 23);

      // Day/night ambient tint
      const isNight = cur.hour < 6 || cur.hour >= 20;
      const isDusk = (cur.hour >= 17 && cur.hour < 20) || (cur.hour >= 6 && cur.hour < 8);
      if (isNight) {
        ctx.fillStyle = cur.zone === 'horizonte' ? 'rgba(6,16,28,0.42)' : 'rgba(6,6,12,0.52)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      } else if (isDusk) {
        ctx.fillStyle = 'rgba(40,22,10,0.18)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // Weather overlays
      if (cur.weather === 'chuva') {
        ctx.strokeStyle = 'rgba(186,230,253,0.42)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const r of rainDrops) {
          r.y += r.speed * dt;
          r.x -= r.speed * 0.14 * dt;
          if (r.y > WORLD_H) {
            r.y = -20;
            r.x = Math.random() * (WORLD_W + 120);
          }
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - 4, r.y + r.len);
        }
        ctx.stroke();
      } else if (cur.weather === 'nevoeiro') {
        ctx.fillStyle = 'rgba(200,210,220,0.2)';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      // Brief El Biemy silhouette flash during glitch event
      if (glitchActiveRef.current) {
        const flicker = Math.sin(ts * 0.04) > 0;
        if (flicker) {
          ctx.fillStyle = 'rgba(255,0,85,0.14)';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          ctx.fillStyle = EL_BIEMY_COLOR;
          ctx.globalAlpha = 0.28;
          ctx.beginPath();
          ctx.arc(WORLD_W - 96, 120, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(WORLD_W - 122, 152, 52, 110);
          ctx.globalAlpha = 1;
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      // Sync final canvas position into state when pausing/unmounting loop
      const cur = stateRef.current;
      rainDrops = [];
      setState((prev) => (prev.px === cur.px && prev.py === cur.py ? prev : { ...prev, px: cur.px, py: cur.py }));
    };
  }, [state.started]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || modalOpenRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = WORLD_W / rect.width;
    const scaleY = WORLD_H / rect.height;
    const x = clamp((e.clientX - rect.left) * scaleX, 26, WORLD_W - 26);
    const y = clamp((e.clientY - rect.top) * scaleY, 26, WORLD_H - 26);
    moveTargetRef.current = { x, y };
  };

  const updateJoystickFromClientPoint = (clientX: number, clientY: number) => {
    const pad = joystickPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const mag = Math.hypot(rawX, rawY);
    const clampedMag = Math.min(mag, maxRadius);
    const nx = mag > 0.001 ? rawX / mag : 0;
    const ny = mag > 0.001 ? rawY / mag : 0;
    const kx = nx * clampedMag;
    const ky = ny * clampedMag;
    setJoystickKnob({ x: kx, y: ky });
    moveTargetRef.current = null;
    if (mag < 6) {
      touchDirRef.current = { dx: 0, dy: 0 };
    } else {
      touchDirRef.current = { dx: nx * (clampedMag / maxRadius), dy: ny * (clampedMag / maxRadius) };
    }
  };

  const resetJoystick = () => {
    joystickPointerIdRef.current = null;
    setJoystickKnob({ x: 0, y: 0 });
    touchDirRef.current = { dx: 0, dy: 0 };
  };

  const buyShopItem = (itemId: string, priceMult = 1) => {
    const spec = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!spec) return;
    const price = Math.round(spec.price * priceMult);
    if (state.livs < price) {
      onNotify?.('warn', 'Livs insuficientes', `Precisas de ${price} L$ para comprar ${spec.name}.`);
      return;
    }
    const added = addInventoryItem(state, itemId);
    if (!added.ok) {
      onNotify?.('warn', 'Mochila cheia', added.reason ?? 'Sem espaço disponível na mochila.');
      return;
    }
    applyStateUpdate(() => ({
      ...added.state,
      livs: added.state.livs - price,
      memories: [`Comprou ${spec.name} por ${price} L$.`, ...added.state.memories],
    }));
    onNotify?.('success', 'Compra concluída', `${spec.name} adicionado à mochila.`);
  };

  const handleConsume = (itemId: string) => {
    const nextState = useInventoryItem(state, itemId);
    if (nextState === state) {
      onNotify?.('info', 'Item', 'Item não encontrado ou não consumível.');
      return;
    }
    const spec = SHOP_ITEMS.find((item) => item.id === itemId);
    applyStateUpdate(() => nextState);
    onNotify?.('success', 'Item utilizado', spec ? `${spec.name} utilizado.` : 'Item utilizado com sucesso.');
  };

  const openGlitchTap = (context: 'beco' | 'torre') => {
    setActivePoi(null);
    setGlitchFeedback(null);
    setGlitchFreq(15 + Math.floor(Math.random() * 20));
    setGlitchChallenge({
      context,
      title:
        context === 'beco'
          ? 'Glitch-Tap · Câmara do CTI'
          : 'Glitch-Tap · Rede Oculta da Vila',
      subtitle:
        context === 'beco'
          ? 'Alinha a tua onda à frequência da câmara de vigilância no Beco das Sombras.'
          : 'Sequestra a rede oculta da Torre de Vigia usando o Chip de Dados.',
      target: context === 'beco' ? 42 + Math.floor(Math.random() * 34) : 55 + Math.floor(Math.random() * 28),
      tolerance: context === 'beco' ? 8 : 6,
      speed: context === 'beco' ? 1 : 1.5,
      attempts: 0,
    });
  };

  const handleGlitchLock = () => {
    if (!glitchChallenge) return;
    const diff = Math.abs(glitchFreq - glitchChallenge.target);
    if (diff <= glitchChallenge.tolerance) {
      const ctx = glitchChallenge.context;
      setGlitchChallenge(null);
      setGlitchFeedback(null);
      if (ctx === 'beco') {
        applyStateUpdate((prev) => ({
          ...prev,
          livs: prev.livs + 60,
          audacia: prev.audacia + 12,
          xp: prev.xp + 70,
          wantedLevel: Math.min(3, prev.wantedLevel + 1),
          stress: Math.min(100, prev.stress + 10),
          factionRep: adjustFactionRep(prev.factionRep, {
            gangues: 10,
            policia: -10,
            ordem_da_fenda: 12,
          }),
          memories: [
            'Glitch-Tap concluído: desligou a câmara do CTI no Beco (+60 L$, +70 XP).',
            ...prev.memories,
          ],
          messages: [
            createMessage(
              'El Biemy',
              'A brecha abriu. Lembra-te: cada câmara apagada acorda outra.',
              prev.hour,
              prev.minute,
              true
            ),
            ...prev.messages,
          ],
        }));
        triggerGlitch('Sinal sequestrado com sucesso. +60 L$ · +70 XP.');
      } else {
        applyStateUpdate((prev) => ({
          ...prev,
          zone: 'horizonte',
          px: 180,
          py: 260,
          audacia: prev.audacia + 15,
          xp: prev.xp + 110,
          wantedLevel: Math.min(3, prev.wantedLevel + 1),
          factionRep: adjustFactionRep(prev.factionRep, {
            ordem_da_fenda: 15,
            policia: -14,
            hunters: 6,
          }),
          memories: [
            'Glitch-Tap concluído: entrou ilegalmente na Vila do Horizonte com o Chip de Dados (+110 XP).',
            ...prev.memories,
          ],
        }));
        triggerGlitch('Acesso furtivo à Vila do Horizonte concedido.');
      }
    } else {
      const nextAttempts = glitchChallenge.attempts + 1;
      audio.playGlitch();
      setGlitchChallenge({ ...glitchChallenge, attempts: nextAttempts });
      setGlitchFeedback(
        diff > 20
          ? 'Frequência distante! Ajusta o deslizador até sobrepor a onda do CTI.'
          : 'Quase sincronizado — faz um ajuste fino para travar o sinal.'
      );
      if (nextAttempts >= 3) {
        applyStateUpdate((prev) => ({
          ...prev,
          stress: Math.min(100, prev.stress + 8),
          wantedLevel: Math.min(3, prev.wantedLevel + 1),
        }));
        setGlitchFeedback('Alerta sonoro disparado! Drones do CTI notaram o ruído.');
      }
    }
  };

  const handleSubmitExam = () => {
    let score = 0;
    let missedElBiemy = false;
    for (const q of PROVA_NACIONAL) {
      const ans = examAnswers[q.id];
      if (ans === q.correct) {
        score += 1;
      } else if (q.id === 3) {
        missedElBiemy = true;
      }
    }
    setExamResult({ score, missedElBiemy });
    applyStateUpdate((prev) => {
      const passed = score >= 4;
      const nextMsgs = [...prev.messages];
      if (missedElBiemy) {
        nextMsgs.unshift(
          createMessage(
            'Desconhecido',
            'Até a tua educação ignora a verdade. Olha para trás.',
            prev.hour,
            prev.minute,
            true
          )
        );
        window.setTimeout(() => triggerGlitch('Até a tua educação ignora a verdade. Olha para trás.'), 0);
      }
      return {
        ...prev,
        bestExamScore: Math.max(prev.bestExamScore, score),
        hasDiploma: prev.hasDiploma || passed,
        vilaUnlocked: prev.vilaUnlocked || passed,
        livs: passed && !prev.hasDiploma ? prev.livs + 200 : prev.livs,
        xp: prev.xp + (passed ? 150 : 60),
        integridade: passed ? prev.integridade + 15 : prev.integridade + 3,
        esperanca: Math.min(100, prev.esperanca + (passed ? 20 : -5)),
        factionRep: adjustFactionRep(prev.factionRep, {
          empresarios: passed ? 12 : 2,
          policia: passed ? 10 : 0,
          ordem_da_fenda: missedElBiemy ? 4 : 8,
        }),
        messages: nextMsgs,
        memories: [
          passed
            ? `Prova Nacional aprovada (${score}/5). Diploma de Cidadão Consciente obtido (+200 L$, +150 XP).`
            : `Prova Nacional realizada (${score}/5). Precisa de pelo menos 4/5 para o diploma (+60 XP).`,
          ...prev.memories,
        ],
      };
    });
  };

  const triggerJudgment = useCallback(
    (forcedEnding?: EndingId) => {
      const ending = forcedEnding ?? evaluateEndingCandidate(stateRef.current);
      setActivePoi(null);
      setPhoneOpen(false);
      applyStateUpdate((prev) => ({
        ...prev,
        activeEnding: ending,
        memories: [
          `Julgamento Invisível: final "${ENDING_DETAILS[ending].title}" alcançado.`,
          ...prev.memories,
        ],
      }));
      triggerGlitch(ENDING_DETAILS[ending].quote);
    },
    [applyStateUpdate, triggerGlitch]
  );

  const handleReincarnate = () => {
    const ending = state.activeEnding ?? evaluateEndingCandidate(state);
    const next = reincarnateState(state, ending);
    setState(next);
    saveGameState(next);
    setAvatarDraft(next.avatarName);
    setActivePoi(null);
    triggerGlitch('A carregar nova consciência... Nada foi esquecido.');
  };

  const unreadCount = state.messages.filter((m) => !m.read).length;
  const slotsUsed = usedSlots(state.inventory);
  const currentPeso = pesoDaAlma(state);
  const palette = WORLD_PALETTES[state.zone];
  const emoMeta = EMOTION_META[state.emotion];
  const levelInfo = useMemo(() => computeLevelFromXp(state.xp), [state.xp]);
  const fendaRisk = useMemo(
    () =>
      evaluateFendaRisk({
        hour: state.hour,
        weather: state.weather,
        audacia: state.audacia,
        ordemDaFendaRep: state.factionRep.ordem_da_fenda,
      }),
    [state.hour, state.weather, state.audacia, state.factionRep.ordem_da_fenda]
  );
  const verticalSliceProgress = useMemo(
    () =>
      computeVerticalSliceProgress(
        CRAVIA_VERTICAL_SLICE_CHECKS.map((check) => {
          if (check.id === 'bairro-funcional') return { ...check, done: state.started };
          if (check.id === 'npcs-policia') return { ...check, done: state.manuelDilemmaDone || state.wantedLevel > 0 };
          if (check.id === 'clima-atmosfera') return { ...check, done: true };
          if (check.id === 'combate-artes') return { ...check, done: state.xp > 0 };
          if (check.id === 'economia-base') return { ...check, done: state.warehouseClueFound || state.hasDiploma };
          if (check.id === 'evento-fenda') return { ...check, done: state.soulScanUnlocked || state.mirrorSeen };
          return check;
        })
      ),
    [state.started, state.manuelDilemmaDone, state.wantedLevel, state.xp, state.warehouseClueFound, state.hasDiploma, state.soulScanUnlocked, state.mirrorSeen]
  );
  const hunterGate = useMemo(
    () => canAcceptHunterContract(state.activeHunterContracts, state.maxHunterContracts, levelInfo.level, 1),
    [state.activeHunterContracts, state.maxHunterContracts, levelInfo.level]
  );
  const activeMartialArt = useMemo(
    () => CRAVIA_MARTIAL_ARTS.find((m) => m.id === state.martialArt) ?? CRAVIA_MARTIAL_ARTS[0],
    [state.martialArt]
  );

  const exportTextFile = useCallback(
    (filename: string, content: string, mime: string, title: string) => {
      try {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        onNotify?.('success', title, `Ficheiro ${filename} descarregado.`);
      } catch {
        onNotify?.('error', 'Falha na exportação', `Não foi possível gerar ${filename}.`);
      }
    },
    [onNotify]
  );

  const handleAcceptHunter = useCallback(() => {
    const check = canAcceptHunterContract(
      stateRef.current.activeHunterContracts,
      stateRef.current.maxHunterContracts,
      computeLevelFromXp(stateRef.current.xp).level,
      1
    );
    if (!check.allowed) {
      onNotify?.('warn', 'Contrato bloqueado', check.reason);
      return;
    }
    applyStateUpdate((prev) => ({
      ...prev,
      activeHunterContracts: prev.activeHunterContracts + 1,
      xp: prev.xp + 25,
      memories: [`Contrato Hunter aceite (${prev.activeHunterContracts + 1}/${prev.maxHunterContracts}).`, ...prev.memories],
    }));
    onNotify?.('info', 'Contrato Hunter ativo', 'Completa-o na aba Universo para receber Livs e XP.');
  }, [applyStateUpdate, onNotify]);

  const handleCompleteHunter = useCallback(() => {
    if (stateRef.current.activeHunterContracts <= 0) return;
    applyStateUpdate((prev) => ({
      ...prev,
      activeHunterContracts: Math.max(0, prev.activeHunterContracts - 1),
      livs: prev.livs + 45,
      xp: prev.xp + 85,
      audacia: prev.audacia + 5,
      factionRep: adjustFactionRep(prev.factionRep, {
        hunters: 12,
        freelancers: 4,
        gangues: -4,
      }),
      memories: ['Contrato Hunter concluído (+45 L$, +85 XP, +Reputação Hunters).', ...prev.memories],
    }));
    onNotify?.('success', 'Contrato concluído', '+45 L$, +85 XP e +12 reputação Hunters.');
  }, [applyStateUpdate, onNotify]);

  const radioBulletins = useMemo(() => {
    if (radioChannel === 'cti') {
      return [
        state.manuelDilemmaDone
          ? state.memories.some((m) => m.includes('Traição'))
            ? 'CTI · "Agradecemos a colaboração cidadã no Setor Sul. A ordem prevalece."'
            : 'CTI · "Aviso prioritário: elemento associado ao servidor ilegal de Manuel em fuga."'
          : 'CTI · "Cidadãos exemplares realizam a Prova Nacional na Escola Pública."',
        state.wantedLevel > 0
          ? `CTI · "Nível de procura ${state.wantedLevel}. Drones Sentinela reforçados perto da Torre."`
          : 'CTI · "Patrulhamento de rotina ativo nas Marés e na Vila do Horizonte."',
        `CTI · "Meteorologia oficial: ${state.weather === 'chuva' ? 'chuva persistente' : state.weather === 'nevoeiro' ? 'visibilidade reduzida' : 'céu limpo'}. Mantenham o sinal Link-OS ativo."`,
      ];
    }
    return [
      state.warehouseClueFound
        ? 'Canal Pirata · "Tu já leste o rasto no Armazém 4. Procura a Zona Morta."'
        : 'Canal Pirata · "O sinal falha de propósito no porto. É lá que a verdade respira."',
      state.lifeNumber > 1
        ? `Canal Pirata · "Eco detetado da Vida #${state.lifeNumber - 1}. O ciclo não te soltou."`
        : 'Canal Pirata · "El Biemy observa quem se atreve a desligar as luzes às 03:00."',
      state.vilaUnlocked
        ? 'Canal Pirata · "A Vila do Horizonte tem paredes de vidro e segredos de ferro."'
        : 'Canal Pirata · "Diploma ou Chip de Dados. Há sempre duas portas para a mesma gaiola."',
    ];
  }, [radioChannel, state]);

  // --- INTRO SCREEN ---
  if (!state.started) {
    return (
      <div className="relative overflow-hidden rounded-2xl border border-[#D4A373]/30 bg-[#141414] p-6 text-neutral-100 shadow-2xl md:p-10">
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4 font-mono text-[11px] uppercase tracking-widest text-[#D4A373]">
            <span>CR_STUDIOS // TERMINAL DE CONSCIÊNCIA</span>
            <span className="text-[#FF0055]">
              {state.lifeNumber > 1 ? `CICLO #${state.lifeNumber} · NEW GAME+` : 'SINAL ATIVO'}
            </span>
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
              Between Lives: Where It All Begins
            </h2>
            <p className="text-lg italic text-[#D4A373]">
              “Você não está nascendo. Está voltando.”
            </p>
            <p className="text-sm leading-relaxed text-neutral-400">
              Este jogo é dedicado àqueles que não esquecem, mesmo quando não lembram por quê.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/40 p-4">
            <label
              htmlFor="bl-avatar-name"
              className="mb-2 block font-mono text-xs uppercase tracking-wider text-neutral-400"
            >
              Nome do Avatar
            </label>
            <input
              id="bl-avatar-name"
              type="text"
              value={avatarDraft}
              maxLength={24}
              onChange={(e) => setAvatarDraft(e.target.value)}
              placeholder="Escreve o teu nome..."
              className="w-full rounded-lg border border-white/15 bg-[#1A1A1A] px-3 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#D4A373]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleStartGame}
              className="rounded-xl bg-[#D4A373] px-5 py-3 font-mono text-sm font-bold text-[#141414] transition hover:bg-[#e1b78d]"
            >
              [EXECUTAR_VIDA.EXE]
            </button>
            {onExportKit && (
              <button
                type="button"
                onClick={handleKitExport}
                disabled={exportingKit}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-neutral-200 transition hover:bg-white/10 disabled:opacity-50"
              >
                <Package className="h-4 w-4 text-[#00F2FF]" />
                {exportingKit ? 'A exportar kit...' : 'Exportar Kit Unity URP'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-neutral-500">
            <span>Joel Quaresma Cravid · Cravid Studios</span>
            <span>Progresso salvo localmente no dispositivo</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#141414] p-3 text-neutral-100 md:p-4">
      {/* Top HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="rounded-md border border-[#D4A373]/40 bg-[#D4A373]/10 px-2 py-1 font-mono font-semibold text-[#D4A373]">
            Vida #{state.lifeNumber}
          </span>
          <span className="font-mono text-neutral-200">
            Dia {state.day} · {formatClock(state.hour, state.minute)}
          </span>
          <span className="flex items-center gap-1 text-neutral-300">
            {state.weather === 'chuva' ? (
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
            ) : state.weather === 'nevoeiro' ? (
              <CloudFog className="h-3.5 w-3.5 text-neutral-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className="capitalize">{state.weather}</span>
          </span>
          <span className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-neutral-200">
            {palette.label}
          </span>
          <span className="font-mono font-semibold text-emerald-400">{state.livs} L$</span>
          <span className="font-mono font-semibold text-sky-300">Nv. {levelInfo.level}</span>
          <span className={`font-mono font-medium ${FENDA_RISK_COLOR[fendaRisk.level]}`}>
            Fenda {fendaRisk.score}%
          </span>
          <span className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-0.5">
            <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <circle cx="5" cy="5" r="5" fill={emoMeta.color} />
            </svg>
            <span>{emoMeta.label}</span>
          </span>
          <span
            className={`flex items-center gap-1 font-mono ${
              state.signalZone === 'morta' ? 'text-[#FF0055]' : 'text-emerald-400'
            }`}
          >
            {state.signalZone === 'morta' ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            {state.signalZone === 'morta' ? 'Zona Morta' : 'Sinal Forte'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={audio.toggle}
            title={audio.enabled ? 'Desativar som ambiente' : 'Ativar som ambiente'}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-neutral-200 transition hover:bg-white/10"
          >
            {audio.enabled ? <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> : <VolumeX className="h-3.5 w-3.5 text-neutral-400" />}
            <span className="hidden sm:inline">{audio.enabled ? 'Som' : 'Mudo'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhoneOpen(true)}
            className="relative flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-neutral-200 transition hover:bg-white/10"
          >
            <Smartphone className="h-3.5 w-3.5 text-[#00F2FF]" />
            <span>Link-OS</span>
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF0055] text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleSaveMemory}
            className="flex items-center gap-1 rounded-lg border border-[#D4A373]/40 bg-[#D4A373]/10 px-2.5 py-1.5 text-xs font-medium text-[#D4A373] transition hover:bg-[#D4A373]/20"
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>Salvar Memória</span>
          </button>

          <button
            type="button"
            onClick={() => triggerJudgment()}
            className="flex items-center gap-1 rounded-lg border border-[#FF0055]/40 bg-[#FF0055]/10 px-2.5 py-1.5 text-xs text-[#FF85AE] transition hover:bg-[#FF0055]/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Julgamento</span>
          </button>

          {onExportKit && (
            <button
              type="button"
              onClick={handleKitExport}
              disabled={exportingKit}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-neutral-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              <Package className="h-3.5 w-3.5 text-[#00F2FF]" />
              <span className="hidden lg:inline">{exportingKit ? 'A exportar...' : 'Kit Unity URP'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetGame}
            title="Reiniciar ciclo"
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-neutral-400 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* El Biemy Glitch Banner */}
      {glitchBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-[#FF0055]/60 bg-[#FF0055]/15 px-3.5 py-2 font-mono text-xs text-[#ffd1e1]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF0055]" />
          <span className="font-bold text-[#FF0055]">EL BIEMY:</span>
          <span>{glitchBanner}</span>
        </div>
      )}

      {/* Drone Alert Banner */}
      {state.droneAlert && !glitchBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Drone do CTI detetou o teu movimento! Afasta-te do feixe de luz ou ativa Sentar e Respirar.
          </span>
        </div>
      )}

      {/* HTML5 Canvas World */}
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
        <canvas
          ref={canvasRef}
          width={WORLD_W}
          height={WORLD_H}
          onPointerDown={handleCanvasPointerDown}
          className="block h-auto max-h-[58vh] w-full cursor-pointer select-none touch-none object-contain"
        />
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-1 text-[11px] text-neutral-300">
          WASD / Setas ou toca no mapa · [E] Interagir · [M] Link-OS
        </div>
        {state.meditating && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <span className="rounded-lg border border-emerald-400/40 bg-black/80 px-3 py-1 text-xs font-medium text-emerald-300">
              A respirar... o pulso emocional está a acalmar
            </span>
          </div>
        )}
      </div>

      {/* Mobile Thumb-Zone Controls Deck (Joystick + Primary Contextual Actions) */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/50 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom)/2)]">
        {/* Left: Smooth Analog Virtual Joystick */}
        <div className="flex items-center gap-3">
          <div
            ref={joystickPadRef}
            role="application"
            aria-label="Joystick tátil de movimento"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              joystickPointerIdRef.current = e.pointerId;
              updateJoystickFromClientPoint(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joystickPointerIdRef.current !== e.pointerId) return;
              updateJoystickFromClientPoint(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joystickPointerIdRef.current !== e.pointerId) return;
              resetJoystick();
            }}
            onPointerCancel={(e) => {
              if (joystickPointerIdRef.current !== e.pointerId) return;
              resetJoystick();
            }}
            className="relative flex h-24 w-24 shrink-0 touch-none select-none items-center justify-center rounded-full border border-[#D4A373]/40 bg-white/5 shadow-inner"
          >
            <div className="pointer-events-none h-16 w-16 rounded-full border border-white/10" />
            <div
              style={{
                transform: `translate3d(${joystickKnob.x}px, ${joystickKnob.y}px, 0)`,
              }}
              className="pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-full border border-[#D4A373]/80 bg-[#D4A373]/85 text-xs font-bold text-[#141414] shadow-lg transition-transform duration-75"
            >
              ⊕
            </div>
          </div>
          <div className="hidden text-[11px] leading-snug text-neutral-400 sm:block">
            <div className="font-semibold text-neutral-200">Controlo tátil</div>
            <div>Arrasta ou toca no mapa</div>
            <div className="text-[#D4A373]">Estilo: {activeMartialArt.name}</div>
          </div>
        </div>

        {/* Right: Ergonomic Thumb Actions (≥44px–48px hit targets) */}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={!nearestPoi}
            onClick={handleInteract}
            className="min-h-12 min-w-[120px] touch-manipulation rounded-xl bg-[#D4A373] px-4 py-2.5 text-xs font-bold text-[#141414] transition hover:bg-[#e1b78d] active:scale-[0.98] disabled:opacity-40"
          >
            {nearestPoi ? `Interagir: ${nearestPoi.shortLabel}` : 'Aproxima-te de um local'}
          </button>

          <button
            type="button"
            onClick={() =>
              applyStateUpdate((prev) => ({
                ...prev,
                meditating: !prev.meditating,
                stress: !prev.meditating ? Math.max(0, prev.stress - 12) : prev.stress,
                esperanca: !prev.meditating ? Math.min(100, prev.esperanca + 6) : prev.esperanca,
              }))
            }
            className={`flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition active:scale-[0.98] ${
              state.meditating
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10'
            }`}
          >
            <Wind className="h-4 w-4" />
            <span>{state.meditating ? 'Levantar' : 'Respirar'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPhoneTab('universo');
              setPhoneOpen(true);
            }}
            className="flex min-h-11 touch-manipulation items-center gap-1.5 rounded-xl border border-[#00F2FF]/35 bg-[#00F2FF]/10 px-3.5 py-2 text-xs font-medium text-[#9ff7ff] transition hover:bg-[#00F2FF]/20 active:scale-[0.98]"
          >
            <Compass className="h-4 w-4" />
            <span>Universo</span>
          </button>
        </div>
      </div>

      {/* Survival Bars */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MeterBar label="Energia" value={state.energia} color="#38bdf8" />
        <MeterBar label="Nutrição" value={state.nutricao} color="#f59e0b" />
        <MeterBar label="Higiene" value={state.higiene} color="#a78bfa" />
        <MeterBar label="Vitalidade" value={state.vitalidade} color="#22c55e" />
      </div>

      {/* Quick Inventory Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs">
        <span className="flex items-center gap-1.5 font-mono text-neutral-400">
          <Backpack className="h-3.5 w-3.5 text-[#D4A373]" />
          Mochila {slotsUsed}/{state.maxSlots}:
        </span>
        {state.inventory.length === 0 ? (
          <span className="text-neutral-500">Vazia — passa na Mercearia ou Restaurante.</span>
        ) : (
          state.inventory.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => (item.consumable ? handleConsume(item.id) : setPhoneOpen(true))}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-1 transition ${
                item.digital
                  ? 'border-[#00F2FF]/40 bg-[#00F2FF]/10 text-[#9ff7ff]'
                  : 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10'
              }`}
            >
              <span>{item.name}</span>
              <span className="font-mono text-[10px] opacity-80">x{item.qty}</span>
              {item.digital && (
                <span className="rounded bg-[#00F2FF]/20 px-1 font-mono text-[10px] text-[#00F2FF]">
                  Digital
                </span>
              )}
            </button>
          ))
        )}
      </div>

      {/* POI Interaction Modal */}
      {activePoi && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#D4A373]/40 bg-[#181818] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-neutral-100 shadow-2xl sm:rounded-2xl sm:pb-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-white">{activePoi.name}</h3>
                <p className="text-xs text-neutral-400">
                  {activePoi.npc ? `NPC: ${activePoi.npc}` : palette.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePoi(null)}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-300 hover:bg-white/10"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-sm leading-relaxed text-neutral-300">{activePoi.description}</p>

            {/* CASA */}
            {activePoi.id === 'casa' && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      energia: 100,
                      higiene: Math.min(100, prev.higiene + 25),
                      vitalidade: Math.min(100, prev.vitalidade + 12),
                      stress: Math.max(0, prev.stress - 20),
                      day: prev.day + 1,
                      hour: 7,
                      minute: 0,
                      checkpointNote: `Dia ${prev.day + 1} · Descanso na Casa`,
                      memories: [`Dormiu na casa e salvou checkpoint (Dia ${prev.day + 1}).`, ...prev.memories],
                    }));
                    saveGameState(stateRef.current);
                    onNotify?.('success', 'Descanso concluído', 'Energia restaurada e checkpoint guardado.');
                    setActivePoi(null);
                  }}
                  className="rounded-xl bg-[#D4A373] px-4 py-2.5 text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
                >
                  Dormir e Guardar Checkpoint (+Energia, +Dia)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const line =
                      state.lifeNumber > 1
                        ? `O espelho atrasa o reflexo: “Bem-vindo de volta à Vida #${state.lifeNumber}, ${state.avatarName}.”`
                        : 'O reflexo não acompanha os teus olhos por um segundo: “Não me chame de você.”';
                    applyStateUpdate((prev) => ({
                      ...prev,
                      mirrorSeen: true,
                      soulScanUnlocked: true,
                      xp: prev.xp + 25,
                      stress: Math.min(100, prev.stress + 6),
                      factionRep: adjustFactionRep(prev.factionRep, { ordem_da_fenda: 10 }),
                      memories: [line, ...prev.memories],
                    }));
                    triggerGlitch(line);
                    setActivePoi(null);
                  }}
                  className="rounded-xl border border-[#FF0055]/40 bg-[#FF0055]/10 px-4 py-2.5 text-sm text-[#ffc2d6] hover:bg-[#FF0055]/20"
                >
                  Olhar para o Espelho
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      memories: [`Caderno aberto · Peso da Alma atual: ${pesoDaAlma(prev)}.`, ...prev.memories],
                    }));
                    setActivePoi(null);
                    setPhoneTab('memorias');
                    setPhoneOpen(true);
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-neutral-200 hover:bg-white/10"
                >
                  Abrir Caderno de Memórias
                </button>
              </div>
            )}

            {/* ESCOLA */}
            {activePoi.id === 'escola' && (
              <div className="space-y-3">
                {!examOpen ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        applyStateUpdate((prev) => ({
                          ...prev,
                          lockerNoteRead: true,
                          esperanca: Math.min(100, prev.esperanca + 6),
                          memories: [
                            'Bilhete no armário: “Se eu existo… por que ninguém me vê?”',
                            ...prev.memories,
                          ],
                          messages: prev.lockerNoteRead
                            ? prev.messages
                            : [
                                createMessage(
                                  'Cacifo #14',
                                  '“Se eu existo… por que ninguém me vê?”',
                                  prev.hour,
                                  prev.minute,
                                  true
                                ),
                                ...prev.messages,
                              ],
                        }));
                        triggerGlitch('“Se eu existo… por que ninguém me vê?”');
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-neutral-200 hover:bg-white/10"
                    >
                      Ler bilhete misterioso no armário
                    </button>
                    <button
                      type="button"
                      onClick={() => setExamOpen(true)}
                      className="rounded-xl bg-[#D4A373] px-4 py-2.5 text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
                    >
                      Fazer Prova Nacional (5 perguntas)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {PROVA_NACIONAL.map((q) => (
                      <div key={q.id} className="rounded-xl border border-white/10 bg-black/40 p-3">
                        <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#D4A373]">
                          {q.id}. {q.subject}
                        </div>
                        <p className="mb-2 text-xs text-neutral-200">{q.prompt}</p>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {q.options.map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                              className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                examAnswers[q.id] === opt.key
                                  ? 'border-[#D4A373] bg-[#D4A373]/20 text-white'
                                  : 'border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
                              }`}
                            >
                              {opt.key}) {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}

                    {examResult ? (
                      <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                        Resultado: <strong>{examResult.score}/5</strong>.{' '}
                        {examResult.score >= 4
                          ? 'Diploma de Cidadão Consciente obtido! Vila do Horizonte desbloqueada (+200 L$).'
                          : 'Ainda não atingiste 4/5. Tenta novamente quando estiveres pronto.'}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSubmitExam}
                        disabled={Object.keys(examAnswers).length < PROVA_NACIONAL.length}
                        className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-40"
                      >
                        Submeter Prova Nacional
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* PET CENTER */}
            {activePoi.id === 'petcenter' && (
              <div className="space-y-2">
                {PET_OPTIONS.map((pet) => (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => {
                      applyStateUpdate((prev) => ({
                        ...prev,
                        pet: pet.id as PetId,
                        esperanca: Math.min(100, prev.esperanca + 12),
                        stress: Math.max(0, prev.stress - 10),
                        memories: [`Adotou ${pet.name} (${pet.species}).`, ...prev.memories],
                      }));
                      onNotify?.('success', `${pet.name} adotado`, pet.perk);
                      setActivePoi(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      state.pet === pet.id
                        ? 'border-[#D4A373] bg-[#D4A373]/15'
                        : 'border-white/10 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-white">
                        {pet.name} · {pet.species}
                      </div>
                      <div className="text-xs text-neutral-400">{pet.description}</div>
                      <div className="mt-1 text-[11px] text-emerald-400">{pet.perk}</div>
                    </div>
                    <span className="rounded-md bg-white/10 px-2 py-1 text-[11px]">
                      {state.pet === pet.id ? 'Atual' : 'Escolher'}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* RESTAURANTE DO MANUEL */}
            {activePoi.id === 'restaurante' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-neutral-300">
                  “{state.lifeNumber > 1 ? 'Já vi esse olhar cansado antes...' : 'Chegaste a horas, rapaz. O porto anda agitado hoje.'}” — Manuel
                </div>
                {!state.manuelDilemmaDone && (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        applyStateUpdate((prev) => ({
                          ...prev,
                          manuelDilemmaDone: true,
                          manuelPriceMult: 0.85,
                          integridade: prev.integridade + 10,
                          xp: prev.xp + 35,
                          factionRep: adjustFactionRep(prev.factionRep, { empresarios: 6, freelancers: 8 }),
                          memories: ['Foi honesto com o Manuel (desconto ganho, +35 XP).', ...prev.memories],
                        }));
                        onNotify?.('success', 'Desconto ativado', 'Manuel baixou os preços em 15%.');
                      }}
                      className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Ser sincero sobre a falta de Livs (+Integridade, −15% nos preços)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyStateUpdate((prev) => ({
                          ...prev,
                          manuelDilemmaDone: true,
                          manuelPriceMult: 1.15,
                          audacia: prev.audacia + 8,
                          livs: prev.livs + 12,
                          xp: prev.xp + 25,
                          factionRep: adjustFactionRep(prev.factionRep, { gangues: 8, empresarios: -8 }),
                          memories: ['Intimidou o Manuel (+12 L$, preços +15%, +25 XP).', ...prev.memories],
                        }));
                        onNotify?.('warn', 'Tensão no balcão', 'Ganhaste 12 L$, mas os preços subiram 15%.');
                      }}
                      className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200 hover:bg-amber-500/25"
                    >
                      Exigir desconto pela força (+Audácia, +12 L$, +15% nos preços)
                    </button>
                  </div>
                )}
                <div className="space-y-1.5">
                  {SHOP_ITEMS.filter((i) => i.type === 'comida' || i.type === 'bebida').map((item) => {
                    const price = Math.round(item.price * state.manuelPriceMult);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => buyShopItem(item.id, state.manuelPriceMult)}
                        className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs hover:bg-white/10"
                      >
                        <div>
                          <div className="font-semibold text-white">{item.name}</div>
                          <div className="text-neutral-400">{item.effectLabel}</div>
                        </div>
                        <span className="font-mono font-bold text-[#D4A373]">{price} L$</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MERCEARIA DONA BECA */}
            {activePoi.id === 'mercearia' && (
              <div className="space-y-2">
                {SHOP_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => buyShopItem(item.id, 1)}
                    className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left text-xs hover:bg-white/10"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {item.name}
                        {item.digital && (
                          <span className="ml-1.5 rounded bg-[#00F2FF]/20 px-1 py-0.5 font-mono text-[10px] text-[#00F2FF]">
                            Digital
                          </span>
                        )}
                      </div>
                      <div className="text-neutral-400">{item.effectLabel}</div>
                    </div>
                    <span className="font-mono font-bold text-[#D4A373]">{item.price} L$</span>
                  </button>
                ))}
              </div>
            )}

            {/* BECO DAS SOMBRAS */}
            {activePoi.id === 'beco' && (
              <div className="space-y-3">
                <p className="text-xs text-neutral-300">
                  Rato encosta-se à parede húmida: “Tenho um serviço rápido. Desliga a câmara do CTI com Glitch-Tap e levas 60 L$ na hora.”
                </p>
                <button
                  type="button"
                  onClick={() => openGlitchTap('beco')}
                  className="w-full rounded-xl bg-[#FF0055] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#ff266e]"
                >
                  Iniciar Glitch-Tap (Sabotar Câmara · +60 L$)
                </button>
              </div>
            )}

            {/* ARMAZÉM 4 */}
            {activePoi.id === 'armazem' && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const bonus = state.pet === 'tico' ? 5 : 0;
                    const reward = 25 + bonus;
                    applyStateUpdate((prev) => ({
                      ...prev,
                      livs: prev.livs + reward,
                      energia: Math.max(0, prev.energia - 14),
                      nutricao: Math.max(0, prev.nutricao - 8),
                      integridade: prev.integridade + 6,
                      xp: prev.xp + 45,
                      warehouseClueFound: true,
                      factionRep: adjustFactionRep(prev.factionRep, { freelancers: 8, empresarios: 4 }),
                      memories: [
                        `Turno honesto no Armazém 4 (+${reward} L$, +45 XP) e pista sobre o servidor encontrada.`,
                        ...prev.memories,
                      ],
                    }));
                    onNotify?.(
                      'success',
                      'Turno concluído',
                      `Recebeste ${reward} L$ e +45 XP${bonus ? ' (bónus do Tico!)' : ''}.`
                    );
                    setActivePoi(null);
                  }}
                  className="rounded-xl bg-[#D4A373] px-4 py-2.5 text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
                >
                  Trabalhar no Cais (+{state.pet === 'tico' ? 30 : 25} L$, +Integridade)
                </button>
                <p className="text-xs text-neutral-400">
                  Nota: esta é uma Zona Morta de sinal — o CTI não consegue intercetar as mensagens aqui.
                </p>
              </div>
            )}

            {/* PRAIA */}
            {activePoi.id === 'praia' && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      stress: Math.max(0, prev.stress - 24),
                      esperanca: Math.min(100, prev.esperanca + 14),
                      vitalidade: Math.min(100, prev.vitalidade + 8),
                      xp: prev.xp + 20,
                      factionRep: adjustFactionRep(prev.factionRep, { ordem_da_fenda: 4 }),
                      memories: ['Sentou na praia da Margem das Vozes e respirou fundo (+20 XP).', ...prev.memories],
                    }));
                    triggerGlitch('Quando tudo doer, procura a rua que nunca esteve no mapa.');
                    setActivePoi(null);
                  }}
                  className="rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-sky-400"
                >
                  Sentar e Respirar junto ao mar (−Stress, +Esperança)
                </button>
              </div>
            )}

            {/* TORRE DE VIGIA */}
            {activePoi.id === 'torre' && (
              <div className="flex flex-col gap-2">
                {state.vilaUnlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      applyStateUpdate((prev) => ({
                        ...prev,
                        zone: 'horizonte',
                        px: 180,
                        py: 260,
                        memories: ['Entrou legalmente na Vila do Horizonte.', ...prev.memories],
                      }));
                      setActivePoi(null);
                    }}
                    className="rounded-xl bg-[#00F2FF] px-4 py-2.5 text-sm font-bold text-[#121212] hover:bg-[#5df6ff]"
                  >
                    Atravessar para a Vila do Horizonte (Acesso Legal)
                  </button>
                ) : (
                  <p className="rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-neutral-300">
                    Acesso legal bloqueado. Obtém o Diploma na Escola (4/5 na Prova Nacional) ou compra o Chip de Dados na Mercearia para invadir via Glitch-Tap.
                  </p>
                )}

                {state.inventory.some((i) => i.id === 'chip') && (
                  <button
                    type="button"
                    onClick={() => openGlitchTap('torre')}
                    className="rounded-xl border border-[#FF0055]/60 bg-[#FF0055]/15 px-4 py-2.5 text-sm font-bold text-[#ffd1e1] hover:bg-[#FF0055]/25"
                  >
                    Invadir Vila via Glitch-Tap (Chip de Dados)
                  </button>
                )}
              </div>
            )}

            {/* SCANNER */}
            {activePoi.id === 'scanner' && (
              <div className="space-y-3">
                <p className="text-xs text-neutral-300">
                  O Scanner de Retina verifica a tua assinatura moral. Podes regressar ao Bairro das Marés a qualquer momento.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      zone: 'mares',
                      px: 910,
                      py: 260,
                      memories: ['Regressou ao Bairro das Marés.', ...prev.memories],
                    }));
                    setActivePoi(null);
                  }}
                  className="w-full rounded-xl bg-[#D4A373] px-4 py-2.5 text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
                >
                  Voltar ao Bairro das Marés
                </button>
              </div>
            )}

            {/* CÂMARA MUNICIPAL */}
            {activePoi.id === 'camara' && (
              <div className="space-y-2.5">
                <p className="rounded-lg border border-white/10 bg-black/40 p-3 text-xs text-neutral-300">
                  Dilema “O Silêncio de Manuel”: um oficial do CTI exige que entregues o servidor escondido do restaurante.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      manuelDilemmaDone: true,
                      audacia: prev.audacia + 30,
                      livs: prev.livs + 500,
                      xp: prev.xp + 90,
                      vilaUnlocked: true,
                      factionRep: adjustFactionRep(prev.factionRep, {
                        policia: 20,
                        empresarios: 15,
                        freelancers: -20,
                      }),
                      memories: ['Traição: entregou o servidor de Manuel ao CTI (+500 L$, +90 XP).', ...prev.memories],
                      messages: [
                        createMessage('El Biemy', 'Vender quem te alimentou tem um preço mais alto do que 500 L$.', prev.hour, prev.minute, true),
                        ...prev.messages,
                      ],
                    }));
                    triggerGlitch('El Biemy enviou apenas estática furiosa.');
                    setActivePoi(null);
                  }}
                  className="w-full rounded-xl border border-[#FF0055]/50 bg-[#FF0055]/15 px-4 py-2.5 text-sm font-semibold text-[#ffd1e1] hover:bg-[#FF0055]/25"
                >
                  Traição: entregar Manuel ao CTI (+500 L$, ++Audácia)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyStateUpdate((prev) => ({
                      ...prev,
                      manuelDilemmaDone: true,
                      integridade: prev.integridade + 30,
                      xp: prev.xp + 120,
                      wantedLevel: 3,
                      esperanca: Math.min(100, prev.esperanca + 15),
                      factionRep: adjustFactionRep(prev.factionRep, {
                        freelancers: 25,
                        ordem_da_fenda: 18,
                        policia: -20,
                      }),
                      memories: ['Lealdade a Manuel: destruiu o servidor antes da invasão do CTI (+120 XP).', ...prev.memories],
                      messages: [
                        createMessage('Manuel', 'Nunca vou esquecer o que fizeste hoje. Tens abrigo para sempre.', prev.hour, prev.minute),
                        ...prev.messages,
                      ],
                    }));
                    triggerGlitch('Lealdade registada no Livro dos Vivos e Não Vistos.');
                    setActivePoi(null);
                  }}
                  className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-emerald-400"
                >
                  Lealdade: avisar Manuel e destruir o servidor (++Integridade)
                </button>
              </div>
            )}

            {/* TEATRO VÉU OCULTO */}
            {activePoi.id === 'teatro' && (
              <div className="space-y-3">
                <p className="text-xs italic text-[#FF85AE]">
                  “{EL_BIEMY_QUOTES[Math.min(EL_BIEMY_QUOTES.length - 1, state.lifeNumber % EL_BIEMY_QUOTES.length)]}”
                </p>
                <div className="rounded-xl border border-[#FF0055]/30 bg-black/45 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-400">Risco da Fenda</span>
                    <span className={`font-mono font-bold uppercase ${FENDA_RISK_COLOR[fendaRisk.level]}`}>
                      {fendaRisk.score}% · {fendaRisk.level}
                    </span>
                  </div>
                  {fendaRisk.triggers.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-neutral-300">
                      Gatilhos: {fendaRisk.triggers.join(' · ')}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => triggerJudgment()}
                  className="w-full rounded-xl bg-[#FF0055] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#ff266e]"
                >
                  Encarar o Julgamento Invisível
                </button>
              </div>
            )}

            {/* RETORNO / DESPERTAR */}
            {activePoi.id === 'retorno' && (
              <div className="space-y-2">
                <p className="text-xs text-neutral-300">
                  A porta de vidro reflete uma versão mais antiga de ti. Queres continuar esta vida ou encerrar o ciclo agora?
                </p>
                <button
                  type="button"
                  onClick={() => triggerJudgment('revelacao')}
                  className="w-full rounded-xl bg-[#00F2FF] px-4 py-2.5 text-sm font-bold text-[#121212] hover:bg-[#5df6ff]"
                >
                  Atravessar o Reflexo (Reencarnar)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Glitch-Tap Frequency-Sync Mini-Game Modal */}
      {glitchChallenge && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-[#FF0055]/60 bg-[#121214] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-neutral-100 shadow-2xl sm:rounded-2xl sm:pb-5">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="font-mono text-sm font-bold uppercase tracking-wider text-[#FF0055]">
                  {glitchChallenge.title}
                </h3>
                <p className="mt-1 text-xs text-neutral-400">{glitchChallenge.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setGlitchChallenge(null)}
                className="rounded-lg border border-white/10 bg-white/5 p-1 text-neutral-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-white/10 bg-black p-3">
              <svg viewBox="0 0 260 64" className="h-20 w-full">
                <path
                  d={buildWavePath(glitchChallenge.target, glitchPhase * glitchChallenge.speed, 22)}
                  fill="none"
                  stroke="#00F2FF"
                  strokeWidth="2.5"
                  strokeOpacity="0.85"
                />
                <path
                  d={buildWavePath(glitchFreq, glitchPhase * glitchChallenge.speed, 22)}
                  fill="none"
                  stroke={
                    Math.abs(glitchFreq - glitchChallenge.target) <= glitchChallenge.tolerance
                      ? '#22c55e'
                      : '#FF0055'
                  }
                  strokeWidth="2.5"
                />
              </svg>
              <div className="mt-1 flex justify-between font-mono text-[11px] text-neutral-400">
                <span>Alvo CTI (ciano)</span>
                <span>
                  Desvio: {Math.abs(glitchFreq - glitchChallenge.target)} Hz
                </span>
              </div>
            </div>

            <input
              type="range"
              min={10}
              max={95}
              value={glitchFreq}
              onChange={(e) => setGlitchFreq(Number(e.target.value))}
              className="mb-3 w-full accent-[#FF0055]"
              aria-label="Ajustar frequência Glitch-Tap"
            />

            {glitchFeedback && (
              <p className="mb-3 text-xs text-amber-300">{glitchFeedback}</p>
            )}

            <button
              type="button"
              onClick={handleGlitchLock}
              className="w-full rounded-xl bg-[#FF0055] px-4 py-2.5 font-mono text-sm font-bold text-white hover:bg-[#ff266e]"
            >
              Travar Frequência
            </button>
          </div>
        </div>
      )}

      {/* Link-OS Phone Modal */}
      {phoneOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-[#00F2FF]/35 bg-[#12161d] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-neutral-100 shadow-2xl sm:rounded-2xl sm:pb-4">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#00F2FF]" />
                <span className="font-mono text-sm font-bold text-white">Link-OS</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-neutral-300">
                  {state.signalZone === 'morta' ? 'ZONA MORTA' : 'RED-WIFI'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPhoneOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-neutral-400 hover:text-white"
                aria-label="Fechar Link-OS"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
              {([
                { id: 'mensagens', label: 'Mensagens', Icon: MessageSquare },
                { id: 'carteira', label: 'Carteira', Icon: Backpack },
                { id: 'soulscan', label: 'Soul-Scan', Icon: HeartPulse },
                { id: 'universo', label: 'Universo', Icon: Compass },
                { id: 'radio', label: 'Rádio', Icon: Radio },
                { id: 'conquistas', label: 'Conquistas', Icon: Award },
                { id: 'memorias', label: 'Memórias', Icon: Brain },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPhoneTab(id)}
                  className={`flex min-h-10 shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    phoneTab === id
                      ? 'border-[#00F2FF]/60 bg-[#00F2FF]/15 text-[#9ff7ff]'
                      : 'border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="min-h-[220px] flex-1 overflow-y-auto pr-1 text-xs">
              {phoneTab === 'mensagens' && (
                <div className="space-y-2">
                  {state.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 ${
                        m.glitch
                          ? 'border-[#FF0055]/50 bg-[#FF0055]/10 text-[#ffd1e1]'
                          : 'border-white/10 bg-black/35 text-neutral-200'
                      }`}
                    >
                      <div className="mb-1 flex justify-between font-mono text-[10px] opacity-80">
                        <span className="font-bold">{m.from}</span>
                        <span>{m.time}</span>
                      </div>
                      <p className="leading-relaxed">{m.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {phoneTab === 'carteira' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 p-3">
                    <span className="text-neutral-400">Saldo disponível</span>
                    <span className="font-mono text-base font-bold text-emerald-400">
                      {state.livs} L$
                    </span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="mb-2 font-mono text-[11px] text-neutral-400">
                      Mochila ({slotsUsed}/{state.maxSlots} espaços físicos)
                    </div>
                    {state.inventory.length === 0 ? (
                      <p className="text-neutral-500">Sem itens guardados.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {state.inventory.map((it) => (
                          <div key={it.id} className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-2">
                            <span>
                              {it.name} <span className="font-mono opacity-70">x{it.qty}</span>
                              {it.digital && (
                                <span className="ml-1.5 rounded bg-[#00F2FF]/20 px-1 font-mono text-[10px] text-[#00F2FF]">
                                  Digital
                                </span>
                              )}
                            </span>
                            {it.consumable && (
                              <button
                                type="button"
                                onClick={() => handleConsume(it.id)}
                                className="rounded bg-[#D4A373] px-2 py-0.5 font-bold text-[#141414]"
                              >
                                Usar
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {phoneTab === 'soulscan' && (
                <div>
                  {!state.soulScanUnlocked ? (
                    <div className="rounded-xl border border-[#FF0055]/40 bg-[#FF0055]/10 p-4 text-center text-neutral-300">
                      <p className="font-mono font-bold text-[#FF0055]">APP BLOQUEADA</p>
                      <p className="mt-1">
                        Olha para o espelho em casa ou aguarda pelas 03:00 para El Biemy desbloquear o Soul-Scan.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                        <div className="text-[11px] text-emerald-300">Integridade</div>
                        <div className="font-mono text-xl font-bold text-white">{state.integridade}</div>
                      </div>
                      <div className="rounded-xl border border-[#FF0055]/30 bg-[#FF0055]/10 p-3">
                        <div className="text-[11px] text-[#ff8fb4]">Audácia</div>
                        <div className="font-mono text-xl font-bold text-white">{state.audacia}</div>
                      </div>
                      <div className="col-span-2 rounded-xl border border-white/10 bg-black/40 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-neutral-400">Peso da Alma (Integridade − Audácia)</span>
                          <span className="font-mono text-base font-bold text-[#D4A373]">{currentPeso}</span>
                        </div>
                        <div className="mt-2 flex justify-between text-[11px] text-neutral-400">
                          <span>Stress: {Math.round(state.stress)}%</span>
                          <span>Esperança: {Math.round(state.esperanca)}%</span>
                          <span>Procurado: {state.wantedLevel}/3</span>
                        </div>
                      </div>
                      <div className="col-span-2 rounded-xl border border-[#FF0055]/30 bg-black/40 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-neutral-400">Anomalia da Fenda</span>
                          <span className={`font-mono text-sm font-bold uppercase ${FENDA_RISK_COLOR[fendaRisk.level]}`}>
                            {fendaRisk.score}% · {fendaRisk.level}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-neutral-400">
                          {fendaRisk.triggers.length > 0
                            ? fendaRisk.triggers.join(' · ')
                            : 'Sem gatilhos ativos nesta hora.'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {phoneTab === 'universo' && (
                <div className="space-y-3">
                  {/* Level & Vertical Slice */}
                  <div className="rounded-xl border border-[#00F2FF]/25 bg-black/40 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#00F2FF]">
                        Nível {levelInfo.level} / 100
                      </span>
                      <span className="font-mono text-[11px] text-neutral-300">
                        {state.xp} XP · {levelInfo.progressPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#00F2FF] transition-all"
                        style={{ width: `${levelInfo.progressPct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Vertical Slice CRAVIA</span>
                      <span className="font-mono text-[#D4A373]">
                        {verticalSliceProgress.doneCount}/{verticalSliceProgress.totalCount} ({verticalSliceProgress.pct}%)
                      </span>
                    </div>
                    {verticalSliceProgress.nextMilestone && (
                      <div className="mt-1 text-[11px] text-neutral-400">
                        Próximo: {verticalSliceProgress.nextMilestone}
                      </div>
                    )}
                  </div>

                  {/* Martial Art Style */}
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-neutral-300">
                      <Swords className="h-3.5 w-3.5 text-[#D4A373]" />
                      <span>Estilo de Combate ({activeMartialArt.name})</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CRAVIA_MARTIAL_ARTS.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => {
                            applyStateUpdate((prev) => ({ ...prev, martialArt: art.id }));
                            onNotify?.('info', art.name, art.strength);
                          }}
                          className={`min-h-10 rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                            state.martialArt === art.id
                              ? 'border-[#D4A373] bg-[#D4A373]/15 font-semibold text-white'
                              : 'border-white/10 bg-white/5 text-neutral-300 hover:bg-white/10'
                          }`}
                        >
                          {art.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Hunter Contracts */}
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-100">Sistema de Hunters</span>
                      <span className="font-mono text-[11px] text-neutral-400">
                        Ativos: {state.activeHunterContracts}/{state.maxHunterContracts}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-400">{hunterGate.reason}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!hunterGate.allowed}
                        onClick={handleAcceptHunter}
                        className="min-h-10 flex-1 rounded-lg bg-[#D4A373] px-3 py-1.5 font-bold text-[#141414] disabled:opacity-40"
                      >
                        Aceitar Contrato
                      </button>
                      <button
                        type="button"
                        disabled={state.activeHunterContracts <= 0}
                        onClick={handleCompleteHunter}
                        className="min-h-10 flex-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200 disabled:opacity-40"
                      >
                        Concluir (+45 L$)
                      </button>
                    </div>
                  </div>

                  {/* 6 Factions */}
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="mb-2 font-semibold text-neutral-100">Facções (6)</div>
                    <div className="space-y-1.5">
                      {CRAVIA_FACTIONS.map((fac) => {
                        const rep = state.factionRep[fac.id] ?? 0;
                        const standing = getFactionStanding(rep);
                        return (
                          <div
                            key={fac.id}
                            className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="truncate font-medium text-neutral-100">
                                {fac.name}
                                {fac.secretLinkToFenda && (
                                  <span className="ml-1.5 text-[10px] text-[#FF85AE]">(Fenda)</span>
                                )}
                              </div>
                              <div className="truncate text-[10px] text-neutral-400">{fac.territoryFocus}</div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-neutral-200">
                              {STANDING_LABEL[standing]} · {rep}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 6 Districts */}
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                    <div className="mb-2 font-semibold text-neutral-100">Distritos Canónicos (6)</div>
                    <div className="space-y-1.5">
                      {BETWEEN_LIVES_DISTRICTS.map((dist) => (
                        <div key={dist.id} className="rounded-lg bg-white/5 px-2.5 py-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-neutral-100">{dist.name}</span>
                            <span className="font-mono text-[10px] uppercase text-neutral-400">
                              {dist.access.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-400">{dist.theme}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Blueprint Exporters */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        exportTextFile(
                          'CRAVIA_AI_UNIVERSO.md',
                          buildCraviaUniversoMarkdown(),
                          'text/markdown;charset=utf-8',
                          'Universo exportado'
                        )
                      }
                      className="min-h-10 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-neutral-200 hover:bg-white/10"
                    >
                      Exportar .md
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportTextFile(
                          'cravia-blueprint.json',
                          buildCraviaBlueprintJson(),
                          'application/json;charset=utf-8',
                          'Blueprint exportado'
                        )
                      }
                      className="min-h-10 flex-1 rounded-lg border border-[#00F2FF]/35 bg-[#00F2FF]/10 px-3 py-1.5 text-[11px] font-medium text-[#9ff7ff] hover:bg-[#00F2FF]/20"
                    >
                      Exportar .json
                    </button>
                  </div>
                </div>
              )}

              {phoneTab === 'radio' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRadioChannel('cti')}
                      className={`flex-1 rounded-lg border px-3 py-2 font-mono text-xs font-semibold ${
                        radioChannel === 'cti'
                          ? 'border-[#00F2FF] bg-[#00F2FF]/15 text-[#9ff7ff]'
                          : 'border-white/10 bg-white/5 text-neutral-400'
                      }`}
                    >
                      Canal CTI (Ordem)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRadioChannel('pirata')}
                      className={`flex-1 rounded-lg border px-3 py-2 font-mono text-xs font-semibold ${
                        radioChannel === 'pirata'
                          ? 'border-[#FF0055] bg-[#FF0055]/15 text-[#ffc2d6]'
                          : 'border-white/10 bg-white/5 text-neutral-400'
                      }`}
                    >
                      Canal Pirata (El Biemy)
                    </button>
                  </div>
                  <div className="space-y-2">
                    {radioBulletins.map((line) => (
                      <div
                        key={line}
                        className="rounded-xl border border-white/10 bg-black/40 p-3 text-neutral-200"
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {phoneTab === 'conquistas' && (
                <div className="space-y-2">
                  {achievements.map((a) => (
                    <div
                      key={a.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 ${
                        a.unlocked
                          ? 'border-[#D4A373]/50 bg-[#D4A373]/10 text-white'
                          : 'border-white/10 bg-black/30 text-neutral-500'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{a.title}</div>
                        <div className="text-[11px] opacity-80">{a.description}</div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px]">
                        {a.unlocked ? 'OK' : 'BLOQ'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {phoneTab === 'memorias' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleSaveMemory}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4A373] px-3 py-2 font-bold text-[#141414] hover:bg-[#e1b78d]"
                  >
                    <Download className="h-4 w-4" />
                    Exportar Memória JSON
                  </button>
                  <div className="space-y-1.5">
                    {state.memories.map((entry, idx) => (
                      <div
                        key={`${idx}-${entry.slice(0, 12)}`}
                        className="rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-neutral-300"
                      >
                        {entry}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ending / Reincarnation Modal */}
      {state.activeEnding && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/90 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-[#FF0055]/60 bg-[#111113] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center text-neutral-100 shadow-2xl sm:rounded-2xl sm:pb-6">
            <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-[#FF0055]">
              A carregar nova consciência...
            </div>
            <h3 className="text-2xl font-bold text-white">
              {ENDING_DETAILS[state.activeEnding].title}
            </h3>
            <p className="mt-1 text-sm text-[#D4A373]">
              {ENDING_DETAILS[state.activeEnding].subtitle}
            </p>
            <p className="mt-4 rounded-xl border border-white/10 bg-black/50 p-3 text-xs italic text-neutral-300">
              “{ENDING_DETAILS[state.activeEnding].quote}”
            </p>
            <div className="my-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-neutral-400">Integridade</div>
                <div className="font-mono font-bold text-emerald-400">{state.integridade}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-neutral-400">Audácia</div>
                <div className="font-mono font-bold text-[#FF0055]">{state.audacia}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-neutral-400">Alma</div>
                <div className="font-mono font-bold text-[#D4A373]">{currentPeso}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReincarnate}
              className="w-full rounded-xl bg-[#D4A373] px-4 py-3 font-mono text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
            >
              Reencarnar (New Game+ · Vida #{state.lifeNumber + 1})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export default BetweenLivesGame;
