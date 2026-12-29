import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildStatusLabel,
  canSubmitToStore,
  EAS_JSON_TEMPLATE,
  isTerminalStatus,
} from './ravo-build-domain.ts';

test('Android .apk is rejected for Google Play submission', () => {
  const res = canSubmitToStore({
    id: 'b1',
    platform: 'android',
    artifactFormat: 'apk',
    version: '1.0.0',
    status: 'built',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.requiredFormat, 'aab');
  assert.match(res.reason, /\.aab/i);
});

test('Android .aab with built status is allowed', () => {
  const res = canSubmitToStore({
    id: 'b2',
    platform: 'android',
    artifactFormat: 'aab',
    version: '1.0.1',
    status: 'built',
  });
  assert.equal(res.allowed, true);
  assert.equal(res.storeName, 'Google Play Store');
});

test('iOS requires .ipa and built status', () => {
  const wrongFmt = canSubmitToStore({
    id: 'b3',
    platform: 'ios',
    artifactFormat: 'apk',
    version: '1.0.0',
    status: 'built',
  });
  assert.equal(wrongFmt.allowed, false);

  const wrongStatus = canSubmitToStore({
    id: 'b4',
    platform: 'ios',
    artifactFormat: 'ipa',
    version: '1.0.0',
    status: 'building',
  });
  assert.equal(wrongStatus.allowed, false);

  const ok = canSubmitToStore({
    id: 'b5',
    platform: 'ios',
    artifactFormat: 'ipa',
    version: '1.0.0',
    status: 'built',
  });
  assert.equal(ok.allowed, true);
});

test('Status labels and terminal statuses', () => {
  assert.equal(buildStatusLabel('queued'), 'Em fila');
  assert.equal(buildStatusLabel('built'), 'Build gerada');
  assert.equal(buildStatusLabel('failed'), 'Falhou');
  assert.equal(isTerminalStatus('approved'), true);
  assert.equal(isTerminalStatus('rejected'), true);
  assert.equal(isTerminalStatus('failed'), true);
  assert.equal(isTerminalStatus('building'), false);
  assert.equal(EAS_JSON_TEMPLATE.build.production.android.buildType, 'app-bundle');
});
