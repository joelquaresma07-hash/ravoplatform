import { createLifeQuestSnapshot, stepLifeQuestSnapshot } from './lifeQuest.ts';
import { applyStrategyAction, createStrategyState } from './strategySim.ts';
import type { SourceFile } from './types.ts';

export interface GameTestCheck {
  id: string;
  suite: 'life_quest' | 'strategy_6x6' | 'workspace';
  name: string;
  passed: boolean;
  detail: string;
}

export interface GameTestSuiteReport {
  generatedAt: string;
  durationMs: number;
  passed: number;
  failed: number;
  total: number;
  allPassed: boolean;
  checks: GameTestCheck[];
}

export function runGameTestSuite(files: SourceFile[]): GameTestSuiteReport {
  const started = Date.now();
  const checks: GameTestCheck[] = [];

  // 1. LIFE + QUEST determinism
  const lqA = createLifeQuestSnapshot(2026);
  const lqB = createLifeQuestSnapshot(2026);
  const sameNpcs =
    lqA.npcs.length === 5 &&
    JSON.stringify(lqA.npcs.map((n) => n.name)) === JSON.stringify(lqB.npcs.map((n) => n.name));
  checks.push({
    id: 'lq_determinism',
    suite: 'life_quest',
    name: 'LIFE + QUEST: Determinismo por seed (5 NPCs)',
    passed: sameNpcs,
    detail: sameNpcs
      ? `Seed 2026 gerou ${lqA.npcs.length} NPCs idênticos em duas execuções.`
      : 'Os NPCs divergiram entre duas execuções com a mesma seed.',
  });

  // 2. LIFE + QUEST state transition
  const lqStepped = stepLifeQuestSnapshot(lqA);
  const clockAdvanced = lqStepped.hour !== lqA.hour || lqStepped.day !== lqA.day;
  checks.push({
    id: 'lq_step',
    suite: 'life_quest',
    name: 'LIFE + QUEST: Avanço de relógio e rotina',
    passed: clockAdvanced,
    detail: clockAdvanced
      ? `Relógio avançou de Dia ${lqA.day} ${lqA.hour}h para Dia ${lqStepped.day} ${lqStepped.hour}h.`
      : 'O avanço de turno não atualizou o relógio.',
  });

  // 3. Strategy 6x6 determinism & grid integrity
  const stA = createStrategyState(2026);
  const stB = createStrategyState(2026);
  const gridOk = stA.map.length === 36 && JSON.stringify(stA.map) === JSON.stringify(stB.map);
  checks.push({
    id: 'strat_grid',
    suite: 'strategy_6x6',
    name: 'Estratégia 6×6: Grelha de 36 tiles determinística',
    passed: gridOk,
    detail: gridOk
      ? '36 tiles gerados de forma idêntica com a mesma seed.'
      : 'A grelha não tem 36 tiles ou falhou o determinismo.',
  });

  // 4. Strategy 6x6 turn progression
  const stNext = applyStrategyAction(stA, { type: 'end_turn' });
  const turnOk = stNext.turn === stA.turn + 1 && (stNext.gold !== stA.gold || stNext.food !== stA.food || stNext.science !== stA.science);
  checks.push({
    id: 'strat_turn',
    suite: 'strategy_6x6',
    name: 'Estratégia 6×6: Ciclo de economia e avanço de turno',
    passed: turnOk,
    detail: turnOk
      ? `Turno ${stA.turn} → ${stNext.turn} (ouro: ${stNext.gold}, ciência: ${stNext.science}).`
      : 'O avanço de turno não atualizou turno/recursos.',
  });

  // 5. Workspace Zero-Ads & no eval check
  const hasEval = files.some((f) => /\.(js|ts|html)$/.test(f.path) && /\beval\s*\(/.test(f.content));
  checks.push({
    id: 'ws_safe_code',
    suite: 'workspace',
    name: 'Workspace: Sem eval() perigoso nos scripts',
    passed: !hasEval,
    detail: !hasEval
      ? `${files.length} ficheiro(s) analisados sem eval().`
      : 'Detetado uso de eval() no código do projeto.',
  });

  // 6. Workspace runnable assets
  const hasEntry = files.some((f) => /(index\.html|index\.js|main\.py|project\.godot)$/i.test(f.path));
  checks.push({
    id: 'ws_entry',
    suite: 'workspace',
    name: 'Workspace: Ponto de entrada executável presente',
    passed: hasEntry,
    detail: hasEntry
      ? 'Encontrado ficheiro principal (HTML/JS/Python/Godot).'
      : 'Nenhum ponto de entrada detetado; importe ou crie um template.',
  });

  const passed = checks.filter((c) => c.passed).length;
  const failed = checks.length - passed;
  return {
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    passed,
    failed,
    total: checks.length,
    allPassed: failed === 0,
    checks,
  };
}
