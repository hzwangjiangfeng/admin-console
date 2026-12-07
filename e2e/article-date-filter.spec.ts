import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'America/Los_Angeles' });

test('applies date presets only on query and keeps the selected dates through sorting, pagination and export', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-02-01T00:30:00Z'));
  const source = '/admin/articles?page=2&pageSize=1&sortOrder=asc';
  await page.goto(source);
  await expect(page.getByText('共 35 篇', { exact: true })).toBeVisible();

  const dateField = page.getByRole('combobox', { name: '时间类型' });
  await dateField.click();
  await page.getByRole('option', { name: '更新时间', exact: true }).click();
  const start = page.getByPlaceholder('开始日期');
  const end = page.getByPlaceholder('结束日期');
  for (const [label, startDate] of [
    ['最近 7 天', '2026-01-26'],
    ['最近 30 天', '2026-01-03'],
    ['今天', '2026-02-01'],
  ]) {
    await start.click();
    await page.getByText(label, { exact: true }).click();
    await expect(start).toHaveValue(startDate);
    await expect(end).toHaveValue('2026-02-01');
    await expect(page).toHaveURL(source);
  }

  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page.getByText('共 2 篇', { exact: true })).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    page: '1',
    dateField: 'updatedAt',
    startDate: '2026-02-01',
    endDate: '2026-02-01',
  });

  await page.getByRole('columnheader', { name: /更新时间/ }).click();
  await expect(page.getByRole('link', { name: 'Vue 笔记 32', exact: true })).toBeVisible();
  await page.getByTitle('2', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Vue 笔记 02', exact: true })).toBeVisible();
  const filteredUrl = page.url();
  await page.reload();
  await expect(start).toHaveValue('2026-02-01');
  await expect(end).toHaveValue('2026-02-01');

  await page.getByRole('link', { name: 'Vue 笔记 02', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vue 笔记 02' })).toBeVisible();
  await page.getByRole('button', { name: '返回列表', exact: true }).click();
  await expect(page).toHaveURL(filteredUrl);
  await page.getByRole('button', { name: '导出 CSV' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: '导出筛选结果（2 篇）' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(
    csv
      .split('\r\n')
      .slice(1)
      .map((row) => row.split(',')[0]),
  ).toEqual(['"32"', '"2"']);

  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expect(page).toHaveURL('/admin/articles');
  await expect(start).toHaveValue('');
  await expect(end).toHaveValue('');
});

test('rejects incomplete or reversed manual ranges', async ({ page }) => {
  await page.goto('/admin/articles');
  const start = page.getByPlaceholder('开始日期');
  const end = page.getByPlaceholder('结束日期');
  const query = page.getByRole('button', { name: '查询', exact: true });

  await start.fill('2026-02-02');
  await start.press('Tab');
  await query.click();
  await expect(page.getByText('请选择开始日期和结束日期')).toBeVisible();
  await expect(page).toHaveURL('/admin/articles');

  await end.fill('2026-02-01');
  await end.press('Tab');
  await query.click();
  await expect(page.getByText('开始日期不能晚于结束日期')).toBeVisible();
  await expect(page).toHaveURL('/admin/articles');
});

test('returns to the last valid page after editing the final updated-date result', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-03-01T00:00:00Z'));
  await page.goto(
    '/admin/articles?page=2&pageSize=1&dateField=updatedAt&startDate=2026-02-01&endDate=2026-02-01',
  );
  await expect(page.getByRole('link', { name: 'Vue 笔记 02', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '编辑', exact: true }).click();
  await page.getByRole('textbox', { name: '标题', exact: true }).fill('编辑后移出日期范围');
  await page.getByRole('button', { name: '提交', exact: true }).click();

  await expect(page.getByRole('link', { name: 'Vue 笔记 32', exact: true })).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    page: '1',
    pageSize: '1',
    dateField: 'updatedAt',
    startDate: '2026-02-01',
    endDate: '2026-02-01',
  });
});
