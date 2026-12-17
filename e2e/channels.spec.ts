import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Asia/Shanghai' });

test('a channel can be created, renamed and disabled while its article still works across the admin', async ({
  page,
}) => {
  const articleTitle = '新频道的测试文章';
  await page.clock.setFixedTime(new Date('2026-12-08T04:00:00Z'));
  await page.goto('/admin/channels');
  await expect(page.getByRole('columnheader', { name: '更新时间' })).toBeVisible();
  await page.getByRole('button', { name: '新建频道' }).click();
  const createDialog = page.getByRole('dialog', { name: '新建频道' });
  await createDialog.getByRole('textbox', { name: '频道名称' }).fill('工程');
  await createDialog.getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('link', { name: '查看「工程」的 0 篇文章' })).toBeVisible();

  await page.getByRole('link', { name: '文章管理', exact: true }).click();
  await page.getByRole('button', { name: '新增文章' }).click();
  await page.getByRole('textbox', { name: '标题', exact: true }).fill(articleTitle);
  await page.getByRole('combobox', { name: '所属频道' }).click();
  await page.getByRole('option', { name: '工程', exact: true }).click();
  await page.getByRole('textbox', { name: '正文' }).fill('测试正文');
  await page.getByRole('button', { name: '提交' }).click();
  await expect(page.getByRole('link', { name: articleTitle, exact: true })).toBeVisible();
  await page
    .getByRole('alert')
    .filter({ hasText: '新增成功' })
    .getByRole('button', { name: '关闭' })
    .click();

  await page.getByRole('link', { name: '频道管理' }).click();
  await expect(page.getByRole('link', { name: '查看「工程」的 1 篇文章' })).toBeVisible();
  await expect(page.getByRole('button', { name: '删除「工程」' })).toBeDisabled();
  await page.clock.setFixedTime(new Date('2026-12-09T04:00:00Z'));
  await page.getByRole('button', { name: '编辑「工程」' }).click();
  const editDialog = page.getByRole('dialog', { name: '编辑频道' });
  await editDialog.getByRole('textbox', { name: '频道名称' }).fill('前端工程');
  await editDialog.getByRole('button', { name: '保存' }).click();
  const channelRow = page.getByRole('row').filter({
    has: page.getByRole('button', { name: '编辑「前端工程」' }),
  });
  await expect(channelRow.getByRole('cell', { name: '2026/12/8 12:00:00' })).toBeVisible();
  await expect(channelRow.getByRole('cell', { name: '2026/12/9 12:00:00' })).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-10T04:00:00Z'));
  await page.getByRole('button', { name: '禁用「前端工程」' }).click();
  await expect(page.getByRole('button', { name: '启用「前端工程」' })).toBeEnabled();
  await expect(channelRow.getByRole('cell', { name: '2026/12/10 12:00:00' })).toBeVisible();

  await page.getByRole('link', { name: '数据看板' }).click();
  await expect(page.getByRole('img', { name: /各频道文章数量.*前端工程 1 篇/ })).toBeVisible();
  await page.getByRole('link', { name: '频道管理' }).click();
  await page.getByRole('link', { name: '查看「前端工程」的 1 篇文章' }).click();
  await expect(page).toHaveURL('/admin/articles?channelId=4');
  const row = page.getByRole('row').filter({ hasText: articleTitle });
  await expect(row.getByText('前端工程', { exact: true })).toBeVisible();

  await row.getByRole('button', { name: '预览' }).click();
  const preview = page.getByRole('dialog', { name: '文章预览' });
  await expect(preview.getByText('前端工程', { exact: true })).toBeVisible();
  await preview.getByRole('button', { name: '查看完整详情' }).click();
  await expect(
    page.getByRole('heading', { name: articleTitle, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText('前端工程', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回列表' }).click();

  await row.getByRole('link', { name: '编辑' }).click();
  await expect(page.getByText('前端工程（已禁用）')).toBeVisible();
  await page.getByRole('textbox', { name: '正文' }).fill('禁用后编辑正文');
  await page.getByRole('button', { name: '提交' }).click();
  await expect(page).toHaveURL('/admin/articles?channelId=4');
  await row.getByRole('button', { name: '提交审核', exact: true }).click();
  await row.getByRole('link', { name: '审核', exact: true }).click();
  await page.getByRole('button', { name: '审核通过' }).click();
  await page.getByRole('button', { name: '确认通过' }).click();
  await expect(page.getByText('第 1 轮 · 审核通过')).toBeVisible();
  await page.reload();
  await expect(page.getByText('第 1 轮 · 审核通过')).toBeVisible();
  await page.getByRole('button', { name: '返回列表' }).click();
  await expect(row.getByText('已发布', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '导出 CSV' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: '导出筛选结果（1 篇）' }).click();
  const file = await downloading;
  expect(await readFile(await file.path(), 'utf8')).toContain(
    `"${articleTitle}","前端工程","已发布"`,
  );

  await row.getByRole('link', { name: `复制《${articleTitle}》` }).click();
  await expect(page.getByRole('textbox', { name: '标题', exact: true })).toHaveValue(
    `${articleTitle}（副本）`,
  );
  await expect(page.getByText('选择所属频道')).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL('/admin/articles?channelId=4');

  await page.reload();
  await expect(row.getByText('前端工程', { exact: true })).toBeVisible();
  await expect(row.getByText('已发布', { exact: true })).toBeVisible();

  await page.goto('/admin/articles?channelId=999');
  await expect(page.getByText('频道不存在')).toBeVisible();
  await page.getByRole('button', { name: '清除频道筛选' }).click();
  await expect(page).not.toHaveURL(/channelId/);
});

test('rejects a duplicate name, then searches and deletes an unused channel', async ({ page }) => {
  await page.goto('/admin/channels');
  await page.getByRole('button', { name: '新建频道' }).click();
  const dialog = page.getByRole('dialog', { name: '新建频道' });
  const name = dialog.getByRole('textbox', { name: '频道名称' });
  const save = dialog.getByRole('button', { name: '保存' });

  await name.fill(' 技术 ');
  await save.click();
  await expect(dialog.getByText('频道名称已存在')).toBeVisible();
  await expect(name).toHaveValue(' 技术 ');
  await name.fill('独立频道');
  await save.click();

  const count = page.getByRole('link', { name: '查看「独立频道」的 0 篇文章' });
  await expect(count).toBeVisible();
  await page.getByRole('textbox', { name: '搜索频道' }).fill('独立');
  await expect(page.getByRole('button', { name: '编辑「技术」' })).toHaveCount(0);
  await page.getByRole('button', { name: '删除「独立频道」' }).click();
  await page
    .getByRole('dialog', { name: '删除频道' })
    .getByRole('button', { name: '确认删除' })
    .click();
  await expect(count).toHaveCount(0);
  await expect(page.getByText('没有匹配的频道')).toBeVisible();
});
