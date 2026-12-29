import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildTimelineSteps,
  combinePlanOptions,
  detectProactiveSuggestions,
  generatePlanOptions,
  honestyLabelFor,
} from './ravo-assistant-domain.ts';

test('generatePlanOptions returns 3 distinct Race Mode options', () => {
  const opts = generatePlanOptions('Adicionar autenticação offline', 'Gestor RAVO');
  assert.equal(opts.length, 3);
  assert.equal(opts[0].id, 'opt-conservador');
  assert.equal(opts[1].id, 'opt-equilibrado');
  assert.equal(opts[2].id, 'opt-ambicioso');
  assert.ok(opts[0].estimatedQuota < opts[2].estimatedQuota);
});

test('combinePlanOptions merges quota, dependencies and highest risk', () => {
  const [optA, optB] = generatePlanOptions('Exportar PDF');
  const combo = combinePlanOptions(optA, optB);
  assert.equal(combo.code, 'A+B');
  assert.equal(combo.estimatedQuota, optA.estimatedQuota + optB.estimatedQuota);
  assert.equal(combo.risk, 'medium');
});

test('detectProactiveSuggestions inspects real workspace snapshots', () => {
  const suggestions = detectProactiveSuggestions([
    { id: 'p1', name: 'App Rescue', status: 'em_recuperacao', fileCount: 12, taskCount: 2, doneTaskCount: 0 },
    { id: 'p2', name: 'Novo Projeto', status: 'ativo', fileCount: 3, taskCount: 0, doneTaskCount: 0 },
    { id: 'p3', name: 'Em Progresso', status: 'ativo', fileCount: 5, taskCount: 4, doneTaskCount: 0 },
  ]);
  assert.equal(suggestions.length, 3);
  assert.equal(suggestions[0].reasonCode, 'in_recovery');
  assert.equal(suggestions[1].reasonCode, 'no_tasks');
  assert.equal(suggestions[2].reasonCode, 'no_test_task');
  assert.equal(suggestions[0].honestyLabel, 'based_on_local');
});

test('honestyLabelFor and timeline progression', () => {
  assert.equal(honestyLabelFor('planned_not_implemented').labelPt, 'Planeado, não implementado');
  const steps = buildTimelineSteps('analyze');
  assert.equal(steps[0].status, 'done');
  assert.equal(steps[1].status, 'active');
  assert.equal(steps[2].status, 'pending');
});
