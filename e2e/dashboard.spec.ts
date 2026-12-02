import { expect, test } from '@playwright/test';

test('shows article aggregates and refreshes the dashboard after publishing from a metric link', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00.000Z'));
  await page.goto('/admin/dashboard');

  const dashboardNav = page.getByRole('link', { name: '数据看板', exact: true });
  const articlesNav = page.getByRole('link', { name: '文章管理', exact: true });
  await expect(dashboardNav).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('工作空间 / 数据看板')).toBeVisible();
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
  await row.getByRole('button', { name: '发布', exact: true }).click();
  await expect(row).toHaveCount(0);

  await dashboardNav.click();
  await expect(page.getByRole('link', { name: '文章总数 35' })).toBeVisible();
  await expect(page.getByRole('link', { name: '已发布 13' })).toBeVisible();
  await expect(page.getByRole('link', { name: '草稿 11' })).toBeVisible();
  await expect(page.getByRole('img', { name: /文章状态分布.*已发布 13 篇/ })).toBeVisible();

  const chart = page.getByRole('img', { name: /^文章新增趋势/ });
  const desktopWidth = await chart.evaluate((element) => element.clientWidth);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => chart.evaluate((element) => element.clientWidth))
    .toBeLessThan(desktopWidth);
  await expect
    .poll(() => chart.locator('canvas').evaluate((canvas) => canvas.clientWidth))
    .toBe(await chart.evaluate((element) => element.clientWidth));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
