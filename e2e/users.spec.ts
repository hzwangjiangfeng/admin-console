import { expect, test } from '@playwright/test';

test('keeps filter focus on submit and syncs drafts with reset and history', async ({ page }) => {
  await page.goto('/admin/users');
  const keyword = page.getByPlaceholder('请输入用户名');
  const reset = page.getByRole('button', { name: '重置', exact: true });
  await keyword.fill('editor');
  await keyword.press('Enter');
  await expect(page).toHaveURL('/admin/users?keyword=editor');
  await expect(keyword).toBeFocused();

  await reset.click();
  await expect(page).toHaveURL('/admin/users');
  await expect(keyword).toHaveValue('');
  await page.goBack();
  await expect(page).toHaveURL('/admin/users?keyword=editor');
  await expect(keyword).toHaveValue('editor');
  await page.goForward();
  await expect(page).toHaveURL('/admin/users');
  await expect(keyword).toHaveValue('');

  await keyword.fill('未提交');
  await reset.click();
  await expect(keyword).toHaveValue('');
});

test('restores role and status filters and keeps drafts across dialog updates', async ({
  page,
}) => {
  await page.goto('/admin/users?role=editor&status=active');
  const filters = page.locator('form').filter({ hasText: '用户名' });
  const keyword = page.getByPlaceholder('请输入用户名');
  await expect(filters).toContainText('内容编辑');
  await expect(filters).toContainText('已启用');
  await keyword.fill('未提交');
  await page.getByRole('button', { name: '编辑「editor」' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click();
  await expect(keyword).toHaveValue('未提交');
  await page.getByRole('button', { name: '重置', exact: true }).click();
  await expect(filters).toContainText('全部角色');
  await expect(filters).toContainText('全部状态');
  await page.goBack();
  await expect(filters).toContainText('内容编辑');
  await expect(filters).toContainText('已启用');
  await expect(keyword).toHaveValue('');
});

test('manages an account and restores user filters from the URL', async ({ page }) => {
  await page.goto('/admin/users');
  await expect(page.getByRole('button', { name: '删除「admin」' })).toHaveCount(0);
  await page.getByRole('button', { name: '新建用户' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: '确定' });
  await dialog.getByLabel('用户名').fill('writer');
  await dialog.getByLabel('昵称').fill('作者');
  await dialog.getByLabel('初始密码').fill('demo-only');
  await confirm.click();
  const row = page.getByRole('row').filter({ hasText: 'writer' });
  await expect(row).toContainText('访客');
  await row.getByRole('button', { name: '编辑「writer」' }).click();
  await dialog.getByLabel('昵称').fill('新作者');
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: '内容编辑' }).click();
  await confirm.click();
  await expect(row).toContainText('新作者');
  await expect(row).toContainText('内容编辑');
  await row.getByRole('button', { name: '禁用「writer」' }).click();
  await confirm.click();
  await expect(row).toContainText('已禁用');
  await page.getByPlaceholder('请输入用户名').fill('wri');
  await page.getByRole('button', { name: '查询' }).click();
  await expect(page).toHaveURL(/keyword=wri/);
  await page.reload();
  await expect(page.getByPlaceholder('请输入用户名')).toHaveValue('wri');
  await expect(row).toContainText('已禁用');
  await row.getByRole('button', { name: '启用「writer」' }).click();
  await confirm.click();
  await expect(row).toContainText('已启用');
  await row.getByRole('button', { name: '重置「writer」的密码' }).click();
  await dialog.getByLabel('新密码').fill('updated-demo');
  await confirm.click();
  await expect(dialog).toBeHidden();
  await row.getByRole('button', { name: '删除「writer」' }).click();
  await dialog.getByRole('button', { name: '确认删除' }).click();
  await expect(row).toHaveCount(0);
});

for (const role of ['viewer', 'editor', 'reviewer']) {
  test(role + ' has the expected navigation, article and channel controls', async ({ page }) => {
    await page.goto('/admin/articles');
    await page.getByRole('button', { name: /账号菜单/ }).click();
    await page.getByRole('menuitem', { name: '退出登录' }).click();
    await page.getByLabel('用户名').fill(role);
    await page.getByLabel('密码').fill(role + '-demo');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page.getByText('共 35 篇')).toBeVisible();
    await expect(page.getByRole('link', { name: '用户管理' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '新增文章' })).toHaveCount(
      role === 'editor' ? 1 : 0,
    );
    await expect(page.getByRole('button', { name: '导出 CSV' })).toHaveCount(0);
    const draft = page.locator('tr[data-row-key="30"]');
    await expect(draft.getByRole('button', { name: '提交审核', exact: true })).toHaveCount(
      role === 'editor' ? 1 : 0,
    );
    await expect(draft.getByRole('link', { name: '编辑' })).toHaveCount(role === 'editor' ? 1 : 0);
    await page.goto('/admin/articles/4/edit');
    await expect(page.getByText('你没有权限访问此页面')).toBeVisible();
    await page.goto('/admin/users');
    await expect(page.getByText('你没有权限访问此页面')).toBeVisible();
    await page.getByRole('link', { name: '频道管理' }).click();
    await expect(page.getByRole('heading', { name: '频道管理' })).toBeVisible();
    await expect(page.getByRole('button', { name: '新建频道' })).toHaveCount(0);
  });
}

test('upgrades the previous demo database without replacing articles and channels', async ({
  page,
}) => {
  await page.goto('/admin/articles');
  await expect(page.getByRole('heading', { name: '文章列表' })).toBeVisible();
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('admin-console.mock');
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('records', 'readwrite');
        const store = transaction.objectStore('records');
        const read = store.get('data');
        read.onsuccess = () => {
          const { articleStore, channelStore } = read.result;
          delete articleStore.reviews;
          delete articleStore.nextReviewId;
          for (const article of articleStore.articles) delete article.reviewRound;
          articleStore.articles[0].title = '升级前文章';
          articleStore.articles[0].status = 'published';
          channelStore.channels[0].name = '原频道';
          store.put({ articleStore, channelStore }, 'data');
        };
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onabort = () => reject(transaction.error);
      };
      request.onerror = () => reject(request.error);
    });
  });
  await page.goto('/admin/articles/1');
  await expect(page).toHaveURL('/login');
  await page.getByLabel('用户名').fill('admin');
  await page.getByLabel('密码').fill('admin-demo');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '升级前文章' })).toBeVisible();
  await expect(page.getByText('原频道')).toBeVisible();
  await expect(page.getByText('已发布', { exact: true })).toBeVisible();
  await expect(page.getByText('暂无审核记录')).toBeVisible();
  expect(
    await page.evaluate(async () => (await fetch('/api/admin/articles/1')).json()),
  ).toMatchObject({ status: 'published', reviewRound: 0 });
});
