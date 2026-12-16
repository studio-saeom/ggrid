import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';

const example = name => new URL('../examples/' + name + '.html', import.meta.url).href;

async function inventory(page) {
  await page.goto(example('inventory'));
  await page.locator('#search').fill('Seoul');
  await page.getByText('3 products', { exact: true }).waitFor();
  const total = page.locator('.gg-totals [data-col="available"]');
  await total.getByText('20', { exact: true }).waitFor();
  const row = page.locator('.gg-body .gg-row').filter({ hasText: 'USB-C hub' });
  await row.locator('[data-col="stock"]').dblclick();
  const editor = page.locator('.gg-editor-input');
  await editor.fill('80');
  await editor.press('Enter');
  await row.getByText('In stock', { exact: true }).waitFor();
  await total.getByText('52', { exact: true }).waitFor();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
  assert.equal(file.suggestedFilename(), 'inventory.csv');
  const csv = await readFile(await file.path(), 'utf8');
  const lines = csv.trim().split(/\r?\n/);
  assert.equal(lines.length, 4);
  assert.ok(lines.slice(1).every(line => line.includes('Seoul')));
  assert.ok(lines.some(line => line.includes('IO-215') && line.includes(',80,40,40,')));
  await file.delete();
}

async function largeData(page) {
  await page.goto(example('large-data'));
  await page.locator('#size').selectOption('1000000');
  for (const [button, index] of [['last', 999999], ['first', 0], ['middle', 500000], ['last', 999999]]) {
    await page.locator('#' + button).click();
    await page.waitForFunction(i => {
      const body = document.querySelector('#grid .gg-body');
      const row = body.querySelector('[data-idx="' + i + '"]');
      if (!row) return false;
      const a = row.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    }, index);
    const mounted = await page.locator('#grid .gg-row').count();
    assert.ok(mounted > 0 && mounted < 150, 'Mounted ' + mounted + ' rows');
  }
}

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 860 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route(/^https?:/, route => {
      errors.push('Unexpected network request');
      return route.abort();
    });
    await inventory(page);
    await largeData(page);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'passed inventory, CSV and one million rows');
  } finally {
    await browser.close();
  }
}
