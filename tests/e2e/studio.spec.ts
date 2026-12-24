import { test, expect, type Page } from '@playwright/test';
const action = (p: Page, id: string) => p.locator('[data-act="' + id + '"]:visible').first();
const click = (p: Page, id: string) => action(p, id).click();
async function ready(p: Page, view = '') {
  await p.goto('/' + view, { waitUntil: 'networkidle' });
}
const pick = (p: Page, name: string) => p.getByRole('radio', { name }).check();
const stats = (p: Page) => p.locator('.studio .stats dd');
const lane = (p: Page, step: string) => p.locator('.lane[data-to=' + step + ']');
const parcel = (p: Page) => p.locator('.parcel');

test('carrier recovery keeps its reservation, one shipment and the same record', async ({ page }) => {
  await ready(page);
  await pick(page, 'Carrier outage');
  await click(page, 'run');
  await expect(page.locator('.runState .status')).toHaveText('Carrier error');
  await expect(page.locator('.headline')).toHaveText(/The carrier failed\.\s3 units stay reserved\./);
  await expect(stats(page)).toHaveText(['3', '9', '0', '1']);
  // The tape keeps what it holds and tears before the step that failed.
  await expect(lane(page, 'reserve')).toHaveAttribute('data-laid', 'full');
  await expect(lane(page, 'ship')).toHaveAttribute('data-laid', 'torn');
  await expect(lane(page, 'email')).toHaveAttribute('data-laid', 'none');
  await expect(parcel(page)).toHaveAttribute('data-parcel', 'failed');
  await expect(page.locator('.slip')).not.toHaveAttribute('data-printed');
  await click(page, 'paper:receipt');
  await expect(page.locator('.noReceipt')).toContainText('Retry shipping');
  await click(page, 'step');
  await expect(page.locator('.runState .status')).toHaveText('Paused');
  await click(page, 'dash');
  await click(page, 'choose:ORD-10479');
  await click(page, 'open:ORD-10479');
  await click(page, 'dash');
  await click(page, 'choose:ORD-10482');
  await click(page, 'open:ORD-10482');
  await click(page, 'run');
  await expect(page.locator('.runState .status')).toHaveText('Completed');
  await expect(page.locator('.runState .mono')).toHaveText('1,410 ms');
  await expect(stats(page)).toHaveText(['3', '9', '1', '2']);
  await expect(lane(page, 'ship')).toHaveAttribute('data-laid', 'full');
  await expect(parcel(page)).toHaveAttribute('data-parcel', 'shipped');
  await expect(page.getByRole('img', { name: /3 inside.+SHP-10482/ })).toBeVisible();
  const bars = await page.locator('.track').evaluateAll((tracks) =>
    tracks.map((track) => {
      const whole = track.getBoundingClientRect(),
        bar = track.firstElementChild!.getBoundingClientRect();
      return [bar.left - whole.left, bar.right - whole.left].map((x) =>
        Math.round((x / whole.width) * 1410),
      );
    }),
  );
  expect(bars).toEqual([
    [0, 120],
    [120, 200],
    [200, 360],
    [360, 780],
    [780, 1200],
    [1200, 1410],
  ]);
  await click(page, 'paper:receipt');
  await expect(page.locator('.slip')).toContainText('MSG-10482');
  await click(page, 'history');
  await expect(page.locator('.filters b')).toHaveText(['12', '7', '2', '3']);
  await click(page, 'record:1842');
  await expect(page.locator('.drawer .event')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('the retry next to the failed step does the same as the one in the dock', async ({ page }) => {
  await ready(page);
  await pick(page, 'Carrier outage');
  await click(page, 'run');
  await click(page, 'retry');
  await expect(page.locator('.runState .status')).toHaveText('Completed');
  await expect(stats(page)).toHaveText(['3', '9', '1', '2']);
});
test('an invalid number also stops the retry next to the failed step', async ({ page }) => {
  await ready(page);
  await pick(page, 'Carrier outage');
  await click(page, 'run');
  await page.getByLabel('Order qty', { exact: true }).fill('0');
  await click(page, 'retry');
  await expect(page.getByRole('alert').filter({ hasText: 'Whole numbers only' })).toBeVisible();
  await expect(stats(page)).toHaveText(['3', '9', '0', '1']);
});
test('invalid numbers cannot launch the previous order', async ({ page }) => {
  await ready(page);
  const qty = page.getByLabel('Order qty', { exact: true });
  for (const id of ['step', 'run']) {
    await qty.fill('0');
    await click(page, id);
    await expect(page.getByRole('alert').filter({ hasText: 'Whole numbers only' })).toBeVisible();
    await expect(page.locator('.runState .ready')).toBeVisible();
    await expect(page.locator('.event')).toHaveCount(0);
  }
  await qty.fill('1');
  await click(page, 'step');
  await expect(page.locator('.event')).toHaveCount(1);
});
test('an Arabic mobile backorder never creates a parcel or receipt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, '?lang=ar');
  await pick(page, 'مخزون ناقص');
  await click(page, 'run');
  await expect(page.locator('.runState .backorder')).toBeVisible();
  await expect(stats(page)).toHaveText(['0', '1', '0', '0']);
  await expect(lane(page, 'hold')).toHaveAttribute('data-laid', 'full');
  await expect(parcel(page)).toHaveAttribute('data-parcel', 'empty');
  // On a phone the steps stack, so the tape must lead to the step right below it.
  const steps = await page.locator('.station').evaluateAll((list) =>
    list
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((step) => (step as HTMLElement).dataset.step),
  );
  expect(steps.slice(0, 3)).toEqual(['order', 'check', 'hold']);
  await click(page, 'node:email');
  await expect(page.locator('.stepCard h2')).toHaveText('معاينة الإيصال');
  expect(JSON.parse(await page.locator('.stepCard pre').first().innerText())).toEqual({});
  await click(page, 'paper:receipt');
  await expect(page.locator('.noReceipt')).toBeVisible();
  await click(page, 'language');
  await expect(page.locator('.runState .status')).toHaveText('On hold');
});
test('the studio opens without errors, whatever draws its graphics', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await ready(page);
  await click(page, 'run');
  await expect(page.locator('.runState .status')).toHaveText('Completed');
  expect(errors).toEqual([]);
});
test('still pictures tell the same story where 3D graphics are not available', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await ready(page);
  await expect(page.getByRole('img', { name: /open and empty/ })).toBeVisible();
  await pick(page, 'Carrier outage');
  await click(page, 'run');
  await expect(page.getByRole('img', { name: /closed, no shipping label/ })).toBeVisible();
  await click(page, 'run');
  await expect(page.getByRole('img', { name: /SHP-10482/ })).toBeVisible();
  await expect(page.locator('.parcel')).not.toHaveAttribute('data-live');
});
test('nothing scrolls sideways, from a small phone to a desktop, in either language', async ({ page }) => {
  for (const path of ['', '?view=dash', '?view=history', '?lang=ar', 'library']) {
    await ready(page, path);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path + ' at ' + width)
        .toBeLessThanOrEqual(0);
    }
  }
});
test('the free-form editor restores connections from older switch examples', async ({ page }) => {
  await ready(page, 'library');
  await page.evaluate(() => {
    const key = 'flowforge-demo-flows',
      flows = JSON.parse(localStorage.getItem(key)!);
    const logic = flows.find((f: { id: string }) => f.id === 'flow-data-sync').nodes[3];
    logic.data.nodeType = 'switch-node';
    localStorage.setItem(key, JSON.stringify(flows));
  });
  await ready(page, 'editor/flow-data-sync');
  await expect(page.locator('.react-flow__edge')).toHaveCount(5);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  const contents = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  expect(
    JSON.parse(contents)
      .edges.slice(-2)
      .map((e: { sourceHandle: string }) => e.sourceHandle),
  ).toEqual(['output', 'output']);
});
test('a JSON round trip preserves all welcome steps and rejects a malformed label', async ({ page }) => {
  await ready(page, 'editor/flow-welcome-email');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  const contents = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  const bad = JSON.parse(contents);
  bad.nodes[3].data.properties.message = { text: 'demo' };
  await page.getByRole('button', { name: 'استيراد مسار', exact: true }).click();
  const field = page.locator('textarea:visible').last();
  await field.fill(JSON.stringify(bad));
  await page.getByRole('button', { name: 'استيراد المسار' }).click();
  await expect(page.getByText('فشل استيراد المسار.', { exact: false })).toBeVisible();
  await field.fill(contents);
  await page.getByRole('button', { name: 'استيراد المسار' }).click();
  await expect(page).not.toHaveURL(/flow-welcome-email/);
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
});

test('the workflow name shortcut saves the focused draft before blur', async ({ page }) => {
  await ready(page, 'editor/flow-welcome-email');
  await page.getByRole('button', { name: 'مسار رسالة الترحيب' }).click();
  const field = page.getByLabel('اسم المسار', { exact: true });
  await field.fill('Sample welcome');
  await field.press('Control+s');
  await expect(page.getByRole('button', { name: 'حفظ', exact: true })).toBeDisabled();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Sample welcome' })).toBeVisible();
});

test('legacy data with non-text labels stays editable and is not silently rewritten', async ({
  page,
}) => {
  await ready(page, 'library');
  await page.evaluate(() => {
    const key = 'flowforge-demo-flows';
    const flows = JSON.parse(localStorage.getItem(key)!);
    flows[0].nodes[3].data.properties.message = { text: 'demo' };
    flows[1].nodes[1].data.properties.method = { text: 'demo' };
    localStorage.setItem(key, JSON.stringify(flows));
  });
  for (const [id, n] of [
    ['flow-welcome-email', 4],
    ['flow-data-sync', 6],
  ] as const) {
    await ready(page, 'editor/' + id);
    await expect(page.locator('.react-flow__node')).toHaveCount(n);
  }
  const value = await page.evaluate(
    () => JSON.parse(localStorage.getItem('flowforge-demo-flows')!)[0].nodes[3].data.properties.message,
  );
  expect(value).toEqual({ text: 'demo' });
});

test('a stale tab exports its draft without overwriting newer work and offers a separate copy', async ({
  page,
  context,
}) => {
  await ready(page, 'editor/flow-welcome-email');
  const second = await context.newPage();
  await ready(second, 'editor/flow-welcome-email');
  await page.getByRole('button', { name: 'مسار رسالة الترحيب' }).click();
  const rename = page.getByLabel('اسم المسار');
  await rename.fill('Latest edit');
  await rename.press('Control+s');
  await expect(page.getByRole('button', { name: 'Latest edit' })).toBeVisible();
  await Promise.all([
    second.waitForEvent('download'),
    second.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  await second.getByRole('button', { name: 'تشغيل', exact: true }).click();
  await expect(second.getByRole('alert').filter({ hasText: 'تبويب آخر' })).toBeVisible();
  await second.getByRole('button', { name: 'حفظ نسخة مستقلة' }).click();
  await expect(second).not.toHaveURL(/flow-welcome-email/);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Latest edit' })).toBeVisible();
});
test('export retains named and animated edges, including in an unsaved tab', async ({ page }) => {
  await ready(page, 'library');
  const flow = await page.evaluate(() => JSON.parse(localStorage.getItem('flowforge-demo-flows')!)[0]);
  flow.name = 'Label sample';
  flow.edges[0].label = 'Approved';
  flow.edges[0].animated = true;
  await page.getByRole('button', { name: 'استيراد مسار', exact: true }).click();
  await page.getByLabel('بيانات المسار').fill(JSON.stringify(flow));
  await page.getByRole('button', { name: 'استيراد المسار', exact: true }).click();
  await page.getByRole('link', { name: /Label sample/ }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  const contents = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  expect(JSON.parse(contents).edges).toEqual(flow.edges);
});
test('interrupted library execution never leaves a permanent running result', async ({ page }) => {
  await ready(page, 'editor/flow-welcome-email');
  await page.getByRole('button', { name: 'تشغيل', exact: true }).click();
  await expect(page.locator('.builder [aria-busy=true]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'استيراد مسار', exact: true })).toBeDisabled();
  await page.reload({ waitUntil: 'networkidle' });
  const statuses = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('flowforge-demo-runs')!).map(
      (run: { status: string }) => run.status,
    ),
  );
  expect(statuses).not.toContain('running');
  expect(statuses).toHaveLength(5);
});
test('library can create and export temporary workflows when persistent storage is blocked', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Unavailable', 'SecurityError');
      },
    }),
  );
  await ready(page, 'library');
  await expect(page.locator('.storageWarning')).toContainText('مؤقتة');
  await page.getByRole('button', { name: 'مسار جديد', exact: true }).click();
  await page.locator('[data-node-type=manual-trigger]:visible').press('Enter');
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.getByRole('button', { name: 'حفظ', exact: true })).toBeDisabled();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  const contents = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  expect(JSON.parse(contents).nodes[0].data.nodeType).toBe('manual-trigger');
});
test('the guided map can be inspected with a keyboard', async ({ page }) => {
  await ready(page);
  await action(page, 'node:reserve').press('Enter');
  await expect(page.locator('.stepCard h2')).toHaveText('Reserve stock');
  expect(JSON.parse(await page.locator('.stepCard pre').last().innerText())).toEqual({
    reserved: 3,
    remaining: 9,
  });
});
test('tape in the library and the editor shows how far a run got', async ({ page }) => {
  await ready(page, 'library');
  const sync = page.locator('.libraryItem', { hasText: 'مسار مزامنة البيانات' });
  await expect(sync.locator('.flowPreview > path[data-state=done]')).toHaveCount(4);
  await expect(sync.locator('.flowPreview > path:not([data-state])')).toHaveCount(1);
  await ready(page, 'editor/flow-welcome-email');
  await expect(page.locator('.react-flow__edge.taped')).toHaveCount(0);
  await page.getByRole('button', { name: 'تشغيل', exact: true }).click();
  await expect(page.locator('.react-flow__edge.taped')).toHaveCount(3);

  await page.locator('.react-flow__node[data-id=node-2]').click();
  await page.locator('label', { has: page.locator('#prop-simulateFailure') }).click();
  await page.getByRole('button', { name: 'تشغيل', exact: true }).click();
  await expect(page.locator('.react-flow__edge.torn')).toHaveCount(1);
  await expect(page.locator('.react-flow__edge.taped')).toHaveCount(0);
  await expect(page.locator('.executionPanel')).toContainText('فشل');
  await ready(page, 'library');
  const welcome = page.locator('.libraryItem', { hasText: 'مسار رسالة الترحيب' });
  await expect(welcome.locator('.flowPreview > path[data-state=failed]')).toHaveCount(1);
  await expect(welcome.locator('.flowPreview > g[data-state=done]')).toHaveCount(1);
});
test('a link drawn after a run is not shown as one the run took', async ({ page }) => {
  await ready(page, 'library');
  await page.evaluate(() => {
    const key = 'flowforge-demo-flows';
    const flows = JSON.parse(localStorage.getItem(key)!);
    const [first] = flows[0].edges;
    flows[0].edges.push({ ...first, id: 'drawn-later', target: 'node-3' });
    localStorage.setItem(key, JSON.stringify(flows));
  });
  await page.reload({ waitUntil: 'networkidle' });
  const links = page.locator('.libraryItem').first().locator('.flowPreview > path');
  await expect(links).toHaveCount(4);
  await expect(links.and(page.locator('[data-state=done]'))).toHaveCount(3);
});
test('the 3D parcel starts without errors when graphics are available', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  // The test browser draws in software and says so. Hide that, and the page takes the 3D path.
  await page.addInitScript(() => {
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === 0x1f01 ? 'Test graphics' : read.call(this, name);
    };
  });
  await page.goto('/');
  await page.waitForSelector('.parcel[data-live]', { timeout: 60_000 });
  expect(errors).toEqual([]);
});
test('shared links carry a preview image on the studio and the library', async ({ page, request }) => {
  for (const path of ['', 'library']) {
    await ready(page, path);
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(new URL(image!).origin).toBe('https://flowforge-demo.vercel.app');
    const response = await request.get(new URL(image!).pathname);
    expect(response.headers()['content-type']).toBe('image/png');
  }
});
test('returning through browser history restores the open draft without saving it', async ({ page }) => {
  await ready(page, 'library');
  const welcome = page.locator('.libraryItem a').first();
  await welcome.click();
  await page.locator('[data-node-type=console-log]:visible').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(5);
  await page.goBack();
  await welcome.click();
  await expect(page.locator('.react-flow__node')).toHaveCount(5);
  const persisted = await page.evaluate(
    () => JSON.parse(localStorage.getItem('flowforge-demo-flows')!)[0].nodes.length,
  );
  expect(persisted).toBe(4);
});
test('Back leaves the library after its open workflow was deleted', async ({ page }) => {
  await ready(page);
  await ready(page, 'library');
  await page.locator('.libraryItem a').first().click();
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await page.locator('.builderToolbar button').first().click();
  await expect(page).toHaveURL(/\/library$/);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByTitle('حذف').first().click();
  await expect(page.locator('.libraryItem')).toHaveCount(3);
  await page.goBack();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.locator('.libraryItem')).toHaveCount(3);
  await page.goBack();
  await expect(page.locator('.libraryItem')).toHaveCount(3);
  await page.goBack();
  await expect(page.locator('.forge')).toBeVisible();
});
test('editing an expression preserves line breaks and independent node labels', async ({ page }) => {
  await ready(page, 'editor/flow-data-sync');
  const source = await page.evaluate(() => JSON.parse(localStorage.getItem('flowforge-demo-flows')!)[1]);
  await page.locator('.react-flow__node[data-id=node-3]').click();
  const code = '{\n  "value": 42\n}';
  await page.locator('textarea#prop-expression:visible').fill(code);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير مسار', exact: true }).click(),
  ]);
  const data = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'));
  expect(data.nodes[0].label).toBe(source.nodes[0].label);
  expect(data.nodes[2].data.properties.expression).toBe(code);
});
test('independent edits from two tabs survive concurrent saves', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([ready(page, 'editor/flow-welcome-email'), ready(other, 'editor/flow-data-sync')]);
  const rename = async (p: Page, name: string) => {
    await p.locator('.builderToolbar>div:first-child button').last().click();
    const field = p.getByLabel('اسم المسار');
    await field.fill(name);
    await field.press('Enter');
  };
  await Promise.all([rename(page, 'One'), rename(other, 'Two')]);
  await Promise.all(
    [page, other].map(async (p) => {
      const save = p.getByRole('button', { name: 'حفظ', exact: true });
      await save.click();
      await expect(save).toBeDisabled();
    }),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('flowforge-demo-flows')!)
          .slice(0, 2)
          .map((f: { name: string }) => f.name),
      ),
    )
    .toEqual(['One', 'Two']);
});

test('mobile step strip opens a readable inspector and can detach a link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, 'editor/flow-welcome-email');
  await page.locator('.stepStrip button').nth(1).click();
  await expect(page.getByRole('dialog')).toContainText('تنسيق بيانات البريد');
  const links = page.locator('dialog .linkActions button:not(.removeNode)');
  await expect(links).toHaveCount(2);
  page.once('dialog', (dialog) => dialog.accept());
  await links.first().click();
  await expect(links).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
});
