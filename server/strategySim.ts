export interface StrategyTile {
  x: number;
  y: number;
  terrain: 'planicie' | 'floresta' | 'colina' | 'agua' | 'ruina';
  owner: 'player' | 'rival' | 'neutro';
  resource: 'nenhum' | 'ouro' | 'comida' | 'ciencia';
  building: 'nenhum' | 'vila' | 'quartel' | 'mercado';
  garrison: number;
}

export interface StrategySimState {
  seed: number;
  turn: number;
  gold: number;
  food: number;
  science: number;
  diplomacy: number;
  status: 'em_curso' | 'vitoria' | 'derrota';
  map: StrategyTile[];
  log: string[];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createStrategyState(seed = 777): StrategySimState {
  const rnd = seeded(seed);
  const terrains: StrategyTile['terrain'][] = ['planicie', 'floresta', 'colina', 'agua', 'ruina'];
  const resources: StrategyTile['resource'][] = ['nenhum', 'ouro', 'comida', 'ciencia'];
  const map: StrategyTile[] = [];

  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const isPlayer = x === 0 && y === 0;
      const isRival = x === 5 && y === 5;
      const terrain: StrategyTile['terrain'] =
        isPlayer || isRival ? 'planicie' : terrains[Math.floor(rnd() * terrains.length)];
      map.push({
        x,
        y,
        terrain,
        owner: isPlayer ? 'player' : isRival ? 'rival' : 'neutro',
        resource: terrain === 'agua' ? 'comida' : resources[Math.floor(rnd() * resources.length)],
        building: isPlayer || isRival ? 'vila' : 'nenhum',
        garrison: isPlayer ? 5 : isRival ? 4 : terrain === 'colina' ? 2 : 1,
      });
    }
  }

  return {
    seed,
    turn: 1,
    gold: 45,
    food: 35,
    science: 12,
    diplomacy: 50,
    status: 'em_curso',
    map,
    log: [`Turno 1 — Mapa 6×6 gerado (seed ${seed}). Capture 12 territórios ou alcance 100 Ciência para vencer.`],
  };
}

export function applyStrategyAction(
  current: StrategySimState,
  action: { type: 'claim' | 'build_market' | 'diplomacy' | 'end_turn'; x?: number; y?: number },
): StrategySimState {
  const state: StrategySimState = JSON.parse(JSON.stringify(current));
  if (state.status !== 'em_curso') return state;

  if (action.type === 'claim' && action.x !== undefined && action.y !== undefined) {
    const tile = state.map.find((t) => t.x === action.x && t.y === action.y);
    if (!tile) return state;
    if (tile.terrain === 'agua') {
      state.log.unshift('Não é possível marchar diretamente sobre água.');
      return state;
    }
    if (tile.owner === 'player') {
      if (state.gold >= 10) {
        state.gold -= 10;
        tile.garrison += 2;
        state.log.unshift(`Guarnição reforçada em (${tile.x},${tile.y}) por 10 Ouro.`);
      }
      return state;
    }
    const cost = tile.owner === 'rival' ? 20 : 12;
    if (state.gold < cost) {
      state.log.unshift(`Ouro insuficiente (precisa de ${cost}).`);
      return state;
    }
    state.gold -= cost;
    tile.owner = 'player';
    tile.garrison = 3;
    if (tile.resource === 'ciencia') state.science += 10;
    if (tile.resource === 'ouro') state.gold += 8;
    state.log.unshift(`Setor (${tile.x},${tile.y}) conquistado! (-${cost} Ouro)`);
  } else if (action.type === 'build_market' && action.x !== undefined && action.y !== undefined) {
    const tile = state.map.find((t) => t.x === action.x && t.y === action.y);
    if (!tile || tile.owner !== 'player') return state;
    if (state.gold < 18) {
      state.log.unshift('Ouro insuficiente para construir Mercado (18).');
      return state;
    }
    state.gold -= 18;
    tile.building = 'mercado';
    state.log.unshift(`Mercado erguido em (${tile.x},${tile.y}): +6 Ouro/turno.`);
  } else if (action.type === 'diplomacy') {
    if (state.gold < 12) {
      state.log.unshift('Ouro insuficiente para acordo diplomático (12).');
      return state;
    }
    state.gold -= 12;
    state.diplomacy = Math.min(100, state.diplomacy + 14);
    state.science += 8;
    state.log.unshift('Acordo de cooperação assinado: +14 Diplomacia e +8 Ciência.');
  } else if (action.type === 'end_turn') {
    state.turn += 1;
    const playerTiles = state.map.filter((t) => t.owner === 'player');
    const markets = playerTiles.filter((t) => t.building === 'mercado').length;
    state.gold += playerTiles.length * 6 + markets * 6;
    state.food += playerTiles.length * 4;
    state.science += playerTiles.length * 3 + (state.diplomacy >= 70 ? 4 : 0);
    state.log.unshift(
      `Turno ${state.turn}: +${playerTiles.length * 6 + markets * 6} Ouro, +${playerTiles.length * 3} Ciência.`,
    );
  }

  const owned = state.map.filter((t) => t.owner === 'player').length;
  if (owned >= 12 || state.science >= 100) {
    state.status = 'vitoria';
    state.log.unshift(`Vitória alcançada no turno ${state.turn}! (${owned} territórios, ${state.science} Ciência)`);
  }
  state.log = state.log.slice(0, 15);
  return state;
}

export function buildStrategyExportFiles(state: StrategySimState): Array<{ path: string; content: string }> {
  return [
    {
      path: 'strategy/state.json',
      content: JSON.stringify(state, null, 2),
    },
    {
      path: 'strategy/test.js',
      content: `const fs = require('node:fs');
const assert = require('node:assert');
const st = JSON.parse(fs.readFileSync('strategy/state.json', 'utf8'));
assert.strictEqual(st.map.length, 36, 'Mapa deve ter 36 setores (6x6)');
assert.ok(st.turn >= 1);
assert.ok(st.map.some((t) => t.owner === 'player'));
console.log('OK: Vertical slice de estratégia validado.');
`,
    },
  ];
}
