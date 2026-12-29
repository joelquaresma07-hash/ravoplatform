import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createPayoutRequest,
  POCKETSFLOW_HONESTY_COPY,
  validatePayoutAmount,
} from './ravo-payout-domain.ts';

test('validatePayoutAmount enforces bounds', () => {
  assert.equal(validatePayoutAmount(0).valid, false);
  assert.equal(validatePayoutAmount(-15).valid, false);
  assert.equal(validatePayoutAmount(0.5).valid, false);
  assert.equal(validatePayoutAmount(1).valid, true);
  assert.equal(validatePayoutAmount(50.256).normalized, 50.26);
  assert.equal(validatePayoutAmount(10000).valid, true);
  assert.equal(validatePayoutAmount(10000.01).valid, false);
  assert.equal(validatePayoutAmount(Number.NaN).valid, false);
});

test('createPayoutRequest produces honest pending preparation record', () => {
  const req = createPayoutRequest('usr_1', 75, 'airtm', 'pay_test', '2026-12-27T00:00:00.000Z');
  assert.equal(req.status, 'pending');
  assert.equal(req.mode, 'preparation_only');
  assert.equal(req.amountUSD, 75);
  assert.match(POCKETSFLOW_HONESTY_COPY, /Pocketsflow/);
  assert.throws(() => createPayoutRequest('usr_1', 0.2, 'bank_transfer'));
});
