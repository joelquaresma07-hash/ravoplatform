/**
 * Cânone unificado de "Between Lives: Where It All Begins" + adenda "CRAVIA AI"
 * Extraído fielmente do documento mestre consolidado (BetWeenLives_unido, pp. 1–1586).
 *
 * Módulo puro (zero dependências de I/O, React ou Node) para uso partilhado
 * no servidor de exportação, simuladores e testes unitários.
 */

export interface DistrictCanon {
  id: string;
  name: string;
  theme: string;
  landmarks: string[];
  keyNpcs: string[];
  palette: [string, string, string];
  access: 'inicial' | 'progresso_social' | 'narrativo' | 'secreto';
}

export interface SpecialDivisionCanon {
  code: 'SWAT' | 'CTI' | 'UCA' | 'FOI' | 'UPR';
  name: string;
  focus: string;
}

export interface LanguageCanon {
  code: string;
  label: string;
  status: 'base' | 'futuro';
}

export interface NetworkModeCanon {
  id: 'redwise' | 'red-wifi';
  name: string;
  kind: 'online' | 'local_offline';
  maxPlayers: number;
  summary: string;
  signatureFeatures: string[];
}

export interface AdrenalineLayerCanon {
  layer: 1 | 2 | 3;
  name: string;
  mechanic: string;
  trigger: string;
  effect: string;
}

export interface FactionCanon {
  id: 'policia' | 'gangues' | 'hunters' | 'empresarios' | 'freelancers' | 'ordem_da_fenda';
  name: string;
  role: string;
  territoryFocus: string;
  secretLinkToFenda: boolean;
}

export interface RoadmapMonthCanon {
  month: number;
  title: string;
  deliverables: string[];
}

export interface TrailerBeatCanon {
  window: string;
  visual: string;
  caption: string;
}

export interface VerticalSliceCheck {
  id: string;
  label: string;
  done: boolean;
}

export type WeatherKind = 'sol' | 'chuva' | 'nevoeiro';
export type FendaRiskLevel = 'baixo' | 'moderado' | 'alto' | 'critico';
export type FactionStanding = 'hostil' | 'desconfiado' | 'neutro' | 'aliado' | 'devoto';

export const BETWEEN_LIVES_META = {
  title: 'Between Lives: Where It All Begins',
  universeAlias: 'Cravid Virtual World / CRAVIA AI',
  creator: 'Joel Quaresma Cravid',
  studio: 'Cravid Studios',
  tagline: 'Você não está nascendo. Está voltando.',
  elBiemySignatureColor: '#FF0055',
  targetBundleMb: { min: 800, max: 1200 },
  engine: 'Unity (URP)',
  maxLevel: 100,
} as const;

export const BETWEEN_LIVES_DISTRICTS: readonly DistrictCanon[] = [
  {
    id: 'bairro-das-mares',
    name: 'Bairro das Marés',
    theme: 'Origem, sobrevivência e identidade',
    landmarks: ['Armazém 4', 'Restaurante O Último Porto', 'Escola Pública', 'Torre de Vigia', 'Praia'],
    keyNpcs: ['Manuel', 'Iasmim', 'Tião', 'Dona Beca'],
    palette: ['#1A1A1A', '#4E5452', '#D4A373'],
    access: 'inicial',
  },
  {
    id: 'vila-do-horizonte',
    name: 'Vila do Horizonte',
    theme: 'Política, luxo, vigilância e vaidade',
    landmarks: ['Câmara Municipal', 'Universidade do Saber', 'Clínica Vivari', 'Shopping Luminus', 'Teatro Véu Oculto', 'Metrô Subterrâneo'],
    keyNpcs: ['Zara', 'Oficial CTI'],
    palette: ['#F0F0F0', '#00F2FF', '#121212'],
    access: 'progresso_social',
  },
  {
    id: 'jardim-das-sombras',
    name: 'Jardim das Sombras',
    theme: 'Espiritualidade, luto e cura',
    landmarks: ['Capela do Silêncio', 'Alameda dos Bancos', 'Bosque Cinzento'],
    keyNpcs: ['Guardador das Flores'],
    palette: ['#1F2428', '#525B63', '#A8B2BA'],
    access: 'narrativo',
  },
  {
    id: 'margem-das-vozes',
    name: 'Margem das Vozes',
    theme: 'Perdas e vozes esquecidas',
    landmarks: ['Biblioteca Fantasma', 'Estação Espelho', 'Casa Selada'],
    keyNpcs: ['Sora', 'Isaura', 'Homem dos Ecos'],
    palette: ['#161B24', '#3D4B63', '#96A6BF'],
    access: 'narrativo',
  },
  {
    id: 'dimensao-fragmentada',
    name: 'Dimensão Fragmentada',
    theme: 'Reflexão, memória quebrada e distorção',
    landmarks: ['Corredor de Espelhos', 'Praça Invertida', 'Relógio Parado'],
    keyNpcs: ['El Biemy', 'Reflexo Desalinhado'],
    palette: ['#0E0B16', '#3A1C4A', '#FF0055'],
    access: 'secreto',
  },
  {
    id: 'zona-branca',
    name: 'Zona Branca',
    theme: 'Vazio, amnésia e esquecimento',
    landmarks: ['Sala do Eco', 'Última Porta'],
    keyNpcs: ['O que Observa'],
    palette: ['#EAEAEA', '#C8CDD3', '#141414'],
    access: 'secreto',
  },
] as const;

export const SPECIAL_DIVISIONS: readonly SpecialDivisionCanon[] = [
  {
    code: 'SWAT',
    name: 'SWAT Inteligência Reativa',
    focus: 'Escala equipamento e táticas conforme periculosidade e padrão de comportamento do avatar.',
  },
  {
    code: 'CTI',
    name: 'Comando Tecnológico de Inteligência',
    focus: 'Combate crimes digitais, fraudes e invasões com drones, rastreamento e bloqueio de contas.',
  },
  {
    code: 'UCA',
    name: 'Unidade Contra Corrupção e Abuso',
    focus: 'Investiga políticos, policiais e agentes corruptos com mandados e infiltração em altos cargos.',
  },
  {
    code: 'FOI',
    name: 'Força Oculta de Infiltração',
    focus: 'Unidade secreta infiltrada em cultos, milícias, zonas espirituais e mundos ocultos.',
  },
  {
    code: 'UPR',
    name: 'Unidade de Preservação da Realidade',
    focus: 'Intervém quando leis universais ou fendas dimensionais são violadas.',
  },
] as const;

export const SUPPORTED_LANGUAGES: readonly LanguageCanon[] = [
  { code: 'pt', label: 'Português', status: 'base' },
  { code: 'es', label: 'Espanhol', status: 'base' },
  { code: 'en', label: 'Inglês', status: 'base' },
  { code: 'it', label: 'Italiano', status: 'base' },
  { code: 'de', label: 'Alemão', status: 'base' },
  { code: 'ru', label: 'Russo', status: 'base' },
  { code: 'ja', label: 'Japonês', status: 'base' },
  { code: 'fr', label: 'Francês', status: 'base' },
  { code: 'ko', label: 'Coreano', status: 'futuro' },
] as const;

export const NETWORK_MODES: readonly NetworkModeCanon[] = [
  {
    id: 'redwise',
    name: 'RedWise — A Conexão das Almas',
    kind: 'online',
    maxPlayers: 100,
    summary: 'Cidades vivas online até 100 jogadores simultâneos, com comunidades privadas e regras próprias.',
    signatureFeatures: ['Comunidades privadas', 'A Carta Sem Destinatário', 'Ecos de Outras Vidas', 'Tradutor automático de El Biemy'],
  },
  {
    id: 'red-wifi',
    name: 'Red-Wifi (Local Offline)',
    kind: 'local_offline',
    maxPlayers: 10,
    summary: 'Multijogador offline por Wi-Fi local ou hotspot entre 4 e 10 pessoas sem internet global.',
    signatureFeatures: ['Conexão 4–10 jogadores', 'Troca local de itens', 'Missões cooperativas', 'Construção partilhada'],
  },
] as const;

export const ADRENALINE_PROTOCOL_LAYERS: readonly AdrenalineLayerCanon[] = [
  {
    layer: 1,
    name: 'Preparação (Hacking — Glitch-Tap)',
    mechanic: 'Sincronização de frequência no telemóvel Link-OS para desligar câmaras e causar curto-circuito em postes.',
    trigger: 'Antes de entrar numa zona de vigilância',
    effect: 'Cria pontos cegos temporários consumindo bateria do telemóvel.',
  },
  {
    layer: 2,
    name: 'Desespero (Combate de Guerrilha)',
    mechanic: 'Uso de objetos do cenário (garrafas, tijolos, ferramentas) para ganhar margem de fuga.',
    trigger: 'Perto de objeto durante modoFugaAtivo',
    effect: 'Atordoa o perseguidor por 3 segundos.',
  },
  {
    layer: 3,
    name: 'Consequência (Pulso de Pânico)',
    mechanic: 'A tensão prolongada distorce a visão e pesa nos movimentos até El Biemy sussurrar uma rota oculta.',
    trigger: 'pontoPanico > 80',
    effect: 'Velocidade reduzida para 0.7x e efeito visual de blur ativo.',
  },
] as const;

export const MAIN_QUEST_CHAPTERS: readonly { chapter: number; title: string; summary: string }[] = [
  { chapter: 1, title: 'Nascer e Sentir', summary: 'O avatar acorda num novo mundo com perguntas profundas.' },
  { chapter: 2, title: 'O Primeiro Sonho', summary: 'Um aviso simbólico de El Biemy.' },
  { chapter: 3, title: 'Descobrir o Passado', summary: 'Reencontro com alguém esquecido.' },
  { chapter: 4, title: 'Conflito Interno', summary: 'Decisão moral que afeta a cidade.' },
  { chapter: 5, title: 'O Chamado Sombrio', summary: 'Encontro com culto, corrupção ou crime.' },
  { chapter: 6, title: 'O Grito da Alma', summary: 'Perda ou traição profunda.' },
  { chapter: 7, title: 'A Ascensão ou Ruína', summary: 'O avatar atinge o auge — luminoso ou sombrio.' },
  { chapter: 8, title: 'O Julgamento Invisível', summary: 'El Biemy reaparece para o acerto final.' },
] as const;

export const EL_BIEMY_QUESTS: readonly string[] = [
  'Carta Queimada',
  'Janela das 3:33',
  'Três Vozes no Metrô',
  'Reflexo no Mar',
  'A Última Porta',
] as const;

export const GLOBAL_EVENTS: readonly { id: string; name: string; effect: string }[] = [
  { id: 'dia-da-memoria', name: 'Dia da Memória', effect: 'NPCs que partiram surgem como vultos deixando mensagens.' },
  { id: 'festival-do-silencio', name: 'Festival do Silêncio', effect: 'Sem falas: apenas ações e olhares desbloqueiam missões.' },
  { id: 'noite-da-lua-perdida', name: 'Noite da Lua Perdida', effect: 'O mundo escurece e El Biemy abre missões de 1 hora.' },
  { id: 'dia-do-laco-invisivel', name: 'Dia do Laço Invisível', effect: 'Chance de reencontrar um NPC perdido ou esquecido.' },
] as const;

export const PITCH_DECK_SLIDES: readonly { slide: number; title: string; focus: string }[] = [
  { slide: 1, title: 'Título e Conceito', focus: 'Between Lives — Você não está nascendo. Está voltando.' },
  { slide: 2, title: 'O que é o jogo', focus: 'Simulador de vida urbano, emocional, espiritual e de ação.' },
  { slide: 3, title: 'Para quem', focus: 'Público 14–35 anos fã de narrativas profundas e mundos vivos.' },
  { slide: 4, title: 'Diferenciais', focus: 'Karma oculto, NPCs com memória, El Biemy, Fenda, RedWise e Red-Wifi.' },
  { slide: 5, title: 'Visual Conceitual', focus: 'Contraste Marés vs. Horizonte, espelhos, néon, chuva e madrugada.' },
  { slide: 6, title: 'Roadmap 12 Meses', focus: 'Do protótipo no Bairro das Marés ao lançamento global.' },
  { slide: 7, title: 'Equipa e Ferramentas', focus: 'Joel Quaresma Cravid, Unity (URP), RAVO STUDIO.' },
  { slide: 8, title: 'Apoio e Parcerias', focus: 'Parceiros, investimento e visibilidade para o vertical slice.' },
] as const;

export const LAUNCH_TRAILER_BEATS: readonly TrailerBeatCanon[] = [
  { window: '00–10s', visual: 'Ecrã preto, chuva e reflexo no espelho com glitch de El Biemy.', caption: 'Toda a vida tem um preço.' },
  { window: '10–25s', visual: 'Montagem do Bairro das Marés até à entrada no restaurante do Manuel.', caption: 'Uma cidade viva que sente.' },
  { window: '25–40s', visual: 'Fuga da polícia num beco escuro; telemóvel vibra com alerta.', caption: 'Eles estão a chegar.' },
  { window: '40–55s', visual: 'Transição para a Vila do Horizonte: mármore branco, néon e luxo frio.', caption: 'Cada escolha deixa rasto.' },
  { window: '55–60s', visual: 'Logótipo BETWEEN LIVES em silêncio súbito.', caption: 'Reencarne ou desapareça.' },
] as const;

export const ROADMAP_12_MONTHS: readonly RoadmapMonthCanon[] = [
  { month: 1, title: 'Protótipo Conceitual', deliverables: ['Controles táteis e HUD mínima', 'Mapa inicial Bairro das Marés', 'Menu inicial e apresentação de El Biemy'] },
  { month: 2, title: 'Educação e Crescimento', deliverables: ['Ensino médio, provas e nacionalidade', 'NPCs com idade e XP'] },
  { month: 3, title: 'Sistema Emocional e Reações', deliverables: ['Escolhas emocionais, romances e comportamento'] },
  { month: 4, title: 'Bairros e Divisões Sociais', deliverables: ['Bairro inicial completo e NPCs cívicos'] },
  { month: 5, title: 'Justiça e Autoridade', deliverables: ['Multas, prisões, SWAT e tribunais'] },
  { month: 6, title: 'Profissões e Economia', deliverables: ['Empregos, empresas, banco e empréstimos'] },
  { month: 7, title: 'Família, Gravidez e Herança', deliverables: ['Relações familiares, herança e NPCs filhos'] },
  { month: 8, title: 'Missões Secretas e El Biemy', deliverables: ['Aparições contextuais e flashbacks'] },
  { month: 9, title: 'Espiritualidade e Caminho da Alma', deliverables: ['Karma oculto, guias e reencarnação'] },
  { month: 10, title: 'New Game+ e Realidades Alternativas', deliverables: ['Memórias mantidas e ciclos temporais'] },
  { month: 11, title: 'Otimização e Refinamento', deliverables: ['Meta 800MB–1.2GB, polimento e correções'] },
  { month: 12, title: 'Lançamento Oficial', deliverables: ['Trailer final, site e distribuição global'] },
] as const;

export const DIEGETIC_CHECKPOINTS: readonly { id: string; name: string; scope: string; cost: string }[] = [
  { id: 'cama-esconderijo', name: 'Cama do Esconderijo', scope: 'Estado físico, inventário e karma (mais seguro)', cost: 'Tempo de descanso' },
  { id: 'banco-manuel', name: 'Banco do Restaurante do Manuel', scope: 'Progresso da missão atual', cost: 'Retorna com fome se morrer' },
  { id: 'terminal-el-biemy', name: 'Terminal de El Biemy', scope: 'Gravação de consciência em zonas de risco', cost: 'Consome energia' },
] as const;

export const CRAVIA_PROPERTY_TYPES: readonly ('T2' | 'T3' | 'T4' | 'T5' | 'T6')[] = [
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
] as const;

export const CRAVIA_MARTIAL_ARTS: readonly {
  id: string;
  name: string;
  strength: string;
}[] = [
  { id: 'boxe', name: 'Boxe', strength: 'Combos rápidos de punho e esquiva lateral' },
  { id: 'taekwondo', name: 'Taekwondo', strength: 'Chutes de alcance médio e mobilidade' },
  { id: 'muay-thai', name: 'Muay Thai', strength: 'Clinch, joelhadas e cotoveladas de alto impacto' },
  { id: 'jiu-jitsu', name: 'Jiu-Jitsu', strength: 'Quedas, controle no solo e finalizações' },
  { id: 'karate', name: 'Karatê', strength: 'Contra-ataques precisos e disciplina de base' },
  { id: 'krav-maga', name: 'Krav Maga', strength: 'Defesa tática urbana e desarme direto' },
] as const;

export const CRAVIA_WEAPON_TIERS = {
  categories: ['comum', 'rara', 'militar', 'mercado_negro', 'branca', 'fenda'] as const,
  melee: ['faca', 'katana', 'machado', 'espada', 'bastão'] as const,
  rules: 'Sistema de raridade, durabilidade e manutenção periódica; armas da Fenda alteram perceção e risco.',
} as const;

export const CRAVIA_VEHICLE_TYPES: readonly {
  id: string;
  label: string;
  note: string;
}[] = [
  { id: 'civil', label: 'Carros civis', note: 'Fluxo urbano diário e compra legal' },
  { id: 'luxo', label: 'Carros de luxo', note: 'Status elevado e acesso à Vila do Horizonte' },
  { id: 'taxi', label: 'Táxis', note: 'Trabalho urbano e mobilidade rápida' },
  { id: 'policia', label: 'Viaturas policiais', note: 'Perseguições dinâmicas e patrulha' },
  { id: 'caminhao', label: 'Caminhões', note: 'Logística industrial e cargas pesadas' },
  { id: 'moto', label: 'Motos', note: 'Agilidade em becos e fugas rápidas' },
] as const;

export const CRAVIA_ECONOMY_JOBS: readonly {
  id: string;
  title: string;
  sector: 'legal' | 'misto';
  summary: string;
}[] = [
  { id: 'taxista', title: 'Taxista', sector: 'legal', summary: 'Corridas urbanas afetadas por trânsito e clima.' },
  { id: 'barman', title: 'Barman', sector: 'legal', summary: 'Socialização noturna, gorjetas e boatos dos bairros.' },
  { id: 'freelancer', title: 'Freelancer', sector: 'misto', summary: 'Contratos modulares, tecnologia e serviços rápidos.' },
  { id: 'seguranca', title: 'Segurança', sector: 'legal', summary: 'Proteção de espaços comerciais, bares e condomínios.' },
] as const;

export const CRAVIA_FACTIONS: readonly FactionCanon[] = [
  { id: 'policia', name: 'Polícia', role: 'Ordem urbana, patrulhas e resposta a crimes', territoryFocus: 'Esquadras e avenidas centrais', secretLinkToFenda: false },
  { id: 'gangues', name: 'Gangues', role: 'Mercado ilegal, disputas de bairro e retaliação', territoryFocus: 'Áreas industriais e periferia', secretLinkToFenda: false },
  { id: 'hunters', name: 'Hunters', role: 'Contratos de caça com limite ativo e recompensas em Livs', territoryFocus: 'Rotas noturnas e túneis', secretLinkToFenda: false },
  { id: 'empresarios', name: 'Empresários', role: 'Propriedades T2–T6, bancos, empréstimos e comércio', territoryFocus: 'Condomínios e Vila do Horizonte', secretLinkToFenda: false },
  { id: 'freelancers', name: 'Freelancers', role: 'Contratos independentes entre bairros e fações', territoryFocus: 'Bares, oficinas e metrô', secretLinkToFenda: false },
  { id: 'ordem_da_fenda', name: 'Ordem da Fenda', role: 'Fação secreta que investiga e manipula distorções da realidade', territoryFocus: 'Zonas subterrâneas e pontos de anomalia', secretLinkToFenda: true },
] as const;

export const CRAVIA_CITY_INFRASTRUCTURE: readonly string[] = [
  'Bairros ricos, pobres, áreas industriais e zonas subterrâneas',
  'Condomínios e apartamentos T2, T3, T4, T5 e T6',
  'Estradas asfaltadas, túneis, pontes, pedonais e metrô funcional',
  'Hospitais, farmácias, bombeiros e esquadras de polícia',
  'Oficinas, mercados, igrejas, bares, universidades e fazendas',
] as const;

export const CRAVIA_ETHICS_POLICY = {
  model: 'Gratuito com cosméticos, passe de temporada e propriedades premium opcionais',
  payToWin: false,
  intrusiveAds: false,
  principle: 'Nenhuma vantagem competitiva paga; retenção baseada em eventos, reputação, negócios e mistérios.',
} as const;

export const CRAVIA_VERTICAL_SLICE_CHECKS: readonly VerticalSliceCheck[] = [
  { id: 'bairro-funcional', label: 'Primeiro bairro totalmente funcional (Bairro das Marés)', done: false },
  { id: 'npcs-policia', label: 'NPCs com rotina, memória e resposta policial/SWAT conectados', done: false },
  { id: 'clima-atmosfera', label: 'Ciclo dia/noite, chuva, néon e nevoeiro ativos', done: false },
  { id: 'combate-artes', label: 'Combate corporal técnico (combos, esquivas e contra-ataques)', done: false },
  { id: 'metro-transito', label: 'Trânsito vivo e estação de metrô funcional', done: false },
  { id: 'economia-base', label: 'Empregos, loja, banco e carteira de Livs integrados', done: false },
  { id: 'evento-fenda', label: 'Primeiro evento anómalo da Fenda introduzindo o mistério', done: false },
] as const;

/**
 * Total acumulado de XP necessário para atingir um nível (1–100).
 * Curva quadrática suave e estritamente crescente a partir de 0 no nível 1.
 */
export function getXpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(BETWEEN_LIVES_META.maxLevel, Math.floor(Number.isFinite(level) ? level : 1)));
  if (clamped === 1) return 0;
  const n = clamped - 1;
  return 100 * n + 25 * n * n;
}

/**
 * Calcula nível atual (1–100), XP dentro do nível e percentagem até o próximo.
 */
export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = 1;
  while (level < BETWEEN_LIVES_META.maxLevel && safeXp >= getXpForLevel(level + 1)) {
    level += 1;
  }

  if (level >= BETWEEN_LIVES_META.maxLevel) {
    return {
      level: BETWEEN_LIVES_META.maxLevel,
      currentLevelXp: 0,
      nextLevelXp: 0,
      progressPct: 100,
    };
  }

  const floorXp = getXpForLevel(level);
  const ceilXp = getXpForLevel(level + 1);
  const span = Math.max(1, ceilXp - floorXp);
  const currentLevelXp = safeXp - floorXp;
  const progressPct = Math.min(100, Math.max(0, Math.round((currentLevelXp / span) * 100)));

  return { level, currentLevelXp, nextLevelXp: span, progressPct };
}

/**
 * Valida se o jogador pode aceitar um novo contrato no Sistema de Hunters.
 */
export function canAcceptHunterContract(
  activeCount: number,
  maxSlots: number,
  playerLevel: number,
  minLevel: number,
): { allowed: boolean; reason: string } {
  if (!Number.isFinite(maxSlots) || maxSlots <= 0) {
    return { allowed: false, reason: 'Limite de contratos inválido.' };
  }
  if (!Number.isFinite(activeCount) || activeCount < 0) {
    return { allowed: false, reason: 'Contagem de contratos ativos inválida.' };
  }
  if (activeCount >= maxSlots) {
    return { allowed: false, reason: `Limite de ${Math.floor(maxSlots)} contratos ativos atingido.` };
  }
  if (!Number.isFinite(playerLevel) || playerLevel < minLevel) {
    return { allowed: false, reason: `Requer nível mínimo ${Math.max(1, Math.floor(minLevel))}.` };
  }
  return { allowed: true, reason: 'Contrato disponível para aceitação.' };
}

/**
 * Avalia o risco (0–100) de manifestação de um evento anómalo da Fenda.
 */
export function evaluateFendaRisk(input: {
  hour: number;
  weather: WeatherKind;
  audacia: number;
  ordemDaFendaRep: number;
}): { score: number; level: FendaRiskLevel; triggers: string[] } {
  const normalizedHour = ((Math.floor(Number.isFinite(input.hour) ? input.hour : 12) % 24) + 24) % 24;
  const triggers: string[] = [];
  let score = 10;

  if (normalizedHour >= 0 && normalizedHour <= 4) {
    score += 30;
    triggers.push('Madrugada (00:00–04:59)');
    if (normalizedHour === 3) {
      score += 15;
      triggers.push('Janela das 3:33');
    }
  } else if (normalizedHour >= 22) {
    score += 15;
    triggers.push('Noite profunda');
  }

  if (input.weather === 'nevoeiro') {
    score += 25;
    triggers.push('Nevoeiro anómalo');
  } else if (input.weather === 'chuva') {
    score += 10;
    triggers.push('Chuva noturna');
  }

  const audacia = Number.isFinite(input.audacia) ? Math.max(0, input.audacia) : 0;
  if (audacia >= 60) {
    score += 20;
    triggers.push('Audácia elevada');
  } else if (audacia >= 30) {
    score += 10;
    triggers.push('Audácia moderada');
  }

  const rep = Number.isFinite(input.ordemDaFendaRep) ? input.ordemDaFendaRep : 0;
  if (rep <= -40) {
    score += 15;
    triggers.push('Hostilidade da Ordem da Fenda');
  } else if (rep >= 60) {
    score -= 10;
    triggers.push('Sintonia com a Ordem da Fenda');
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  let level: FendaRiskLevel = 'baixo';
  if (clamped >= 75) level = 'critico';
  else if (clamped >= 50) level = 'alto';
  else if (clamped >= 25) level = 'moderado';

  return { score: clamped, level, triggers };
}

/**
 * Converte um valor de reputação (-100 a +100) em estatuto social com a fação.
 */
export function getFactionStanding(reputation: number): FactionStanding {
  const rep = Number.isFinite(reputation) ? Math.max(-100, Math.min(100, reputation)) : 0;
  if (rep <= -40) return 'hostil';
  if (rep <= -10) return 'desconfiado';
  if (rep < 25) return 'neutro';
  if (rep < 70) return 'aliado';
  return 'devoto';
}

/**
 * Calcula progresso do vertical slice urbano (primeiro bairro jogável).
 */
export function computeVerticalSliceProgress(checks: ReadonlyArray<VerticalSliceCheck>): {
  doneCount: number;
  totalCount: number;
  pct: number;
  nextMilestone: string | null;
} {
  const totalCount = checks.length;
  if (totalCount === 0) {
    return { doneCount: 0, totalCount: 0, pct: 0, nextMilestone: null };
  }
  const doneCount = checks.filter((c) => c.done).length;
  const pct = Math.round((doneCount / totalCount) * 100);
  const next = checks.find((c) => !c.done) ?? null;
  return {
    doneCount,
    totalCount,
    pct,
    nextMilestone: next ? next.label : null,
  };
}

/**
 * Gera a especificação Markdown consolidada da adenda CRAVIA AI + cânone mestre.
 */
export function buildCraviaUniversoMarkdown(): string {
  const lines: string[] = [
    '# CRAVIA AI — Universo Consolidado (Adenda Oficial a Between Lives)',
    '',
    `> **Criador:** ${BETWEEN_LIVES_META.creator} (${BETWEEN_LIVES_META.studio})`,
    `> **Slogan:** "${BETWEEN_LIVES_META.tagline}"`,
    `> **Motor alvo:** ${BETWEEN_LIVES_META.engine} · **Meta Android:** ${BETWEEN_LIVES_META.targetBundleMb.min}–${BETWEEN_LIVES_META.targetBundleMb.max} MB`,
    `> **Progressão:** Níveis 1 a ${BETWEEN_LIVES_META.maxLevel}`,
    '',
    '## 1. Visão Geral',
    'Mundo aberto urbano que une ação cinematográfica, simulação de vida, economia, mistério psicológico (**A Fenda** e **El Biemy**) e sobrevivência social.',
    '',
    '## 2. Os 6 Distritos Canónicos',
    ...BETWEEN_LIVES_DISTRICTS.map(
      (d) => `- **${d.name}** (${d.access}) — ${d.theme}. Marcos: ${d.landmarks.join(', ')}. Paleta: \`${d.palette.join('`, `')}\`.`,
    ),
    '',
    '## 3. Infraestrutura Urbana e Imóveis (T2–T6)',
    ...CRAVIA_CITY_INFRASTRUCTURE.map((item) => `- ${item}`),
    `- Tipologias residenciais: **${CRAVIA_PROPERTY_TYPES.join(', ')}**.`,
    '',
    '## 4. Divisões Especiais de Lei e Ordem',
    ...SPECIAL_DIVISIONS.map((div) => `- **${div.code}** (${div.name}): ${div.focus}`),
    '',
    '## 5. Facções e Territórios',
    ...CRAVIA_FACTIONS.map(
      (f) => `- **${f.name}**: ${f.role} — Foco territorial: ${f.territoryFocus}${f.secretLinkToFenda ? ' *(ligação secreta à Fenda)*' : ''}.`,
    ),
    '',
    '## 6. Combate Corporal (6 Artes Marciais)',
    ...CRAVIA_MARTIAL_ARTS.map((art) => `- **${art.name}**: ${art.strength}.`),
    '',
    '## 7. Armas e Veículos',
    `- **Categorias de armas:** ${CRAVIA_WEAPON_TIERS.categories.join(', ')}.`,
    `- **Armas brancas:** ${CRAVIA_WEAPON_TIERS.melee.join(', ')}.`,
    `- **Regras:** ${CRAVIA_WEAPON_TIERS.rules}`,
    `- **Veículos:** ${CRAVIA_VEHICLE_TYPES.map((v) => v.label).join(', ')}.`,
    '',
    '## 8. Economia, Empregos e Hunters',
    ...CRAVIA_ECONOMY_JOBS.map((j) => `- **${j.title}** (${j.sector}): ${j.summary}`),
    '- **Sistema de Hunters:** contratos de caça entre jogadores/NPCs com limite ativo, perseguições urbanas e recompensas em Livs.',
    '',
    '## 9. Protocolo de Adrenalina (3 Camadas)',
    ...ADRENALINE_PROTOCOL_LAYERS.map((l) => `- **Camada ${l.layer} — ${l.name}:** ${l.mechanic} (${l.effect})`),
    '',
    '## 10. Rede e Idiomas',
    ...NETWORK_MODES.map((n) => `- **${n.name}** (${n.kind}, até ${n.maxPlayers} jogadores): ${n.summary}`),
    `- **Idiomas base (${SUPPORTED_LANGUAGES.filter((l) => l.status === 'base').length}):** ${SUPPORTED_LANGUAGES.filter((l) => l.status === 'base').map((l) => l.label).join(', ')}.`,
    `- **Expansão futura:** ${SUPPORTED_LANGUAGES.filter((l) => l.status === 'futuro').map((l) => l.label).join(', ')}.`,
    '',
    '## 11. Arco Principal, Missões de El Biemy e Eventos Globais',
    ...MAIN_QUEST_CHAPTERS.map((c) => `- **Capítulo ${c.chapter}: ${c.title}** — ${c.summary}`),
    `- **Missões de El Biemy (5):** ${EL_BIEMY_QUESTS.join(', ')}.`,
    ...GLOBAL_EVENTS.map((e) => `- **${e.name}:** ${e.effect}`),
    '',
    '## 12. Checkpoints Diegéticos e Ética',
    ...DIEGETIC_CHECKPOINTS.map((cp) => `- **${cp.name}:** ${cp.scope} *(custo: ${cp.cost})*.`),
    `- **Monetização:** ${CRAVIA_ETHICS_POLICY.model} (pay-to-win: não · anúncios invasivos: não).`,
    '',
    '## 13. Vertical Slice (Primeiro Bairro)',
    ...CRAVIA_VERTICAL_SLICE_CHECKS.map((c) => `- [ ] ${c.label}`),
    '',
  ];
  return lines.join('\n');
}

/**
 * Gera um blueprint JSON estruturado e validável para ferramentas/Unity.
 */
export function buildCraviaBlueprintJson(): string {
  return JSON.stringify(
    {
      meta: BETWEEN_LIVES_META,
      districts: BETWEEN_LIVES_DISTRICTS,
      specialDivisions: SPECIAL_DIVISIONS,
      languages: SUPPORTED_LANGUAGES,
      networkModes: NETWORK_MODES,
      adrenalineProtocol: ADRENALINE_PROTOCOL_LAYERS,
      mainQuestChapters: MAIN_QUEST_CHAPTERS,
      elBiemyQuests: EL_BIEMY_QUESTS,
      globalEvents: GLOBAL_EVENTS,
      pitchDeckSlides: PITCH_DECK_SLIDES,
      launchTrailerBeats: LAUNCH_TRAILER_BEATS,
      roadmap12Months: ROADMAP_12_MONTHS,
      diegeticCheckpoints: DIEGETIC_CHECKPOINTS,
      propertyTypes: CRAVIA_PROPERTY_TYPES,
      martialArts: CRAVIA_MARTIAL_ARTS,
      weapons: CRAVIA_WEAPON_TIERS,
      vehicles: CRAVIA_VEHICLE_TYPES,
      jobs: CRAVIA_ECONOMY_JOBS,
      factions: CRAVIA_FACTIONS,
      ethicsPolicy: CRAVIA_ETHICS_POLICY,
      verticalSliceChecks: CRAVIA_VERTICAL_SLICE_CHECKS,
    },
    null,
    2,
  );
}
