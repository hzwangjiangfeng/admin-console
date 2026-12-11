import { test, expect } from '@playwright/test';
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});
test('list, detail, explicit return and browser history preserve submitted filters', async ({
  page,
}) => {
  const source = '/admin/articles?page=2&pageSize=5&keyword=React&sortOrder=desc';
  await page.goto(source);
  await expect(page.getByRole('link', { name: 'React 实践 25', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '标题关键词' })).toHaveValue('React');
  await expect(page.locator('.ant-spin-blur')).toHaveCount(0);
  await page.screenshot({
    path: '.superpowers/sdd/2026-11-17-article-admin-implementation/screenshots/article-list.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'React 实践 25', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'React 实践 25' })).toBeVisible();
  await page.getByRole('button', { name: '返回列表', exact: true }).click();
  await expect(page).toHaveURL(`http://127.0.0.1:5173${source}`);
  await page.getByRole('textbox', { name: '标题关键词' }).fill('Vue');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page).toHaveURL(/keyword=Vue/);
  await page.goBack();
  await expect(page).toHaveURL(`http://127.0.0.1:5173${source}`);
  await expect(page.getByRole('textbox', { name: '标题关键词' })).toHaveValue('React');
});
test('closes article preview with Escape or the mask and restores focus', async ({ page }) => {
  const source = '/admin/articles?page=2&pageSize=5&keyword=React&sortOrder=desc';
  await page.goto(source);
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: 'React 实践 25' }) });
  const preview = row.getByRole('button', { name: '预览' });
  const selection = row.getByRole('checkbox');
  const drawer = page.getByRole('dialog', { name: '文章预览' });

  await selection.check();
  await preview.click();
  await expect(drawer.getByRole('heading', { name: 'React 实践 25' })).toBeVisible();
  const breadcrumb = page.getByRole('navigation', { name: '面包屑导航', includeHidden: true });
  await expect(breadcrumb.getByText('文章管理', { exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(preview).toBeFocused();
  await expect(selection).toBeChecked();

  await preview.click();
  await expect(drawer).toBeVisible();
  const body = drawer.getByRole('article');
  await expect(body).toBeVisible();
  const bodyBox = (await body.boundingBox())!;
  for (const [name, style] of [
    ['查看完整详情', 'ant-btn-default'],
    ['编辑文章', 'ant-btn-primary'],
  ]) {
    const action = drawer.getByRole('button', { name });
    await expect(action).toBeVisible();
    await expect(action).toHaveClass(new RegExp(`\\b${style}\\b`));
    expect((await action.boundingBox())!.y).toBeGreaterThan(bodyBox.y + bodyBox.height);
  }
  await page.locator('.ant-drawer-mask').click({ position: { x: 30, y: 40 } });
  await expect(drawer).toBeHidden();
  await expect(preview).toBeFocused();
  await expect(selection).toBeChecked();
  await expect(page).toHaveURL(source);

  await preview.click();
  await drawer.getByRole('button', { name: '编辑文章' }).click();
  await expect(page).toHaveURL('/admin/articles/25/edit');
  await page.getByRole('button', { name: '返回列表', exact: true }).click();
  await expect(page).toHaveURL(source);
});
test('creates a Markdown article and renders it in the same theme after saving', async ({
  page,
}) => {
  await page.goto('/admin/articles');
  await page.getByRole('button', { name: '新增文章', exact: true }).click();
  await page.getByRole('textbox', { name: '标题', exact: true }).fill('浏览器验收文章');
  await page.getByRole('combobox', { name: '所属频道' }).click();
  await page.getByRole('option', { name: '技术', exact: true }).click();
  await page.getByRole('combobox', { name: '主题模式' }).click();
  await page.getByText('深色模式', { exact: true }).click();
  await expect(page.locator('.md-editor')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('## 使用指南\n\n**重点**');
  await expect(page.getByRole('heading', { name: '使用指南', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5173/admin/articles');
  await expect(page.getByText('新增成功', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '查看文章', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/articles\/36$/);
  await expect(page.getByRole('heading', { name: '浏览器验收文章' })).toBeVisible();
  await expect(page.getByRole('article').getByRole('heading', { name: '使用指南' })).toBeVisible();
  await expect(page.locator('.md-editor')).toHaveAttribute('data-theme', 'dark');
});
test('edit saves and returns to the original filtered list', async ({ page }) => {
  await page.goto('/admin/articles?keyword=React');
  await page.getByRole('link', { name: '编辑', exact: true }).first().click();
  const title = page.getByRole('textbox', { name: '标题', exact: true });
  await expect(title).toHaveValue('React 实践 35');
  await title.fill('React 更新后的文章');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5173/admin/articles?keyword=React');
  await expect(page.getByRole('link', { name: 'React 更新后的文章', exact: true })).toBeVisible();
});
test('shows the saved article in a new tab and after reloading', async ({ page, context }) => {
  await page.goto('/admin/articles/35/edit');
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('## 跨标签页保存的正文');
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page).toHaveURL('/admin/articles');

  const detail = await context.newPage();
  await detail.goto('/admin/articles/35');
  const heading = detail.getByRole('heading', { name: '跨标签页保存的正文' });
  await expect(heading).toBeVisible();
  await detail.reload();
  await expect(heading).toBeVisible();
});
test('protects an edited draft on sidebar navigation and browser back', async ({ page }) => {
  const source = '/admin/articles?keyword=React';
  await page.goto(source);
  await page.getByRole('link', { name: '编辑', exact: true }).first().click();
  const content = page.getByRole('textbox', { name: '正文', exact: true });
  await content.fill('尚未保存的正文');

  const dialog = page.getByRole('dialog', { name: '存在未保存的修改' });
  await page
    .getByRole('navigation', { name: '后台导航' })
    .getByRole('link', { name: '文章管理', exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '继续编辑' }).click();
  await expect(content).toHaveText('尚未保存的正文');

  await page.goBack();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/edit$/);
  await dialog.getByRole('button', { name: '放弃修改并离开' }).click();
  await expect(page).toHaveURL(source);
});
test('protects the draft and restores the source list from the breadcrumb', async ({ page }) => {
  const source = '/admin/articles?page=2&pageSize=5&keyword=React&sortOrder=desc';
  await page.goto(source);
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: 'React 实践 25', exact: true }) })
    .getByRole('link', { name: '编辑', exact: true })
    .click();

  const breadcrumb = page.getByRole('navigation', { name: '面包屑导航' });
  await expect(breadcrumb.getByText('编辑文章', { exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const returnLink = breadcrumb.getByRole('link', { name: '文章管理' });
  await expect(returnLink).toHaveAttribute('href', source);
  const content = page.getByRole('textbox', { name: '正文', exact: true });
  await content.fill('保留这段正文');

  const dialog = page.getByRole('dialog', { name: '存在未保存的修改' });
  await returnLink.click();
  await dialog.getByRole('button', { name: '继续编辑' }).click();
  await expect(content).toHaveText('保留这段正文');
  await returnLink.click();
  await dialog.getByRole('button', { name: '放弃修改并离开' }).click();

  await expect(page).toHaveURL(source);
  await expect(page.getByRole('textbox', { name: '标题关键词' })).toHaveValue('React');
  await expect(page.getByRole('link', { name: 'React 实践 25', exact: true })).toBeVisible();
});
test('uses the browser leave prompt when reloading a new draft', async ({ page }) => {
  await page.goto('/admin/articles/new');
  const title = page.getByRole('textbox', { name: '标题', exact: true });
  await title.click();
  await title.fill('尚未保存的标题');

  const dialog = page.waitForEvent('dialog').then(async (dialog) => {
    await dialog.dismiss();
    expect(dialog.type()).toBe('beforeunload');
  });
  await page.evaluate(() => window.location.reload());
  await dialog;
  await expect(title).toHaveValue('尚未保存的标题');

  await title.clear();
  const dialogsAfterRestore: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogsAfterRestore.push(dialog.type());
    await dialog.accept();
  });
  await page.reload();
  await expect(title).toHaveValue('');
  expect(dialogsAfterRestore).toEqual([]);
});
test('delete the final page and recover one page while preserving page size', async ({ page }) => {
  await page.goto('/admin/articles?page=35&pageSize=1&sortOrder=desc');
  await page.getByRole('button', { name: '删除《React 实践 01》', exact: true }).click();
  await page.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page).toHaveURL(/page=34/);
  await expect(page).toHaveURL(/pageSize=1/);
  await expect(page.getByRole('link', { name: 'Vue 笔记 02', exact: true })).toBeVisible();
});
test('batch publishes draft and archived articles, then takes them down', async ({ page }) => {
  await page.goto('/admin/articles?sortOrder=asc');
  const first = page.getByRole('row').filter({ hasText: 'React 实践 01' });
  const second = page.getByRole('row').filter({ hasText: 'React 实践 07' });
  await expect(first.getByText('草稿', { exact: true })).toBeVisible();
  await expect(second.getByText('已下架', { exact: true })).toBeVisible();
  await first.getByRole('checkbox').check();
  await second.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: '批量下架', exact: true })).toBeDisabled();
  const publish = page.getByRole('button', { name: '批量发布', exact: true });
  const archiveHintTrigger = page.getByRole('group', { name: '批量下架', exact: true });
  const archiveHint = page.getByRole('tooltip').filter({ hasText: '仅支持已发布文章' });
  await expect(archiveHint).toBeHidden();
  await archiveHintTrigger.hover();
  await expect(archiveHint).toBeVisible();
  await publish.hover();
  await expect(archiveHint).toBeHidden();
  await publish.focus();
  await page.keyboard.press('Tab');
  await expect(archiveHintTrigger).toBeFocused();
  await expect(archiveHint).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(archiveHint).toBeHidden();
  await publish.click();
  const publishDialog = page.getByRole('dialog', { name: '批量发布文章' });
  await expect(publishDialog).toContainText('确定发布选中的 2 篇文章吗？');
  await publishDialog.getByRole('button', { name: '确认发布', exact: true }).click();
  await expect(first.getByText('已发布', { exact: true })).toBeVisible();
  await expect(second.getByText('已发布', { exact: true })).toBeVisible();

  await first.getByRole('checkbox').check();
  await second.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: '批量发布', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '批量下架', exact: true }).click();
  const archiveDialog = page.getByRole('dialog', { name: '批量下架文章' });
  await expect(archiveDialog).toContainText('确定下架选中的 2 篇文章吗？');
  await archiveDialog.getByRole('button', { name: '确认下架', exact: true }).click();
  await expect(first.getByText('已下架', { exact: true })).toBeVisible();
  await expect(second.getByText('已下架', { exact: true })).toBeVisible();
});
test('direct detail and editor links fall back to the default list', async ({ page }) => {
  await page.goto('/admin/articles/1');
  const breadcrumb = page.getByRole('navigation', { name: '面包屑导航' });
  await expect(breadcrumb.getByText('文章详情', { exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(breadcrumb.getByRole('link', { name: '文章管理' })).toHaveAttribute(
    'href',
    '/admin/articles',
  );
  await page.getByRole('button', { name: '返回列表', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5173/admin/articles');
  await page.goto('/admin/articles/1/edit');
  await expect(page.getByRole('textbox', { name: '标题', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5173/admin/articles');
});
