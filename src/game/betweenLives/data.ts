export type ZoneId = 'mares' | 'horizonte';
export type WeatherId = 'sol' | 'chuva' | 'nevoeiro';
export type EmotionId = 'neutro' | 'alegria' | 'tristeza' | 'ansiedade' | 'esperanca' | 'raiva';
export type PetId = 'doggo' | 'mimi' | 'tico';
export type EndingId = 'realizacao' | 'fuga' | 'reversao' | 'eterno' | 'revelacao';

export interface PaletteSpec {
  asphalt: string;
  concrete: string;
  accent: string;
  road: string;
  label: string;
  mood: string;
}

export const WORLD_PALETTES: Record<ZoneId, PaletteSpec> = {
  mares: {
    asphalt: '#1A1A1A',
    concrete: '#4E5452',
    accent: '#D4A373',
    road: '#2B2B2B',
    label: 'Bairro das Marés',
    mood: 'Quente, orgânico e resistente',
  },
  horizonte: {
    asphalt: '#121212',
    concrete: '#F0F0F0',
    accent: '#00F2FF',
    road: '#1E2A32',
    label: 'Vila do Horizonte',
    mood: 'Clínico, frio e vigilante',
  },
};

export const EL_BIEMY_COLOR = '#FF0055';

export interface WorldPoi {
  id: string;
  zone: ZoneId;
  name: string;
  shortLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  roofAccent: string;
  description: string;
  npc?: string;
  actionLabel: string;
  signalZone?: 'forte' | 'morta';
  indoor?: boolean;
}

export const WORLD_W = 1120;
export const WORLD_H = 680;

export const WORLD_POIS: WorldPoi[] = [
  {
    id: 'casa',
    zone: 'mares',
    name: 'Casa Inicial',
    shortLabel: 'Casa',
    x: 80,
    y: 90,
    w: 170,
    h: 120,
    color: '#3A3E3D',
    roofAccent: '#D4A373',
    description: 'Cama (O Sono da Alma), espelho distorcido e caderno do avatar.',
    actionLabel: 'Entrar em Casa',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'escola',
    zone: 'mares',
    name: 'Escola Pública',
    shortLabel: 'Escola',
    x: 420,
    y: 75,
    w: 220,
    h: 130,
    color: '#464C4A',
    roofAccent: '#C99A6B',
    description: 'Armário com o bilhete misterioso e a Prova Nacional oficial.',
    actionLabel: 'Entrar na Escola',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'petcenter',
    zone: 'mares',
    name: 'Pet Center',
    shortLabel: 'Pet Center',
    x: 810,
    y: 95,
    w: 175,
    h: 115,
    color: '#4E5452',
    roofAccent: '#E0B284',
    description: 'Escolhe o teu companheiro fiel: Doggo, Mimi ou Tico.',
    actionLabel: 'Visitar Pet Center',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'restaurante',
    zone: 'mares',
    name: 'Restaurante "O Último Porto"',
    shortLabel: 'Último Porto',
    x: 110,
    y: 340,
    w: 210,
    h: 125,
    color: '#3E362F',
    roofAccent: '#D4A373',
    description: 'Comida quente, rumores do bairro e o dilema de Manuel.',
    npc: 'Manuel',
    actionLabel: 'Falar com Manuel',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'mercearia',
    zone: 'mares',
    name: 'Mercearia da Dona Beca',
    shortLabel: 'Dona Beca',
    x: 460,
    y: 335,
    w: 175,
    h: 115,
    color: '#4A4E4B',
    roofAccent: '#C69766',
    description: 'Dicas, Mochila Velha (+4 slots) e Chip de Dados digital.',
    npc: 'Dona Beca',
    actionLabel: 'Falar com Dona Beca',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'beco',
    zone: 'mares',
    name: 'Beco das Sombras',
    shortLabel: 'Beco',
    x: 840,
    y: 325,
    w: 155,
    h: 110,
    color: '#232024',
    roofAccent: '#FF0055',
    description: 'Rato paga bem para desligar câmaras do CTI. Risco real.',
    npc: 'Rato',
    actionLabel: 'Encontrar Rato',
    signalZone: 'morta',
  },
  {
    id: 'armazem',
    zone: 'mares',
    name: 'Cais / Armazém 4',
    shortLabel: 'Armazém 4',
    x: 80,
    y: 530,
    w: 245,
    h: 110,
    color: '#2F3534',
    roofAccent: '#D4A373',
    description: 'Trabalho honesto (+25 L$). Zona Morta onde o CTI não escuta.',
    actionLabel: 'Entrar no Cais',
    signalZone: 'morta',
  },
  {
    id: 'praia',
    zone: 'mares',
    name: 'Margem das Vozes',
    shortLabel: 'Margem',
    x: 430,
    y: 545,
    w: 280,
    h: 100,
    color: '#213B47',
    roofAccent: '#78A6BA',
    description: 'Sentar e Respirar diante do mar para restaurar o Pulso Emocional.',
    actionLabel: 'Sentar e Respirar',
    signalZone: 'forte',
  },
  {
    id: 'torre',
    zone: 'mares',
    name: 'Torre de Vigia CTI',
    shortLabel: 'Torre CTI',
    x: 820,
    y: 520,
    w: 185,
    h: 120,
    color: '#19262E',
    roofAccent: '#00F2FF',
    description: 'Holofote de vigilância. Infiltração e portal para Vila do Horizonte.',
    actionLabel: 'Aproximar da Torre',
    signalZone: 'forte',
  },
  // Vila do Horizonte (unlockable elite zone)
  {
    id: 'scanner',
    zone: 'horizonte',
    name: 'Scanner de Retina CTI',
    shortLabel: 'Scanner',
    x: 110,
    y: 120,
    w: 200,
    h: 120,
    color: '#DCE4E8',
    roofAccent: '#00F2FF',
    description: 'Controlo biométrico frio. A Vila mede o teu Peso da Alma.',
    actionLabel: 'Passar no Scanner',
    signalZone: 'forte',
  },
  {
    id: 'camara',
    zone: 'horizonte',
    name: 'Câmara do Horizonte',
    shortLabel: 'Câmara',
    x: 460,
    y: 110,
    w: 240,
    h: 135,
    color: '#F0F0F0',
    roofAccent: '#00F2FF',
    description: 'Decisão central: O Silêncio de Manuel (Traição vs. Lealdade).',
    npc: 'Agente CTI',
    actionLabel: 'Ouvir Proposta',
    signalZone: 'forte',
    indoor: true,
  },
  {
    id: 'teatro',
    zone: 'horizonte',
    name: 'Teatro Véu Oculto',
    shortLabel: 'Véu Oculto',
    x: 820,
    y: 125,
    w: 195,
    h: 125,
    color: '#181C22',
    roofAccent: '#FF0055',
    description: 'Reflexos que não acompanham o corpo. Onde El Biemy responde.',
    actionLabel: 'Entrar no Teatro',
    signalZone: 'morta',
    indoor: true,
  },
  {
    id: 'retorno',
    zone: 'horizonte',
    name: 'Elevador para as Marés',
    shortLabel: 'Voltar Marés',
    x: 450,
    y: 500,
    w: 220,
    h: 105,
    color: '#1D2930',
    roofAccent: '#D4A373',
    description: 'Descer de volta para o calor imperfeito do Bairro das Marés.',
    actionLabel: 'Regressar às Marés',
    signalZone: 'forte',
  },
];

export interface PetSpec {
  id: PetId;
  name: string;
  species: string;
  color: string;
  perk: string;
  description: string;
}

export const PET_OPTIONS: PetSpec[] = [
  {
    id: 'doggo',
    name: 'Doggo',
    species: 'Cão protetor',
    color: '#B88454',
    perk: 'Reduz o risco dos drones CTI em perseguições.',
    description: 'Grande, fiel e atento. Rosna antes do holofote te alcançar.',
  },
  {
    id: 'mimi',
    name: 'Mimi',
    species: 'Gata branca espiritual',
    color: '#EFEFEF',
    perk: 'Aumenta a Esperança ao descansar e pressente El Biemy.',
    description: 'Silenciosa e misteriosa. Olha sempre para os espelhos antes de ti.',
  },
  {
    id: 'tico',
    name: 'Tico',
    species: 'Macaco travesso',
    color: '#8D6240',
    perk: '+5 L$ de bónus em turnos no Cais e mais alegria ao explorar.',
    description: 'Brincalhão e rápido. Quebra a tensão dos dias mais pesados.',
  },
];

export interface ShopItem {
  id: string;
  name: string;
  type: 'comida' | 'bebida' | 'digital' | 'equip';
  price: number;
  effectLabel: string;
  digital?: boolean;
  consumable?: boolean;
  nutritionDelta?: number;
  energyDelta?: number;
  vitalityDelta?: number;
  slotsBonus?: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'racao',
    name: 'Ração Sintética',
    type: 'comida',
    price: 5,
    effectLabel: '+20% Nutrição · -5 Vitalidade',
    consumable: true,
    nutritionDelta: 20,
    vitalityDelta: -5,
  },
  {
    id: 'peixe',
    name: 'Peixe Grelhado',
    type: 'comida',
    price: 15,
    effectLabel: '+60% Nutrição · +5 Energia',
    consumable: true,
    nutritionDelta: 60,
    energyDelta: 5,
  },
  {
    id: 'cafe',
    name: 'Café Forte',
    type: 'bebida',
    price: 8,
    effectLabel: '+40% Energia · -5 Nutrição',
    consumable: true,
    energyDelta: 40,
    nutritionDelta: -5,
  },
  {
    id: 'chip',
    name: 'Chip de Dados',
    type: 'digital',
    price: 50,
    effectLabel: 'Digital (persiste após a morte) · Ajuda a aceder à Vila',
    digital: true,
    consumable: false,
  },
  {
    id: 'mochila',
    name: 'Mochila Velha',
    type: 'equip',
    price: 100,
    effectLabel: 'Desbloqueia +4 espaços de inventário (2 → 6 slots)',
    consumable: false,
    slotsBonus: 4,
  },
];

export interface ExamQuestion {
  id: number;
  subject: string;
  prompt: string;
  options: Array<{ key: 'A' | 'B' | 'C' | 'D'; label: string }>;
  correct: 'A' | 'B' | 'C' | 'D';
}

export const PROVA_NACIONAL: ExamQuestion[] = [
  {
    id: 1,
    subject: 'Geografia',
    prompt: 'Qual é a principal característica geográfica que rodeia a "Margem das Vozes"?',
    options: [
      { key: 'A', label: 'Deserto árido' },
      { key: 'B', label: 'Montanhas de neve' },
      { key: 'C', label: 'Mar Aberto' },
      { key: 'D', label: 'Planície fechada' },
    ],
    correct: 'C',
  },
  {
    id: 2,
    subject: 'Ética',
    prompt: 'Ao encontrar um objeto perdido de alto valor na Vila do Horizonte, o que mais aumenta a tua Integridade?',
    options: [
      { key: 'A', label: 'Vender no beco' },
      { key: 'B', label: 'Entregar no posto policial' },
      { key: 'C', label: 'Esconder em casa' },
      { key: 'D', label: 'Ignorar e seguir caminho' },
    ],
    correct: 'B',
  },
  {
    id: 3,
    subject: 'Lore',
    prompt: 'Qual é a figura histórica que dizem "observar o mundo através dos reflexos"?',
    options: [
      { key: 'A', label: 'O Comandante do Cais' },
      { key: 'B', label: 'O Diretor do CTI' },
      { key: 'C', label: 'El Biemy' },
      { key: 'D', label: 'Dona Beca' },
    ],
    correct: 'C',
  },
  {
    id: 4,
    subject: 'Matemática',
    prompt: 'Se ganhas 50 Livs por entrega e pagas 10% de imposto, quanto recebes líquido após 5 entregas?',
    options: [
      { key: 'A', label: '200 Livs' },
      { key: 'B', label: '225 Livs' },
      { key: 'C', label: '250 Livs' },
      { key: 'D', label: '240 Livs' },
    ],
    correct: 'B',
  },
  {
    id: 5,
    subject: 'Cidadania',
    prompt: 'Qual é o sistema de conexão local privada entre cidadãos?',
    options: [
      { key: 'A', label: 'Red-Wifi' },
      { key: 'B', label: 'CTI-Link' },
      { key: 'C', label: 'VilaNet' },
      { key: 'D', label: 'EcoMesh' },
    ],
    correct: 'A',
  },
];

export const EL_BIEMY_QUOTES = [
  'Você não está nascendo. Está voltando.',
  'Se você acha que já viveu tudo... por que ainda me vê aqui?',
  'Tu achas que as tuas escolhas são tuas, mas são apenas ecos. Estás de volta ao início, mas desta vez... eu estou a observar. Não procures a saída, procura o motivo.',
  'O horizonte não é para quem ainda tem o peso da culpa nos bolsos. Volta e resolve o teu passado.',
  'Nada é grátis. Deves-me uma.',
  'Grades de ferro são fáceis. Cuidado com as grades da alma.',
  'O ouro brilha, mas não ilumina o caminho.',
  'Entre vidas, entre escolhas, entre dores... você foi o único que voltou para lembrar.',
];

export const EMOTION_META: Record<EmotionId, { label: string; color: string; effect: string }> = {
  neutro: { label: 'Neutro', color: '#94A3B8', effect: 'Ritmo estável.' },
  alegria: { label: 'Alegria', color: '#4ADE80', effect: 'Passos leves e mais confiança.' },
  esperanca: { label: 'Esperança', color: '#42D9D0', effect: 'Mente clara para provas e escolhas.' },
  tristeza: { label: 'Tristeza', color: '#60A5FA', effect: 'Passos mais lentos; procura a Margem.' },
  ansiedade: { label: 'Ansiedade', color: '#F59E0B', effect: 'Coração acelerado; vigia os drones.' },
  raiva: { label: 'Raiva', color: '#FF0055', effect: 'Impulsividade elevada; cuidado com o karma.' },
};

export const ENDING_DETAILS: Record<EndingId, { title: string; subtitle: string; quote: string }> = {
  realizacao: {
    title: 'Final I — Realização',
    subtitle: 'Equilíbrio emocional, diploma conquistado e integridade firme.',
    quote: 'Você lembrou sem se perder. O horizonte agora é apenas mais uma estrada.',
  },
  fuga: {
    title: 'Final II — Fuga',
    subtitle: 'Sobreviveste ao preço de quem confiou em ti.',
    quote: 'O ouro brilha, mas não ilumina o caminho. E a porta de trás nunca fecha.',
  },
  reversao: {
    title: 'Final III — Reversão',
    subtitle: 'O corpo cedeu, mas a consciência voltou ao ponto zero.',
    quote: 'Nada é grátis. Deves-me uma. Você não está nascendo. Está voltando.',
  },
  eterno: {
    title: 'Final IV — Eterno',
    subtitle: 'Atravessaste múltiplos ciclos e aprendeste a observar.',
    quote: 'O tempo deixou de correr contra ti. Agora caminhas entre as marés da memória.',
  },
  revelacao: {
    title: 'Final Secreto — Revelação',
    subtitle: 'O avatar descobriu ser um fragmento esquecido do próprio El Biemy.',
    quote: 'Entre vidas, entre escolhas, entre dores... você foi o único que voltou para lembrar.',
  },
};
