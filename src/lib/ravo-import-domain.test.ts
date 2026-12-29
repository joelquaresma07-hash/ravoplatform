import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IMPORT_LIMITS, inferImportType, validateImportFile } from './ravo-import-domain.ts';

const MB = 1024 * 1024;

test('inferImportType classifies extensions properly', () => {
  assert.equal(inferImportType('spec.pdf'), 'pdf');
  assert.equal(inferImportType('doc.docx'), 'docx');
  assert.equal(inferImportType('repo.zip'), 'zip');
  assert.equal(inferImportType('backup.json'), 'json');
  assert.equal(inferImportType('ui.png'), 'image');
  assert.equal(inferImportType('notes.txt'), 'text');
});

test('validateImportFile enforces per-type byte limits and ZIP entry cap', () => {
  assert.equal(validateImportFile('text', 50 * 1024).allowed, true);
  assert.equal(validateImportFile('text', 150 * 1024).allowed, false);
  assert.equal(validateImportFile('json', IMPORT_LIMITS.json.maxBytes + 1).allowed, false);
  assert.equal(validateImportFile('pdf', 49 * MB).allowed, true);
  assert.equal(validateImportFile('docx', 31 * MB).allowed, false);
  assert.equal(validateImportFile('image', 10 * MB).allowed, true);
  assert.equal(validateImportFile('zip', 20 * MB, 501).allowed, false);
  assert.equal(validateImportFile('zip', 20 * MB, 120).allowed, true);
  assert.equal(validateImportFile('json', 0).allowed, false);
});
