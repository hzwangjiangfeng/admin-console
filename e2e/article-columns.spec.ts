import { expect, test } from '@playwright/test';

test('column settings preserve the sorted page and selection, and restore after reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 900 });
  const source = '/admin/articles?page=2&pageSize=5&sortBy=updatedAt&sortOrder=desc';
  const listRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/admin/articles') listRequests.push(request.url());
  });
  await page.goto(source);
  const rows = page.locator('tbody tr[data-row-key]');
  await expect(rows).toHaveCount(5);
  const rowIds = () =>
    rows.evaluateAll((items) => items.map((row) => row.getAttribute('data-row-key')));
  const initialIds = await rowIds();
  const rowCheckbox = rows.first().getByRole('checkbox');
  await rowCheckbox.check();

  const settings = page.getByRole('button', { name: '列设置' });
  const updated = page.getByRole('columnheader', { name: /更新时间/ });
  const created = page.getByRole('columnheader', { name: /创建时间/ });
  const table = page.getByRole('table');
  const title = table.getByRole('columnheader', { name: '文章标题' });
  await expect(title.locator('xpath=following-sibling::th[1]')).toHaveText('封面');
  await expect(updated).toHaveAttribute('aria-sort', 'descending');
  await expect(table).toHaveCSS('width', '1300px');
  const requestsBefore = listRequests.length;
  expect(requestsBefore).toBeGreaterThan(0);
  await settings.click();
  await expect(page.getByRole('checkbox', { name: /文章标题（必选）/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /操作（必选）/ })).toBeDisabled();
  await page.getByRole('checkbox', { name: '更新时间' }).uncheck();
  await page.getByRole('checkbox', { name: '创建时间' }).uncheck();
  await expect(created).toHaveCount(0);
  await expect(updated).toHaveCount(0);
  await expect(table).toHaveCSS('width', '880px');
  await expect(page).toHaveURL(source);
  expect(await rowIds()).toEqual(initialIds);
  await expect(rowCheckbox).toBeChecked();
  await page.getByRole('checkbox', { name: '更新时间' }).check();
  await expect(updated).toHaveAttribute('aria-sort', 'descending');
  expect(listRequests).toHaveLength(requestsBefore);

  await page.reload();
  await expect(updated).toHaveAttribute('aria-sort', 'descending');
  await expect(created).toHaveCount(0);
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expect(page).toHaveURL('/admin/articles');
  await expect(created).toHaveCount(0);
  await settings.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: '所属频道' })).toBeFocused();
  for (const name of ['所属频道', '状态', '更新时间', '封面']) {
    await page.getByRole('checkbox', { name, exact: true }).uncheck();
  }
  await expect(page.getByRole('columnheader')).toHaveCount(3);
  const scrollContainer = page.locator('.ant-table-content');
  await expect
    .poll(() => scrollContainer.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBe(0);
  await page.getByRole('button', { name: '恢复默认' }).click();
  await expect(created).toHaveAttribute('aria-sort', 'descending');
  await expect(table).toHaveCSS('width', '1300px');
  await page.reload();
  await expect(page.getByRole('columnheader')).toHaveCount(8);
});
