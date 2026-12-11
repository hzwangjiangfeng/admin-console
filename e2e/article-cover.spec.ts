import { expect, test } from '@playwright/test';

const cover = {
  name: 'cover.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9xkAAAAASUVORK5CYII=',
    'base64',
  ),
};

test('uploads, displays across tabs, copies and removes an article cover', async ({
  page,
  context,
}) => {
  await page.goto('/admin/articles/new');
  const picker = page.locator('input[type="file"]');
  await page.getByRole('textbox', { name: '标题', exact: true }).fill('文章封面验收');
  await page.getByRole('combobox', { name: '所属频道' }).click();
  await page.getByRole('option', { name: '技术', exact: true }).click();
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('带封面的文章正文');
  await picker.setInputFiles({ ...cover, name: 'cover.gif', mimeType: 'image/gif' });
  await expect(page.getByText('仅支持 JPG、PNG、WebP 图片')).toBeVisible();
  await picker.setInputFiles([cover, cover]);
  await expect(page.getByText('一次只能选择一张封面图片')).toBeVisible();
  await picker.setInputFiles({ ...cover, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.getByText('图片大小不能超过 5 MB')).toBeVisible();
  const dataTransfer = await page.evaluateHandle(
    ({ name, mimeType, bytes }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type: mimeType }));
      return transfer;
    },
    { name: cover.name, mimeType: cover.mimeType, bytes: [...cover.buffer] },
  );
  await page.getByRole('button', { name: /点击选择封面/ }).dispatchEvent('drop', { dataTransfer });

  const image = page.getByRole('img', { name: '文章封面', exact: true });
  await expect(image).toHaveAttribute('src', /^\/api\/uploads\/images\//);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  const coverUrl = await image.getAttribute('src');
  const submit = page.getByRole('button', { name: '提交', exact: true });
  const closeCreatedNotice = page
    .getByRole('alert')
    .filter({ hasText: '新增成功' })
    .getByRole('button', { name: '关闭', exact: true });
  await submit.click();
  await expect(page).toHaveURL('/admin/articles');
  await closeCreatedNotice.click();
  const row = page.getByRole('row', { name: /文章封面验收/ });
  await expect(row.getByRole('img', { name: '《文章封面验收》封面' })).toHaveAttribute(
    'src',
    coverUrl!,
  );
  await row.getByRole('button', { name: '预览', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: '文章预览' });
  await expect(drawer.getByRole('img', { name: '文章封面' })).toHaveAttribute('src', coverUrl!);
  await drawer.getByRole('button', { name: '查看完整详情' }).click();
  await expect(page).toHaveURL('/admin/articles/36');
  await expect(image).toHaveAttribute('src', coverUrl!);
  const detail = await context.newPage();
  await detail.goto('/admin/articles/36');
  const savedCover = detail.getByRole('img', { name: '文章封面', exact: true });
  await expect(savedCover).toHaveAttribute('src', coverUrl!);
  await expect.poll(() => savedCover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await detail.close();
  await page.getByRole('button', { name: '返回列表' }).click();

  await row.getByRole('link', { name: '编辑', exact: true }).click();
  await expect(image).toHaveAttribute('src', coverUrl!);
  await page.getByRole('textbox', { name: '标题', exact: true }).fill('文章封面验收已编辑');
  const unchangedPatch = page.waitForRequest(
    (request) => request.method() === 'PATCH' && request.url().endsWith('/api/admin/articles/36'),
  );
  await submit.click();
  expect((await unchangedPatch).postDataJSON()).not.toHaveProperty('coverUrl');
  await expect(page).toHaveURL('/admin/articles');

  await row.getByRole('link', { name: '复制《文章封面验收已编辑》', exact: true }).click();
  await expect(image).toHaveAttribute('src', coverUrl!);
  await submit.click();
  await expect(page).toHaveURL('/admin/articles');
  await closeCreatedNotice.click();

  const original = page.getByRole('row').filter({
    has: page.getByRole('link', { name: '文章封面验收已编辑', exact: true }),
  });
  await original.getByRole('link', { name: '编辑', exact: true }).click();
  await page.getByRole('button', { name: '移除封面', exact: true }).click();
  const removalPatch = page.waitForRequest(
    (request) => request.method() === 'PATCH' && request.url().endsWith('/api/admin/articles/36'),
  );
  await submit.click();
  expect((await removalPatch).postDataJSON()).toHaveProperty('coverUrl', null);
  await expect(page).toHaveURL('/admin/articles');
  await expect(original.getByRole('img')).toHaveCount(0);
  const copy = page.getByRole('row', { name: /文章封面验收已编辑（副本）/ });
  await expect(copy.getByRole('img')).toHaveAttribute('src', coverUrl!);
  await expect
    .poll(() => copy.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1);
});

test('retries the same cover with the default uploader after a failed request', async ({
  page,
}) => {
  await page.goto('/admin/articles/new');
  await page.getByRole('button', { name: /点击选择封面/ }).waitFor();
  await page.evaluate(() => {
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      if (body instanceof FormData && body.has('file')) {
        XMLHttpRequest.prototype.send = send;
        body = new FormData();
      }
      return send.call(this, body);
    };
  });

  await page.locator('input[type="file"]').setInputFiles(cover);
  await expect(page.getByText('请选择一张封面图片', { exact: true })).toBeVisible();
  const submit = page.getByRole('button', { name: '提交', exact: true });
  await expect(submit).toBeDisabled();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  const leaveDialog = page.getByRole('dialog', { name: '存在未保存的修改' });
  await leaveDialog.getByRole('button', { name: '继续编辑' }).click();
  await page.getByRole('button', { name: '重新上传', exact: true }).click();
  await expect(page.getByRole('img', { name: '文章封面', exact: true })).toHaveAttribute(
    'src',
    /^\/api\/uploads\/images\//,
  );
  await expect(submit).toBeEnabled();
});
