import { expect, test, type Page } from '@playwright/test';
import { demoCredentials, demoSessionCookie } from '../src/mocks/authDemo';

test.use({ storageState: { cookies: [], origins: [] } });

async function login(page: Page, password = demoCredentials.password) {
  await page.getByLabel('用户名').fill(demoCredentials.username);
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

test('protects the page and its API, restores the original URL and keeps the session on reload', async ({
  context,
  page,
}) => {
  const source = '/admin/articles?page=2&status=published#list';
  await page.goto(source);
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('navigation', { name: '后台导航' })).toHaveCount(0);
  expect(await page.evaluate(async () => (await fetch('/api/admin/articles')).status)).toBe(401);
  expect(await page.evaluate(async () => (await fetch('/api/admin/channels')).status)).toBe(401);
  expect(
    await page.evaluate(
      async () => (await fetch('/api/admin/uploads/images', { method: 'POST' })).status,
    ),
  ).toBe(401);

  await page.reload();
  await login(page, 'wrong password');
  await expect(page.getByRole('alert').filter({ hasText: '用户名或密码错误' })).toBeVisible();
  await login(page);
  await expect(page).toHaveURL(source);
  await expect(page.getByRole('heading', { name: '文章列表' })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(source);
  await expect(page.getByRole('button', { name: /账号菜单/ })).toBeVisible();
  const anotherTab = await context.newPage();
  await anotherTab.goto('/admin/channels');
  await expect(anotherTab.getByRole('heading', { name: '频道管理' })).toBeVisible();

  await page.getByRole('button', { name: /账号菜单/ }).click();
  await expect(page.getByRole('menuitem', { name: '修改密码', exact: true })).toBeEnabled();
  await page.getByRole('menuitem', { name: '退出登录' }).click();
  await expect(page).toHaveURL('/login');
  await anotherTab.reload();
  await expect(anotherTab).toHaveURL('/login');
  await login(page);
  await expect(page).toHaveURL('/admin/articles');
});

test('returns to the editor and preserves its list breadcrumb after session expiry', async ({
  context,
  page,
}) => {
  const source = '/admin/articles?page=2&pageSize=10';
  await page.goto(source);
  await login(page);
  await expect(page).toHaveURL(source);
  await page.getByRole('link', { name: '编辑', exact: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/articles\/\d+\/edit$/);
  const editor = new URL(page.url()).pathname;
  const title = page.getByRole('textbox', { name: '标题', exact: true });
  await expect(title).toBeVisible();
  const original = await title.inputValue();
  await title.fill('会话过期时未保存的文章');
  await context.clearCookies({ name: demoSessionCookie });
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('登录已失效，请重新登录')).toBeVisible();

  await login(page);
  await expect(page).toHaveURL(editor);
  await expect(title).toHaveValue(original);
  await page
    .getByRole('navigation', { name: '面包屑导航' })
    .getByRole('link', { name: '文章管理' })
    .click();
  await expect(page).toHaveURL(source);
});
