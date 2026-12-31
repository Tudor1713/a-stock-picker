const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const file = path.resolve(__dirname, '../index.html');
  const html = fs.readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const main = scripts.find(match => !match[1].trim())[2];
  new vm.Script(main);
  for (const match of scripts.filter(match => /application\/json/.test(match[1]))) JSON.parse(match[2]);
  for (const marker of ['fuyao.aicubes.cn', 'X-api-key', 'const Direct', 'sync-key', 'trade-review-document']) {
    assert(!html.includes(marker), `Unexpected removed channel or document: ${marker}`);
  }
  assert(!/[A-Z]:\\(?:Users|Documents)|C:\/Users\//.test(html), 'Local filesystem path embedded in HTML');

  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PICKER_CHROME_PATH ? { executablePath: process.env.PICKER_CHROME_PATH } : {}),
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
    });
    await context.addInitScript(() => {
      // Synthetic old preferences verify the removed channel is never read.
      localStorage.setItem('astock-console:mode', 'direct');
      localStorage.setItem('astock-console:key', 'unused-test-fixture');
      window.__oldCredentialReads = [];
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key === 'astock-console:key') window.__oldCredentialReads.push(key);
        return get.call(this, key);
      };
    });
    const requests = [];
    await context.route('**/*', route => {
      const req = route.request();
      if (/^(file:|data:|blob:)/.test(req.url())) return route.continue();
      requests.push({ url: req.url(), headers: req.headers() });
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = pathToFileURL(file).href;
    for (const route of ['pick-mix', 'newhigh', 'chan', 'below-baseline']) {
      await page.goto(`${base}#/${route}`);
      await page.locator('.pick-head').waitFor();
      await page.waitForFunction(() => !LiveQuotes.state.busy);
      assert.equal(await page.locator('#view h1').innerText(), '选股?');
      assert.equal(await page.locator('.pick-tabs a').count(), 4);
      assert.equal(await page.locator('.crumb').count(), 0);
      assert.deepEqual(await page.evaluate(() => window.__oldCredentialReads), []);
      console.log(`PASS ${route}`);
    }
    const checkbox = page.locator('#bb-include-st');
    assert.equal(await checkbox.isChecked(), false);
    const excluded = await page.evaluate(() => bbAnalysis().below.length);
    assert.equal(await page.evaluate(() => bbAnalysis().below.some(row => /ST|退市|退$/i.test(row.name))), false);
    await checkbox.check();
    assert((await page.evaluate(() => bbAnalysis().below.length)) > excluded);
    await checkbox.uncheck();
    assert.equal(await page.evaluate(() => bbAnalysis().below.length), excluded);

    await page.locator('#sync-btn').click();
    await page.locator('#sync-panel[data-open="1"]').waitFor();
    assert.equal(await page.locator('#sync-key').count(), 0);
    assert(!/API Key|取数通道|同花顺 API/.test(await page.locator('#sync-panel').innerText()));
    await page.keyboard.press('Escape');
    await page.goto(`${base}#/chan`);
    await page.locator('.chan-kpis').waitFor();
    assert.equal(await page.locator('.chan-kpis>.kpi').count(), 6);
    const tops = await page.locator('.chan-kpis>.kpi').evaluateAll(elements => elements.map(el => Math.round(el.getBoundingClientRect().top)));
    assert.equal(new Set(tops).size, 1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(350);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(requests.every(request => !request.url.includes('fuyao') && !Object.hasOwn(request.headers, 'x-api-key')));
    // A local viewer may deny History writes. Even a retired bookmark must
    // still open a usable default view from the bundled snapshot.
    const restricted = await context.newPage();
    restricted.on('pageerror', error => errors.push(error.message));
    await restricted.route(/^https?:/, route => route.abort());
    await restricted.addInitScript(() => {
      history.replaceState = () => { throw new DOMException('blocked', 'SecurityError'); };
    });
    await restricted.goto(page.url().split('#')[0] + '#/retired');
    await restricted.locator('.pick-head').first().waitFor({ timeout: 8000 });
    await restricted.close();
    console.log('PASS retired bookmark with restricted local history');
    assert.deepEqual(errors, []);
    console.log('PASS ST default/toggle, source panel, desktop/mobile layout, legacy channel and runtime errors');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
