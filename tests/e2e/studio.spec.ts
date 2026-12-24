import { test, expect, type Page } from '@playwright/test';
const action = (p: Page, id: string) => p.locator('[data-act="' + id + '"]:visible').first();
const click = (p: Page, id: string) => action(p, id).click();
async function ready(p: Page, view = '') {
  await p.goto('/' + view, { waitUntil: 'networkidle' });
}
test('carrier recovery keeps its reservation, one shipment and the same record', async ({ page }) => {
  await ready(page);
  await page.getByLabel('Test scenario').selectOption('fail');
  await click(page, 'run');
  await expect(page.locator('.runState .status')).toHaveText('Carrier error');
  await expect(page.locator('.outputFoot .stats b')).toHaveText(['3', '9', '0', '1']);
  await expect(page.locator('.carrierLabel')).toHaveCount(0);
  await expect(page.locator('.labelSlot')).toHaveCount(1);
  await click(page, 'proof:receipt');
  await expect(page.locator('.mailEmpty')).toContainText('Retry shipping');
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
  await expect(page.locator('.outputFoot .stats b')).toHaveText(['3', '9', '1', '2']);
  await expect(page.locator('.carrierLabel')).toHaveCount(1);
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
  await click(page, 'proof:receipt');
  await expect(page.locator('.mail')).toContainText('MSG-10482');
  await click(page, 'history');
  await expect(page.locator('.filters b')).toHaveText(['12', '7', '2', '3']);
  await click(page, 'record:1842');
  await expect(page.locator('.drawer .ev')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('invalid numbers cannot launch the previous order', async ({ page }) => {
  await ready(page);
  const qty = page.getByLabel('Order qty', { exact: true });
  for (const id of ['step', 'run']) {
    await qty.fill('0');
    await click(page, id);
    await expect(page.getByRole('alert').filter({ hasText: 'Whole numbers only' })).toBeVisible();
    await expect(page.locator('.runState .ready')).toBeVisible();
    await expect(page.locator('.tabs bdi')).toHaveText('0');
  }
  await qty.fill('1');
  await click(page, 'step');
  await expect(page.locator('.tabs bdi')).toHaveText('1');
});
test('an Arabic mobile backorder never creates a parcel or receipt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, '?lang=ar');
  await page.getByLabel('حالة التجربة').selectOption('hold');
  await click(page, 'run');
  await expect(page.locator('.runState .backorder')).toBeVisible();
  await expect(page.locator('.outputFoot .stats b')).toHaveText(['0', '1', '0', '0']);
  await click(page, 'node:email');
  await click(page, 'pane:io');
  await expect(page.locator('.mail')).toHaveCount(0);
  expect(JSON.parse(await page.locator('pre').first().innerText())).toEqual({});
  await click(page, 'language');
  await expect(page.locator('.runState .status')).toHaveText('On hold');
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
test('the guided map and data panel can be inspected and moved with a keyboard', async ({ page }) => {
  await ready(page);
  const node = action(page, 'node:reserve');
  const old = await node.boundingBox();
  await node.press('Shift+ArrowDown');
  expect((await node.boundingBox())!.y).toBeGreaterThan(old!.y);
  await node.press('Enter');
  await action(page, 'pane:io').press('Enter');
  expect(JSON.parse(await page.locator('.io pre').last().innerText())).toEqual({
    reserved: 3,
    remaining: 9,
  });
  await click(page, 'arrange');
  expect((await node.boundingBox())!.y).toBeCloseTo(old!.y, 0);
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
