import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

type Theme = 'light' | 'dark' | 'high';

async function openEditor(page: Page, theme: Theme, bandwidth = 'saver') {
  await page.emulateMedia({
    colorScheme: theme === 'dark' ? 'dark' : 'light',
    contrast: theme === 'high' ? 'more' : 'no-preference',
    reducedMotion: 'reduce',
  });
  await page.addInitScript(mode => {
    localStorage.setItem('classcode-bandwidth', mode);
    localStorage.setItem('classcode-projects', JSON.stringify([{
      id: 'appearance-sample',
      name: 'Contrast sample',
      type: 'python',
      files: { 'main.py': '# Draw a number\nfor value in range(3):\n    print("Hello", value)', 'notes.py': 'print("Notes")' },
      version: 1,
      updated: new Date().toISOString(),
    }]));
  }, bandwidth);
  await page.goto('/?workspace=1');
  await page.getByRole('button', {name: /Contrast sample/}).click();
  const workspace = page.locator('.spacious-ide');
  await expect(workspace).toHaveAttribute('data-editor-theme', theme);
  return workspace;
}

test('full editor switches palettes and keeps selected text readable', async ({page}, info) => {
  test.setTimeout(60_000);
  const workspace = await openEditor(page, 'light', 'standard');
  const monaco = workspace.locator('.monaco-editor');
  await expect(monaco.locator('.compiler-monaco-current')).toBeVisible({timeout: 15_000});
  const line = monaco.locator('.view-line').first();
  await expect(line).toContainText('Draw a number');
  for (const theme of ['light', 'dark', 'high'] as const) {
    await expect(workspace).toHaveAttribute('data-editor-theme', theme);
    await line.click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+End');
    const selected = monaco.locator('.compiler-monaco-selection').first();
    const fill = monaco.locator('.selected-text').first();
    await expect(selected).toContainText('Draw a number');
    expect(await contrast(selected, ['color', 'background-color'], fill)).toBeGreaterThanOrEqual(theme === 'high' ? 7 : 4.5);
    await capture(workspace, info, `${theme}-full-editor`);
    if (theme === 'light') {
      await workspace.getByRole('button', {name: 'Dark mode', exact: true}).click();
    } else if (theme === 'dark') {
      await workspace.getByRole('button', {name: 'Reading & comfort'}).click();
      await workspace.getByRole('checkbox', {name: /High contrast/}).check();
      await page.keyboard.press('Escape');
    }
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(workspace.locator('.editor-status')).toBeFocused();
});

async function contrast(foreground: Locator, properties: [string, string], background?: Locator) {
  const first = await foreground.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property), properties[0]);
  const second = await (background ?? foreground).evaluate((element, property) => getComputedStyle(element).getPropertyValue(property), properties[1]);
  const luminance = (value: string) => {
    const rgb = value.match(/[\d.]+/g)?.slice(0, 3).map(channel => Number(channel) / 255);
    if (!rgb || rgb.length !== 3) throw new Error(`Expected a computed RGB color, got ${value}`);
    const linear = rgb.map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const [a, b] = [luminance(first), luminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function capture(workspace: Locator, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  await workspace.screenshot({path});
  await info.attach(name, {path, contentType: 'image/png'});
}

for (const theme of ['light', 'dark', 'high'] as const) {
  test(`${theme} compiler applies readable code, selection, and focus colors`, async ({page}, info) => {
    test.setTimeout(60_000);
    const workspace = await openEditor(page, theme);
    const editor = workspace.getByRole('textbox', {name: 'Code editor'});
    const surface = workspace.locator('.light-editor-surface');
    const preview = workspace.locator('.light-editor-surface pre');
    const minimum = theme === 'high' ? 7 : 4.5;

    for (const role of ['keyword', 'string', 'number', 'comment']) {
      expect(await contrast(preview.locator(`.syntax-${role}`).first(), ['color', 'background-color'], surface)).toBeGreaterThanOrEqual(minimum);
    }
    const main = workspace.getByRole('tab', {name: 'main.py'});
    const notes = workspace.getByRole('tab', {name: 'notes.py'});
    expect(await contrast(main, ['background-color', 'background-color'], notes)).toBeGreaterThanOrEqual(3);
    await expect(main.locator('.compiler-selected-mark')).toBeVisible();
    const output = workspace.getByRole('button', {name: 'Output', exact: true});
    const previewButton = workspace.getByRole('button', {name: 'Preview', exact: true});
    expect(await contrast(output, ['background-color', 'background-color'], previewButton)).toBeGreaterThanOrEqual(3);
    await expect(output.locator('.compiler-selected-mark')).toBeVisible();

    await page.keyboard.press('Tab');
    await main.focus();
    await expect(main).toHaveCSS('outline-width', '4px');
    await page.keyboard.press('ArrowRight');
    await expect(notes).toBeFocused();
    await expect(notes).toHaveAttribute('aria-selected', 'true');
    await expect(editor).toHaveValue('print("Notes")');
    await page.keyboard.press('ArrowLeft');
    await editor.focus();
    await editor.press('ControlOrMeta+a');
    const selection = preview.locator('.compiler-selected-code').first();
    await expect(selection).toBeAttached();
    expect(await contrast(selection, ['color', 'background-color'])).toBeGreaterThanOrEqual(minimum);
    expect(await contrast(selection, ['background-color', 'background-color'], surface)).toBeGreaterThanOrEqual(3);
    await capture(workspace, info, `${theme}-keyboard-and-selection`);
    await editor.press('Escape');
    await editor.press('Tab');
    await expect(editor).not.toBeFocused();

    const comfort = workspace.getByRole('button', {name: 'Reading & comfort'});
    await comfort.click();
    const dialog = workspace.getByRole('dialog', {name: 'Reading & comfort'});
    await expect(dialog.getByRole('button', {name: 'Close reading preferences'})).toBeFocused();
    const done = dialog.getByRole('button', {name: 'Done'});
    expect(await contrast(done, ['color', 'background-color'])).toBeGreaterThanOrEqual(minimum);
    await dialog.getByLabel('Code font size').selectOption('22');
    await dialog.getByLabel('Line spacing').selectOption('1.9');
    await dialog.getByRole('checkbox', {name: /Colorblind-safe syntax/}).check();
    await expect(workspace).toHaveAttribute('data-editor-syntax', 'accessible');
    const axe = await new AxeBuilder({page}).include('.comfort-dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map(({id, nodes}) => ({id, elements: nodes.map(node => node.target)}))).toEqual([]);
    await capture(workspace, info, `${theme}-reading-comfort`);
    await page.keyboard.press('Escape');
    await expect(comfort).toBeFocused();
    await expect(editor).toHaveCSS('line-height', '42px');
  });
}

test('the compiler fits a 320px screen and honors forced colors', async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  const workspace = await openEditor(page, 'light');
  await page.emulateMedia({forcedColors: 'active'});
  await expect(workspace).toHaveAttribute('data-editor-theme', 'high');
  expect(await workspace.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(320);
  const panes = workspace.getByRole('navigation', {name: 'Workspace panes'});
  await panes.getByRole('button', {name: 'Output'}).click();
  await expect(panes.getByRole('button', {name: 'Output'})).toHaveAttribute('aria-pressed', 'true');
  await expect(workspace.locator('.result-pane')).toBeVisible();
  await workspace.getByRole('button', {name: 'Reading & comfort'}).click();
  await expect(workspace.getByRole('checkbox', {name: /High contrast/})).toBeDisabled();
});

for (const theme of ['light', 'dark', 'high'] as const) {
  test(`${theme} compiler distinguishes running, output, and an error line`, async ({page}, info) => {
    test.setTimeout(60_000);
    await page.route('**/python-worker.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `self.onmessage = ({data}) => {
        postMessage({ready: true});
        setTimeout(() => {
          if (data.code.includes('broken')) {
            postMessage({text: '  File "main.py", line 1\\nSyntaxError: invalid syntax', error: true, done: true});
          } else {
            postMessage({text: 'Three numbers'});
            postMessage({done: true});
          }
        }, 900);
      };`,
    }));
    const workspace = await openEditor(page, theme);
    const status = workspace.locator('.compiler-run-status');
    const run = workspace.getByRole('button', {name: 'Run', exact: true});
    await expect(status).toHaveText('Ready');
    await run.click();
    await expect(status).toHaveText('Running');
    await capture(workspace, info, `${theme}-running`);
    await expect(workspace.getByText('Execution finished.', {exact: true})).toBeVisible();
    await capture(workspace, info, `${theme}-successful-output`);
    await workspace.getByRole('textbox', {name: 'Code editor'}).fill('broken:');
    await run.click();
    await expect(status).toHaveText('Error');
    const gutter = workspace.getByLabel('Line 1, error');
    await expect(gutter).toBeVisible();
    expect(await contrast(gutter, ['color', 'background-color'], workspace.locator('.light-line-gutter'))).toBeGreaterThanOrEqual(theme === 'high' ? 7 : 4.5);
    const card = workspace.locator('.friendly-analysis');
    await expect(card).toContainText('Here’s a clue');
    expect(await contrast(card, ['color', 'background-color'])).toBeGreaterThanOrEqual(theme === 'high' ? 7 : 4.5);
    await capture(workspace, info, `${theme}-error`);
  });
}
