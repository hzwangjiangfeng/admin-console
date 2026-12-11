import { expect, test } from '@playwright/test';

test('keeps the article breadcrumb usable at 320px in dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/admin/articles/new?copyFrom=1');

  const breadcrumb = page.getByRole('navigation', { name: '面包屑导航' });
  const returnLink = breadcrumb.getByRole('link', { name: '文章管理' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(breadcrumb.getByText('工作空间')).toBeHidden();
  await expect(breadcrumb.getByText('复制文章')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: '复制文章' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '标题' })).toHaveValue('React 实践 01（副本）');
  await expect(returnLink).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('combobox', { name: '主题模式' })).toBeInViewport({ ratio: 1 });
  await returnLink.click();
  await expect(page).toHaveURL('/admin/articles');
  await expect(breadcrumb.getByText('工作空间')).toBeVisible();
});

test('keeps the edit draft and the desktop preference across the narrow breakpoint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto('/admin/articles/1/edit');
  const sidebar = page.getByRole('complementary');
  const collapse = page.getByRole('button', { name: '折叠侧边栏' });
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(collapse).toHaveCount(0);
  await page.setViewportSize({ width: 761, height: 900 });
  await expect(sidebar).toHaveCSS('width', '224px');

  const title = page.getByRole('textbox', { name: '标题', exact: true });
  await expect(title).toHaveValue('React 实践 01');
  await title.fill('保留这个修改');
  await page.setViewportSize({ width: 760, height: 900 });
  await expect(sidebar).toHaveCSS('width', '72px');
  await page.setViewportSize({ width: 761, height: 900 });
  await expect(sidebar).toHaveCSS('width', '224px');
  await collapse.click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await expect(title).toHaveValue('保留这个修改');
  await expect(sidebar.getByRole('link', { name: '文章管理' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('restores the desktop choice and supports keyboard navigation and chart resizing', async ({
  page,
}) => {
  await page.goto('/admin/dashboard');
  const chart = page.getByRole('img', { name: /^文章状态分布/ });
  const canvas = chart.locator('canvas');
  const initialWidth = await canvas.evaluate((el) => el.clientWidth);
  await page.getByRole('button', { name: '折叠侧边栏' }).click();
  await expect.poll(() => canvas.evaluate((el) => el.clientWidth)).toBeGreaterThan(initialWidth);
  await expect
    .poll(() => canvas.evaluate((el) => el.clientWidth))
    .toBe(await chart.evaluate((el) => el.clientWidth));

  await page.setViewportSize({ width: 760, height: 800 });
  await page.reload();
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.getByRole('button', { name: '展开侧边栏' })).toBeVisible();
  const dashboard = page.getByRole('link', { name: '数据看板' });
  await page.keyboard.press('Tab');
  await expect(dashboard).toBeFocused();
  await expect(page.getByRole('tooltip', { name: '数据看板' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '文章管理' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/admin/articles');
  await expect(page.getByRole('complementary')).toHaveCSS('width', '72px');
  await page.getByRole('button', { name: '展开侧边栏' }).click();
  await page.reload();
  await expect(page.getByRole('complementary')).toHaveCSS('width', '224px');
});
