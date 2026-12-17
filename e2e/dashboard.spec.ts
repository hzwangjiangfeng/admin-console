import { expect, test, type Locator } from '@playwright/test';

test('shows article aggregates and refreshes the dashboard after submitting from a metric link', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00.000Z'));
  await page.goto('/admin/dashboard');

  const dashboardNav = page.getByRole('link', { name: '数据看板', exact: true });
  const articlesNav = page.getByRole('link', { name: '文章管理', exact: true });
  await expect(dashboardNav).toHaveAttribute('aria-current', 'page');
  const breadcrumb = page.getByRole('navigation', { name: '面包屑导航' });
  await expect(breadcrumb.getByText('工作空间', { exact: true })).toBeVisible();
  await expect(breadcrumb.getByText('数据看板', { exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: '文章总数 35' })).toBeVisible();
  await expect(page.getByRole('link', { name: '已发布 12' })).toHaveAttribute(
    'href',
    '/admin/articles?status=published',
  );
  await expect(page.getByRole('link', { name: '已下架 11' })).toHaveAttribute(
    'href',
    '/admin/articles?status=archived',
  );

  for (const name of ['文章状态分布', '各频道文章数量', '文章新增趋势']) {
    await expect(
      page.getByRole('img', { name: new RegExp(`^${name}`) }).locator('canvas'),
    ).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: '最近更新的文章' })).toHaveCount(0);

  await page.getByRole('link', { name: '草稿 12' }).click();
  await expect(page).toHaveURL(/\/admin\/articles\?status=draft$/);
  await expect(articlesNav).toHaveAttribute('aria-current', 'page');
  const row = page.getByRole('row').filter({ hasText: 'React 实践 29' });
  await row.getByRole('button', { name: '提交审核', exact: true }).click();
  await expect(row).toHaveCount(0);

  await dashboardNav.click();
  await expect(page.getByRole('link', { name: '文章总数 35' })).toBeVisible();
  await expect(page.getByRole('link', { name: '待审核 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: '草稿 11' })).toBeVisible();
  await expect(page.getByRole('img', { name: /文章状态分布.*待审核 1 篇/ })).toBeVisible();

  await expect(page.getByRole('link', { name: '已驳回 0' })).toHaveAttribute(
    'href',
    '/admin/articles?status=rejected',
  );
  const chart = page.getByRole('img', { name: /^文章新增趋势/ });
  const desktopWidth = await chart.evaluate((element) => element.clientWidth);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('complementary')).toHaveAttribute('data-collapsed', 'true');
  await expect
    .poll(() => chart.evaluate((element) => element.clientWidth))
    .toBeLessThan(desktopWidth);
  await expect
    .poll(() => chart.locator('canvas').evaluate((canvas) => canvas.clientWidth))
    .toBe(await chart.evaluate((element) => element.clientWidth));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('refreshes stale stats when the tab returns after Chrome stops the Mock worker', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00.000Z'));
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('link', { name: '文章总数 35' })).toBeVisible();

  const created = await page.evaluate(async () => {
    const response = await fetch('/api/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '切回标签页前新增', channelId: 1, content: '测试正文' }),
    });
    return response.status;
  });
  expect(created).toBe(201);

  // 等待懒加载完成，避免停止 Worker 时中断图表模块请求。
  await expect(page.getByRole('img', { name: /^文章状态分布/ }).locator('canvas')).toBeVisible();
  const session = await context.newCDPSession(page);
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.stopAllWorkers');
  await page.clock.setFixedTime(new Date('2026-12-02T10:02:00.000Z'));

  const statsResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/admin/articles/stats',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  expect((await statsResponse).status()).toBe(200);
  await expect(page.getByRole('link', { name: '文章总数 36' })).toBeVisible();
});

// Vite serves the same ECharts module used by the chart. Only its coordinates
// come from ECharts; hover and click still go through the browser.
function chartPoint(chart: Locator, category: string, value: number) {
  return chart.evaluate(
    async (element, coordinates) => {
      const modulePath = '/@id/echarts/core';
      const { getInstanceByDom }: typeof import('echarts/core') = await import(modulePath);
      const [x, y] = getInstanceByDom(element as HTMLElement)!.convertToPixel(
        { seriesIndex: 0 },
        coordinates,
      );
      return { x, y };
    },
    [category, value],
  );
}

test.describe('chart drill-down', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('opens status and channel details from the canvas', async ({ page }) => {
    await page.goto('/admin/dashboard');
    const pie = page.getByRole('img', { name: /^文章状态分布/ });
    await expect(pie.locator('canvas')).toBeVisible();
    await page.getByRole('combobox', { name: '主题模式' }).click();
    await page.getByText('深色模式', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect
      .poll(() =>
        pie.evaluate(async (element) => {
          const modulePath = '/@id/echarts/core';
          const { getInstanceByDom }: typeof import('echarts/core') = await import(modulePath);
          return getInstanceByDom(element as HTMLElement)?.getOption().darkMode;
        }),
      )
      .toBe(true);
    const { width, height } = await pie.evaluate((el) => ({
      width: el.clientWidth,
      height: el.clientHeight,
    }));
    const center = { x: width / 2, y: height * 0.44 };
    await pie.click({ position: center });
    // The center legend entry is below the hole; neither target is a sector.
    await pie.click({ position: { x: width / 2, y: height - 12 } });
    await expect(page).toHaveURL('/admin/dashboard');
    const draft = { x: center.x, y: center.y + height * 0.3 };
    await pie.hover({ position: draft });
    await expect(pie.getByText(/草稿：12 篇/)).toBeVisible();
    await pie.click({ position: draft });
    await expect(page).toHaveURL('/admin/articles?status=draft');
    await expect(page.getByText('共 12 篇', { exact: true })).toBeVisible();
    await page.goBack();

    const channel = page.getByRole('region', { name: '各频道文章数量' });
    const bar = channel.getByRole('img');
    const product = await chartPoint(bar, '产品', 6);
    await bar.hover({ position: product });
    await expect(bar.getByText('产品', { exact: true })).toBeVisible();
    await bar.click({ position: product });
    await expect(page).toHaveURL('/admin/articles?channelId=2');
    await expect(page.getByText('共 12 篇', { exact: true })).toBeVisible();
  });

  test('opens a Beijing month at its data point in a US browser', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-02-01T00:00:00Z') });
    await page.goto('/admin/articles');
    await expect(page.getByText('共 35 篇', { exact: true })).toBeVisible();
    for (const [instant, title] of [
      ['2026-02-28T16:00:00Z', '三月月初'],
      ['2026-03-31T15:59:59.999Z', '三月月末'],
      ['2026-03-31T16:00:00Z', '四月月初'],
    ]) {
      await page.clock.pauseAt(new Date(instant));
      const status = await page.evaluate(
        async (title) =>
          (
            await fetch('/api/admin/articles', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ title, channelId: 1, content: '月份边界验证' }),
            })
          ).status,
        title,
      );
      expect(status).toBe(201);
    }
    // With a March–February window only the two boundary months have data.
    await page.clock.setSystemTime(new Date('2027-02-01T10:00:00Z'));
    await page.clock.resume();
    await page.getByRole('link', { name: '数据看板', exact: true }).click();
    const trend = page.getByRole('img', { name: /^文章新增趋势.*2026-03 2 篇/ });
    const march = await chartPoint(trend, '2026-03', 2);
    const may = await chartPoint(trend, '2026-05', 0);
    const underMarch = await chartPoint(trend, '2026-03', 1);
    await trend.hover({ position: underMarch });
    await expect(trend.locator('canvas')).toHaveCSS('cursor', 'default');
    await trend.click({ position: underMarch });
    await expect(page).toHaveURL('/admin/dashboard');
    await trend.hover({ position: may });
    await expect(trend.getByText('2026-05', { exact: true })).toBeVisible();
    await expect(trend.locator('canvas')).toHaveCSS('cursor', 'default');
    await trend.click({ position: may });
    await expect(page).toHaveURL('/admin/dashboard');
    await trend.hover({ position: march });
    await expect(trend.locator('canvas')).toHaveCSS('cursor', 'pointer');
    await trend.click({ position: march });
    const url = '/admin/articles?dateField=createdAt&startDate=2026-03-01&endDate=2026-03-31';
    await expect(page).toHaveURL(url);
    await expect(page.getByText('共 2 篇', { exact: true })).toBeVisible();
    for (const title of ['三月月初', '三月月末'])
      await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByPlaceholder('开始日期')).toHaveValue('2026-03-01');
    await expect(page.getByPlaceholder('结束日期')).toHaveValue('2026-03-31');
    await page.goBack();
    await expect(page).toHaveURL('/admin/dashboard');
  });
});
