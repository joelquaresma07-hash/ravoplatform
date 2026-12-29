export interface LifeQuestNpc {
  id: string;
  name: string;
  role: string;
  faction: string;
  mood: number;
  trust: number;
  energy: number;
  location: string;
  schedule: string;
  lastAction: string;
}

export interface LifeQuestNode {
  id: string;
  title: string;
  description: string;
  status: 'ativa' | 'concluida' | 'bloqueada';
  choices: Array<{
    id: string;
    label: string;
    effect: string;
    nextNodeId: string | null;
    deltaTrust: number;
    deltaMood: number;
  }>;
}

export interface LifeQuestSnapshot {
  seed: number;
  day: number;
  hour: number;
  weather: string;
  worldTension: number;
  npcs: LifeQuestNpc[];
  activeNodeId: string;
  questNodes: LifeQuestNode[];
  history: string[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function createLifeQuestSnapshot(seed = 2026): LifeQuestSnapshot {
  return {
    seed,
    day: 1,
    hour: 8,
    weather: 'Céu limpo',
    worldTension: 28,
    npcs: [
      { id: 'npc_1', name: 'Inês Ferreira', role: 'Engenheira de Energia', faction: 'Cívica', mood: 74, trust: 62, energy: 85, location: 'Central Solar', schedule: 'Manhã: manutenção · Tarde: conselho', lastAction: 'Calibrou os painéis da zona norte.' },
      { id: 'npc_2', name: 'Mateus Costa', role: 'Mercador de Rotas', faction: 'Comércio', mood: 68, trust: 50, energy: 78, location: 'Porto Fluvial', schedule: 'Manhã: carga · Tarde: mercado', lastAction: 'Verificou stocks de cereais.' },
      { id: 'npc_3', name: 'Sofia Mendes', role: 'Cronista & Médica', faction: 'Academia', mood: 80, trust: 70, energy: 90, location: 'Arquivo Clínico', schedule: 'Manhã: registos · Tarde: visitas', lastAction: 'Atualizou o diário comunitário.' },
      { id: 'npc_4', name: 'Tiago Rocha', role: 'Chefe da Guarda', faction: 'Defesa', mood: 58, trust: 45, energy: 72, location: 'Torre Oeste', schedule: 'Manhã: patrulha · Noite: vigília', lastAction: 'Reportou ruído junto à ponte.' },
      { id: 'npc_5', name: 'Carla Nunes', role: 'Agrónoma', faction: 'Cívica', mood: 76, trust: 64, energy: 82, location: 'Estufas', schedule: 'Manhã: rega · Tarde: sementes', lastAction: 'Preparou reserva para o inverno.' },
    ],
    activeNodeId: 'q1',
    questNodes: [
      {
        id: 'q1',
        title: 'A Queda na Rede Solar',
        description: 'A energia caiu 25% no setor sul. Como responde antes do pôr do sol?',
        status: 'ativa',
        choices: [
          { id: 'c1a', label: 'Ajudar Inês a reparar já', effect: '+12 Confiança · +6 Humor · Reduz tensão', nextNodeId: 'q2', deltaTrust: 12, deltaMood: 6 },
          { id: 'c1b', label: 'Comprar baterias a Mateus', effect: '+4 Confiança · Mantém tensão moderada', nextNodeId: 'q2', deltaTrust: 4, deltaMood: 2 },
        ],
      },
      {
        id: 'q2',
        title: 'O Convoy no Porto',
        description: 'Mateus traz suprimentos, mas Tiago exige inspeção rigorosa.',
        status: 'bloqueada',
        choices: [
          { id: 'c2a', label: 'Negociar inspeção conjunta', effect: '+10 Confiança · +8 Humor', nextNodeId: 'q3', deltaTrust: 10, deltaMood: 8 },
          { id: 'c2b', label: 'Priorizar rapidez sem revista', effect: '-6 Confiança · Aumenta tensão', nextNodeId: 'q3', deltaTrust: -6, deltaMood: -4 },
        ],
      },
      {
        id: 'q3',
        title: 'Conselho da Comunidade',
        description: 'Todos os agentes reúnem-se para definir o plano do próximo mês.',
        status: 'bloqueada',
        choices: [
          { id: 'c3a', label: 'Investir em ciência e estufas', effect: 'Final Cooperativo · +15 Humor', nextNodeId: null, deltaTrust: 12, deltaMood: 15 },
          { id: 'c3b', label: 'Reforçar muralhas e patrulha', effect: 'Final Defensivo · +5 Confiança', nextNodeId: null, deltaTrust: 5, deltaMood: 3 },
        ],
      },
    ],
    history: ['Dia 1, 08:00 — Simulação RAVO LIFE + QUEST iniciada com seed ' + seed + '.'],
  };
}

export function stepLifeQuestSnapshot(
  current: LifeQuestSnapshot,
  choiceId?: string,
): LifeQuestSnapshot {
  const next: LifeQuestSnapshot = JSON.parse(JSON.stringify(current));
  const rnd = mulberry32(next.seed + next.day * 97 + next.hour * 13);
  const weathers = ['Céu limpo', 'Brisa atlântica', 'Nuvens baixas', 'Chuva leve'];
  const locations = ['Central Solar', 'Porto Fluvial', 'Arquivo Clínico', 'Torre Oeste', 'Estufas', 'Praça Central'];
  const actions = [
    'partilhou recursos com a equipa.',
    'reportou estabilidade no seu setor.',
    'concluiu uma tarefa prioritária.',
    'iniciou conversa com um aliado.',
    'pediu reforços para o turno da tarde.',
  ];

  // Advance clock
  next.hour += 4;
  if (next.hour >= 24) {
    next.hour -= 24;
    next.day += 1;
    next.weather = weathers[Math.floor(rnd() * weathers.length)];
  }

  // Apply quest choice if provided
  if (choiceId) {
    const node = next.questNodes.find((q) => q.id === next.activeNodeId);
    const choice = node?.choices.find((c) => c.id === choiceId);
    if (node && choice) {
      node.status = 'concluida';
      next.npcs.forEach((npc) => {
        npc.trust = clamp(npc.trust + choice.deltaTrust);
        npc.mood = clamp(npc.mood + choice.deltaMood);
      });
      next.worldTension = clamp(next.worldTension - Math.round(choice.deltaTrust / 2));
      next.history.unshift(`Dia ${next.day}, ${String(next.hour).padStart(2, '0')}:00 — Decisão "${choice.label}" (${choice.effect}).`);
      if (choice.nextNodeId) {
        const nextNode = next.questNodes.find((q) => q.id === choice.nextNodeId);
        if (nextNode) {
          nextNode.status = 'ativa';
          next.activeNodeId = nextNode.id;
        }
      } else {
        next.activeNodeId = 'done';
        next.history.unshift(`Arco narrativo concluído! Tensão final: ${next.worldTension}%.`);
      }
    }
  } else {
    // Deterministic NPC routine tick
    for (const npc of next.npcs) {
      npc.mood = clamp(npc.mood + (rnd() * 8 - 4));
      npc.energy = clamp(npc.energy + (next.hour < 12 ? 6 : -5));
      npc.location = locations[Math.floor(rnd() * locations.length)];
      npc.lastAction = `${npc.name.split(' ')[0]} ${actions[Math.floor(rnd() * actions.length)]}`;
    }
    next.history.unshift(`Dia ${next.day}, ${String(next.hour).padStart(2, '0')}:00 — Ciclo simulado (${next.weather}).`);
  }

  next.history = next.history.slice(0, 20);
  return next;
}

export function buildLifeQuestExportFiles(snapshot: LifeQuestSnapshot): Array<{ path: string; content: string }> {
  return [
    {
      path: 'lifequest/snapshot.json',
      content: JSON.stringify(snapshot, null, 2),
    },
    {
      path: 'lifequest/test.js',
      content: `const fs = require('node:fs');
const assert = require('node:assert');
const snap = JSON.parse(fs.readFileSync('lifequest/snapshot.json', 'utf8'));
assert.strictEqual(snap.npcs.length, 5, 'Devem existir 5 NPCs');
assert.ok(snap.questNodes.length >= 3, 'Devem existir pelo menos 3 nós de missão');
assert.ok(snap.worldTension >= 0 && snap.worldTension <= 100);
console.log('OK: Snapshot RAVO LIFE + QUEST validado.');
`,
    },
  ];
}
