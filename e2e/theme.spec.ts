import { expect, test } from '@playwright/test';

test('follows the system until overridden and restores the selected mode on reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/admin/dashboard');
  const root = page.locator('html');
  const header = page.getByRole('banner');
  const select = page.getByRole('combobox', { name: '主题模式' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');

  await select.click();
  await page.getByText('深色模式', { exact: true }).click();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(header).toHaveCSS('background-color', 'rgb(29, 38, 53)');
  await select.click();
  await page.getByText('跟随系统', { exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await select.click();
  await page.getByText('浅色模式', { exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('paints the saved dark background before React starts', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('admin-console.theme', 'dark'));
  await page.route('**/src/main.tsx', (route) => route.abort());
  await page.goto('/admin/articles');
  await expect(page.locator('#root')).toBeEmpty();
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(20, 25, 35)');
});

test('uses the CSS accent for the dashboard bar and line series', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('img', { name: /^文章新增趋势/ }).locator('canvas')).toBeVisible();
  await page.addStyleTag({ content: ':root { --accent: light-dark(#123456, #abcdef); }' });

  for (const [mode, expectedColor] of [
    ['深色模式', 'rgb(171, 205, 239)'],
    ['浅色模式', 'rgb(18, 52, 86)'],
  ]) {
    await page.getByRole('combobox', { name: '主题模式' }).click();
    await page.getByText(mode, { exact: true }).click();
    for (const name of [/^各频道文章数量/, /^文章新增趋势/]) {
      const chart = page.getByRole('img', { name });
      await expect
        .poll(() =>
          chart.evaluate(async (element) => {
            const modulePath = '/@id/echarts/core';
            const { getInstanceByDom }: typeof import('echarts/core') = await import(modulePath);
            return getInstanceByDom(element as HTMLElement)?.getVisual({ seriesIndex: 0 }, 'color');
          }),
        )
        .toBe(expectedColor);
    }
  }
});
