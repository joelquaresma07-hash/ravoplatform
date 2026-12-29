import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeLocale, translate } from './ravo-i18n.ts';

test('i18n defaults to pt-PT and supports English', () => {
  assert.equal(normalizeLocale(undefined), 'pt-PT');
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('pt-AO'), 'pt-PT');

  assert.equal(translate('pt-PT', 'nav.projects'), 'Projetos');
  assert.equal(translate('en', 'nav.projects'), 'Projects');
  assert.equal(translate('en', 'nonexistent.key'), 'nonexistent.key');
});
