import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const syntax = ['keyword', 'string', 'function', 'number', 'comment'];
const surfaces = ['workspace', 'panel', 'canvas', 'chrome', 'toolbar', 'hover'];
const themes = ['light', 'dark', 'high'];

function rgb(hex) {
  if (!/^#[a-f\d]{6}([a-f\d]{2})?$/i.test(hex)) {
    throw new Error(`Invalid editor color ${hex}`);
  }
  return hex.slice(1).match(/../g).map(channel => Number.parseInt(channel, 16) / 255);
}

function luminance([red, green, blue]) {
  const linear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

export function contrastRatio(foreground, background, underlay) {
  const backdrop = rgb(background);
  if (backdrop.length === 4) {
    if (!underlay) throw new Error('A translucent background requires an underlay');
    const alpha = backdrop.pop();
    const base = rgb(underlay);
    for (let index = 0; index < 3; index++) {
      backdrop[index] = backdrop[index] * alpha + base[index] * (1 - alpha);
    }
  }
  const [r, g, b, alpha = 1] = rgb(foreground);
  const foregroundLight = luminance([r, g, b].map((channel, index) => (
    channel * alpha + backdrop[index] * (1 - alpha)
  )));
  const backgroundLight = luminance(backdrop);
  return (Math.max(foregroundLight, backgroundLight) + 0.05)
    / (Math.min(foregroundLight, backgroundLight) + 0.05);
}

function tokenMap(css) {
  const map = new Map();
  const blocks = css.matchAll(/\.spacious-ide\[data-editor-theme="(\w+)"\](\[data-editor-syntax="accessible"\])?\s*\{([^}]+)\}/g);
  for (const [, theme, accessible, body] of blocks) {
    const name = accessible ? `${theme}/accessible` : theme;
    if (map.has(name)) throw new Error(`Duplicate editor palette ${name}`);
    const palette = new Map();
    for (const [, role, value] of body.matchAll(/--cc-([\w-]+):\s*([^;]+);/g)) {
      if (palette.has(role)) throw new Error(`Duplicate editor token ${name}/${role}`);
      const channels = rgb(value.trim());
      if ((role === 'scrim') !== (channels.length === 4)) {
        throw new Error(`Unexpected opacity for ${name}/${role}`);
      }
      palette.set(role, value.trim());
    }
    map.set(name, palette);
  }
  for (const name of [...themes, 'light/accessible', 'dark/accessible']) {
    if (!map.has(name)) throw new Error(`Missing editor palette ${name}`);
  }
  for (const [name, palette] of map) {
    if (name.endsWith('/accessible') && (palette.size !== syntax.length || syntax.some(role => !palette.has(role)))) {
      throw new Error(`Invalid syntax overrides in ${name}`);
    }
  }
  return map;
}

export function auditEditorContrast(css) {
  const map = tokenMap(css);
  const results = [];
  for (const [name, roles] of map) {
    const high = name === 'high';
    const requiredText = high ? 7 : 4.5;
    const palette = new Map([...map.get(name.split('/')[0]), ...roles]);
    function color(role) {
      if (!palette.has(role)) throw new Error(`Missing editor token ${name}/${role}`);
      return palette.get(role);
    }
    function check(foreground, background, minimum, underlay) {
      const ratio = contrastRatio(color(foreground), color(background), underlay && color(underlay));
      results.push({ theme: name, foreground, background, ratio, minimum });
    }
    for (const surface of surfaces) {
      for (const role of ['ink', 'muted']) check(role, surface, requiredText);
      for (const role of ['edge', 'focus', 'selected']) check(role, surface, 3);
    }
    for (const surface of ['canvas', 'current-line', 'error-fill']) {
      for (const role of ['ink', ...syntax]) check(role, surface, requiredText);
      check('error', surface, requiredText);
      check('selection', surface, 3);
      check('focus', surface, 3);
    }
    for (const surface of ['panel', 'workspace', 'chrome']) {
      check('disabled', surface, requiredText);
      check('success', surface, requiredText);
      check('warning', surface, requiredText);
      check('error', surface, requiredText);
    }
    check('line-number', 'chrome', requiredText);
    check('on-selection', 'selection', requiredText);
    check('on-selected', 'selected', requiredText);
    check('on-accent', 'accent', requiredText);
    check('stop-ink', 'stop-fill', requiredText);
    check('focus', 'focus-gap', 3);
    for (const surface of ['warm', 'mint']) check('decor-ink', surface, requiredText);
    for (const surface of ['ready-fill', 'tip-fill', 'error-fill']) {
      check('ink', surface, requiredText);
      check('edge', surface, 3);
    }
    for (const underlay of ['workspace', 'panel', 'canvas']) {
      check('dialog-keyline', 'scrim', 3, underlay);
    }
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const css = readFileSync(new URL('../app/editor-tokens.css', import.meta.url), 'utf8');
  const results = auditEditorContrast(css);
  const failures = results.filter(({ ratio, minimum }) => ratio < minimum);
  for (const { theme, foreground, background, ratio, minimum } of failures) {
    console.error(`${theme} ${foreground} on ${background}: ${ratio.toFixed(2)}:1 (requires ${minimum}:1)`);
  }
  console.log(`${results.length - failures.length}/${results.length} editor contrast checks passed.`);
  if (failures.length > 0) process.exitCode = 1;
}
