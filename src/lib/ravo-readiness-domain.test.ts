import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEnvProductionTemplate,
  evaluateProductionReadiness,
} from './ravo-readiness-domain.ts';

test('evaluateProductionReadiness flags weak/ephemeral keys and JSON persistence as action_required', () => {
  const report = evaluateProductionReadiness({
    jwtSource: 'weak',
    masterKeySource: 'ephemeral',
    geminiConfigured: true,
    storageMode: 'json-file',
    securityHeadersEnabled: true,
    requestCorrelationEnabled: true,
    globalErrorHandlerEnabled: true,
    billingMode: 'simulation',
    payoutMode: 'preparation',
    storeValidatorReady: true,
    googlePlayMerchantAngolaSupported: false,
    nodeEnv: 'development',
  });

  assert.equal(report.readyForProduction, false);
  assert.equal(report.actionRequired, 3);
  assert.ok(report.score > 0 && report.score < 100);

  const mobile = report.checks.find((c) => c.id === 'mobile_store');
  assert.ok(mobile?.summary.includes('não é suportado diretamente em Angola'));
});

test('evaluateProductionReadiness marks readyForProduction true when critical items pass', () => {
  const report = evaluateProductionReadiness({
    jwtSource: 'env',
    masterKeySource: 'env',
    geminiConfigured: true,
    storageMode: 'external-db',
    securityHeadersEnabled: true,
    requestCorrelationEnabled: true,
    globalErrorHandlerEnabled: true,
    billingMode: 'live',
    payoutMode: 'live',
    storeValidatorReady: true,
    googlePlayMerchantAngolaSupported: false,
    nodeEnv: 'production',
  });

  assert.equal(report.readyForProduction, true);
  assert.equal(report.actionRequired, 0);
  assert.equal(report.warnings, 0);
  assert.equal(report.score, 100);
});

test('buildEnvProductionTemplate emits placeholders only without real secrets', () => {
  const tpl = buildEnvProductionTemplate();
  assert.ok(tpl.includes('JWT_SECRET=SUBSTITUIR_POR_CHAVE_ALEATORIA_64_HEX'));
  assert.ok(tpl.includes('MASTER_KEY=SUBSTITUIR_POR_CHAVE_ALEATORIA_64_HEX'));
  assert.ok(tpl.includes('GEMINI_API_KEY=SUBSTITUIR_NO_COFRE_DO_SERVIDOR'));
  assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(tpl));
});
