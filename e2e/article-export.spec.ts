import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Asia/Shanghai' });

test('downloads selected and all matching articles without changing the list', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-01T16:30:00Z'));
  const source = '/admin/articles?page=2&pageSize=10&keyword=React&sortOrder=asc';
  await page.goto(source);
  await expect(page.getByText('共 18 篇', { exact: true })).toBeVisible();

  const checkbox = page.getByRole('checkbox', { name: '选择《React 实践 21》' });
  await checkbox.check();
  const keyword = page.getByRole('textbox', { name: '标题关键词' });
  await keyword.fill('未提交的关键词');

  const settings = page.getByRole('button', { name: '列设置' });
  await settings.click();
  await page.getByRole('checkbox', { name: '所属频道' }).uncheck();
  await expect(page.getByRole('columnheader', { name: '所属频道' })).toHaveCount(0);
  await settings.click();

  const exportButton = page.getByRole('button', { name: '导出 CSV' });
  await exportButton.click();
  const selectedDownload = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: '导出已选（1 篇）' }).click();
  const selected = await selectedDownload;
  expect(selected.suggestedFilename()).toBe('articles_2026-11-02.csv');
  const selectedRows = (await readFile(await selected.path(), 'utf8')).split('\r\n');
  expect(selectedRows).toHaveLength(2);
  expect(selectedRows[1]).toMatch(/^"21","React 实践 21",/);

  await exportButton.click();
  const filteredDownload = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: '导出筛选结果（18 篇）' }).click();
  const filtered = await filteredDownload;
  const content = await readFile(await filtered.path());
  expect([...content.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const [header, ...rows] = content.subarray(3).toString('utf8').split('\r\n');
  expect(header).toBe('"文章 ID","文章标题","所属频道","状态","创建时间","更新时间"');
  expect(rows.map((row) => Number(row.split(',')[0].slice(1, -1)))).toEqual(
    Array.from({ length: 18 }, (_, index) => index * 2 + 1),
  );
  await expect(page).toHaveURL(`http://127.0.0.1:5173${source}`);
  await expect(keyword).toHaveValue('未提交的关键词');
  await expect(checkbox).toBeChecked();
});
