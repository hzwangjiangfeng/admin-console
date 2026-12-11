import { act, screen, waitFor } from '@testing-library/react';
import { it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { makeArticle } from '../../test/fixtures';
import { createAppQueryClient } from '../../lib/queryClient';
import { articleKeys } from '../../hooks/articles/articleKeys';
it('waits for a stale refresh then protects the draft from later query updates', async () => {
  let release!: (a: ReturnType<typeof makeArticle>) => void;
  const pending = new Promise<ReturnType<typeof makeArticle>>((resolve) => {
    release = resolve;
  });
  server.use(http.get('*/api/admin/articles/1', async () => HttpResponse.json(await pending)));
  const client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(articleKeys.detail(1), makeArticle({ title: '旧标题' }), {
    updatedAt: Date.now() - 61000,
  });
  const { user } = renderApp('/admin/articles/1/edit', { client });
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
  await act(async () => {
    release(makeArticle({ title: '最新标题', status: 'published' }));
    await pending;
  });
  const title = await screen.findByRole('textbox', { name: '标题' });
  expect(title).toHaveValue('最新标题');
  expect(screen.getByText('已发布')).toBeVisible();
  await user.clear(title);
  await user.type(title, '尚未保存的草稿');
  server.use(
    http.get('*/api/admin/articles/1', () =>
      HttpResponse.json(makeArticle({ title: '后台修改', status: 'archived' })),
    ),
  );
  await act(() => client.invalidateQueries({ queryKey: articleKeys.detail(1), exact: true }));
  expect(title).toHaveValue('尚未保存的草稿');
  expect(await screen.findByText('已下架')).toBeVisible();
  expect(screen.queryByText('已发布')).not.toBeInTheDocument();
  await user.clear(title);
  await user.type(title, '最新标题');
  await user.click(screen.getByRole('button', { name: '返回列表' }));
  expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
});
it('returns to the list after restoring article content with Windows line endings', async () => {
  server.use(
    http.get('*/api/admin/articles/1', () =>
      HttpResponse.json(makeArticle({ content: '第一行\r\n第二行' })),
    ),
  );
  const { user } = renderApp('/admin/articles/1/edit');
  const content = await screen.findByRole('textbox', { name: '正文' });
  await user.click(content);
  await user.paste('X');
  await user.keyboard('{Backspace}');
  expect(content).toHaveTextContent('第一行第二行');

  await user.click(screen.getByRole('button', { name: '返回列表' }));
  expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
});
it('does not offer stale editing after refresh failure and allows initialization retry', async () => {
  const client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(articleKeys.detail(1), makeArticle({ title: '旧标题' }), {
    updatedAt: Date.now() - 61000,
  });
  server.use(
    http.get('*/api/admin/articles/1', () =>
      HttpResponse.json({ code: 'INTERNAL_ERROR', message: '初始化失败' }, { status: 500 }),
    ),
  );
  const { user } = renderApp('/admin/articles/1/edit', { client });
  expect(await screen.findByText('初始化失败')).toBeVisible();
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
  server.use(
    http.get('*/api/admin/articles/1', () =>
      HttpResponse.json(makeArticle({ title: '重试后的标题' })),
    ),
  );
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue('重试后的标题');
});
it('uses a fresh cache without another detail request', async () => {
  let gets = 0;
  server.use(
    http.get('*/api/admin/articles/1', () => {
      gets++;
      return HttpResponse.json(makeArticle());
    }),
  );
  const client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(articleKeys.detail(1), makeArticle({ title: '新鲜标题' }));
  renderApp('/admin/articles/1/edit', { client });
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue('新鲜标题');
  expect(gets).toBe(0);
});
it('keeps save successful if the returned list fails and retries only GET', async () => {
  let patches = 0;
  let submittedInput: unknown;
  server.use(
    http.patch('*/api/admin/articles/1', async ({ request }) => {
      patches++;
      submittedInput = await request.json();
      return HttpResponse.json(makeArticle({ title: '新标题' }));
    }),
    http.get('*/api/admin/articles', () =>
      HttpResponse.json({ code: 'INTERNAL_ERROR', message: '列表刷新失败' }, { status: 500 }),
    ),
  );
  const { user, router } = renderApp('/admin/articles/1/edit');
  await screen.findByRole('textbox', { name: '标题' });
  await user.click(screen.getByRole('button', { name: '提交' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/articles'));
  await waitFor(() => expect(screen.getByText('保存成功')).toBeVisible());
  expect(await screen.findByText('列表刷新失败')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(patches).toBe(1);
  expect(submittedInput).not.toHaveProperty('status');
});
it('preserves draft after PATCH validation failure and supports cancel to the original list', async () => {
  server.use(
    http.patch('*/api/admin/articles/1', () =>
      HttpResponse.json(
        {
          code: 'VALIDATION_ERROR',
          message: '保存校验失败',
          fieldErrors: { title: ['该标题不可用'] },
        },
        { status: 422 },
      ),
    ),
  );
  const { user, router } = renderApp('/admin/articles/1/edit', {
    entries: [{ pathname: '/admin/articles/1/edit', state: { from: '/admin/articles?page=2' } }],
  });
  const title = await screen.findByRole('textbox', { name: '标题' });
  await user.clear(title);
  await user.type(title, '保留草稿');
  await user.click(screen.getByRole('button', { name: '提交' }));
  expect(await screen.findByText('保存校验失败')).toBeVisible();
  expect(title).toHaveValue('保留草稿');
  await user.click(screen.getByRole('button', { name: '取消' }));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
  await user.click(screen.getByRole('button', { name: '放弃修改并离开' }));
  await waitFor(() =>
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/admin/articles?page=2',
    ),
  );
});
it('allows leaving during an unchanged edit save and keeps the new page on success', async () => {
  let started = false,
    release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.patch('*/api/admin/articles/1', async () => {
      started = true;
      await pending;
      return HttpResponse.json(makeArticle({ id: 1, title: 'A 已保存' }));
    }),
  );
  const { user, router, queryClient } = renderApp('/admin/articles/1/edit');
  await screen.findByRole('textbox', { name: '标题' });
  await user.click(screen.getByRole('button', { name: '提交' }));
  await waitFor(() => expect(started).toBe(true));
  await act(() => router.navigate('/admin/articles/2/edit'));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: '标题' })).toHaveValue('Vue 笔记 02'),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  release();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()[0]?.state.status).toBe('success'),
  );
  expect(router.state.location.pathname).toBe('/admin/articles/2/edit');
  expect(screen.queryByText('保存成功')).not.toBeInTheDocument();
});
it('keeps the new article draft when a previous detail request finishes late', async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  server.use(
    http.get('*/api/admin/articles/1', async () => {
      started = true;
      await pending;
      return HttpResponse.json(makeArticle({ title: '上一篇文章' }));
    }),
  );
  const { router, user } = renderApp('/admin/articles/1/edit');
  await waitFor(() => expect(started).toBe(true));
  await act(() => router.navigate('/admin/articles/2/edit'));
  const title = await screen.findByRole('textbox', { name: '标题' });
  expect(title).toHaveValue('Vue 笔记 02');
  await user.clear(title);
  await user.type(title, '第二篇的草稿');
  await act(async () => {
    release();
    await pending;
  });
  expect(screen.getByRole('textbox', { name: '标题' })).toHaveValue('第二篇的草稿');
});
it('guards channel edits and clears the unload reminder when switching articles', async () => {
  const { router, user } = renderApp('/admin/articles/1/edit');
  await user.click(await screen.findByRole('combobox', { name: '所属频道' }));
  await user.click(await screen.findByRole('option', { name: '产品' }));
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);

  await act(() => router.navigate('/admin/articles/2/edit'));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
  await user.click(screen.getByRole('button', { name: '放弃修改并离开' }));
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue('Vue 笔记 02');
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);

  await user.click(screen.getByRole('button', { name: '返回列表' }));
  expect(await screen.findByRole('heading', { name: '文章列表' })).toBeVisible();
});
it('does not mount an editor for invalid article IDs', async () => {
  renderApp('/admin/articles/0/edit');
  expect(await screen.findByText('无效的文章地址')).toBeVisible();
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
});
