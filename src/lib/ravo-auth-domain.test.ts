import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAccessFeature,
  createSession,
  effectiveTier,
  isOwner,
  validateEmail,
} from './ravo-auth-domain.ts';

test('isOwner and effectiveTier map roles correctly', () => {
  assert.equal(isOwner('owner'), true);
  assert.equal(isOwner('pro'), false);
  assert.equal(isOwner('free'), false);
  assert.equal(effectiveTier('owner'), 'pro');
  assert.equal(effectiveTier('pro'), 'pro');
  assert.equal(effectiveTier('free'), 'free');
});

test('canAccessFeature gates sync and build for free tier', () => {
  const freeSession = createSession('u1', 'User@Example.com', 'free');
  const proSession = createSession('u2', 'pro@example.com', 'pro');
  const ownerSession = createSession('u3', 'owner@example.com', 'owner');

  assert.equal(canAccessFeature(freeSession, 'ai'), true);
  assert.equal(canAccessFeature(freeSession, 'import'), true);
  assert.equal(canAccessFeature(freeSession, 'sync'), false);
  assert.equal(canAccessFeature(freeSession, 'build'), false);

  assert.equal(canAccessFeature(proSession, 'sync'), true);
  assert.equal(canAccessFeature(proSession, 'build'), true);
  assert.equal(canAccessFeature(ownerSession, 'build'), true);
  assert.equal(canAccessFeature(null, 'ai'), false);
});

test('validateEmail normalizes valid emails and rejects invalid ones', () => {
  const ok = validateEmail('  Dev@Ravo.AO ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'dev@ravo.ao');

  assert.equal(validateEmail('').valid, false);
  assert.equal(validateEmail('not-an-email').valid, false);
  assert.throws(() => createSession('u1', 'bad', 'free'));
});
