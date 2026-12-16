import { test, expect } from '@playwright/test';
import { demoCredentials } from '../src/mocks/authDemo';

test('prepare an authenticated demo database', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名').fill(demoCredentials.username);
  await page.getByLabel('密码').fill(demoCredentials.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL('/admin/articles');
  await page.context().storageState({ path: 'test-results/admin.json', indexedDB: true });
});
