import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { auditEditorContrast, contrastRatio } from '../scripts/audit-editor-contrast.mjs';

const source = readFileSync(new URL('../app/editor-tokens.css', import.meta.url), 'utf8');

test('compiler tokens meet their contrast thresholds in all three themes and both syntax palettes', () => {
  const results = auditEditorContrast(source);
  assert.deepEqual(new Set(results.map(result => result.theme)), new Set([
    'light', 'dark', 'high', 'light/accessible', 'dark/accessible',
  ]));
  assert.deepEqual(results.filter(result => result.ratio < result.minimum), []);
});

test('the audit detects color camouflage and refuses a missing contrast token', () => {
  const camouflage = source.replace('--cc-selected: #1E2A4A;', '--cc-selected: #EEE8FF;');
  const hidden = auditEditorContrast(camouflage).find(result => (
    result.theme === 'light' && result.foreground === 'selected' && result.background === 'chrome'
  ));
  assert.equal(hidden.ratio, 1);
  assert.equal(hidden.minimum, 3);
  assert.throws(() => auditEditorContrast(source.replace('--cc-keyword: #FF9DB1;', '')), /Missing editor token dark\/keyword/);
});

test('the contrast calculation composites translucent backdrops over their actual surface', () => {
  assert.equal(contrastRatio('#FFFFFF', '#000000'), 21);
  assert.equal(contrastRatio('#000000', '#FFFFFF00', '#000000'), 1);
  assert.throws(() => contrastRatio('#FFFFFF', '#00000088'), /underlay/);
});
