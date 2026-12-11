import { act, screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { it, expect, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { renderApp } from '../../test/renderApp';
import { updateChannel } from '../../api/channels.api';
import { server } from '../../test/server';
import { makeArticle } from '../../test/fixtures';
import { createAppQueryClient } from '../../lib/queryClient';
import { articleKeys } from '../../hooks/articles/articleKeys';
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole('textbox', { name: '标题' }), '新文章');
  await user.click(screen.getByRole('combobox', { name: '所属频道' }));
  await user.click(await screen.findByRole('option', { name: '技术' }));
  await user.click(screen.getByRole('textbox', { name: '正文' }));
  await user.paste('## 正文');
}
it('returns to default list and opens the exact created article from persistent success feedback', async () => {
  const { user, router } = renderApp('/admin/articles/new');
  await fill(user);
  await user.click(screen.getByRole('button', { name: '提交' }));
  await waitFor(() =>
    expect(router.state.location.pathname + router.state.location.search).toBe('/admin/articles'),
  );
  await waitFor(() => expect(screen.getByText('新增成功')).toBeVisible());
  await user.click(screen.getByRole('button', { name: '查看文章' }));
  expect(await screen.findByRole('heading', { name: '新文章' })).toBeVisible();
  expect(router.state.location.pathname).toBe('/admin/articles/36');
});
it('keeps creation successful when list refresh fails and retries only the query', async () => {
  let posts = 0;
  server.use(
    http.post('*/api/admin/articles', () => {
      posts++;
      return HttpResponse.json(makeArticle({ id: 99 }), { status: 201 });
    }),
    http.get('*/api/admin/articles', () =>
      HttpResponse.json({ code: 'INTERNAL_ERROR', message: '列表刷新失败' }, { status: 500 }),
    ),
  );
  const { user, router } = renderApp('/admin/articles/new');
  await fill(user);
  await user.click(screen.getByRole('button', { name: '提交' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/articles'));
  await waitFor(() => expect(screen.getByText('新增成功')).toBeVisible());
  expect(await screen.findByText('列表刷新失败')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '重试' }));
  expect(posts).toBe(1);
  expect(screen.getByRole('button', { name: '查看文章' })).toBeVisible();
});
it('keeps the draft and prompts before leaving if a pending create fails', async () => {
  let started = false,
    release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.post('*/api/admin/articles', async () => {
      started = true;
      await pending;
      return HttpResponse.error();
    }),
  );
  const { user, router } = renderApp('/admin/articles/new');
  await fill(user);
  await user.click(screen.getByRole('button', { name: '提交' }));
  await waitFor(() => expect(started).toBe(true));
  const body = screen.getByRole('textbox', { name: '正文' });
  const bold = screen.getByRole('button', { name: '加粗' });
  expect(body).toHaveAttribute('contenteditable', 'false');
  expect(bold).toBeDisabled();
  await user.click(bold);
  await user.keyboard('{Control>}b{/Control}');
  expect(body).toHaveTextContent(/^## 正文$/);
  const cancel = screen.getByRole('button', { name: '取消' });
  expect(cancel).toBeEnabled();
  await user.click(cancel);
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
  await user.click(screen.getByRole('button', { name: '继续编辑' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(router.state.location.pathname).toBe('/admin/articles/new');

  release();
  expect(await screen.findByText('网络连接失败，请检查网络后重试')).toBeVisible();
  expect(screen.getByRole('textbox', { name: '标题' })).toHaveValue('新文章');
  expect(body).toHaveTextContent(/^## 正文$/);
  expect(body).toHaveAttribute('contenteditable', 'true');
  expect(bold).toBeEnabled();
  await user.click(
    within(screen.getByRole('navigation', { name: '后台导航' })).getByRole('link', {
      name: '文章管理',
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
});
it('keeps the destination page if a pending create succeeds after confirmed departure', async () => {
  let finishSaving!: () => void;
  const saving = new Promise<void>((resolve) => {
    finishSaving = resolve;
  });
  server.use(
    http.post('*/api/admin/articles', async () => {
      await saving;
      return HttpResponse.json(makeArticle({ id: 99 }), { status: 201 });
    }),
  );
  const { user, router, queryClient } = renderApp('/admin/articles/new');

  await fill(user);
  const submit = screen.getByRole('button', { name: '提交' });
  await user.click(submit);
  await waitFor(() => expect(submit).toBeDisabled());
  await act(() => router.navigate('/admin/articles/2/edit'));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
  await user.click(screen.getByRole('button', { name: '放弃修改并离开' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: '标题' })).toHaveValue('Vue 笔记 02'),
  );

  finishSaving();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()[0]?.state.status).toBe('success'),
  );
  expect(router.state.location.pathname).toBe('/admin/articles/2/edit');
  expect(screen.queryByText('新增成功')).not.toBeInTheDocument();
});
it('cancels to a remembered list without prompting after restoring the initial values', async () => {
  const { user, router } = renderApp('/admin/articles/new', {
    entries: [{ pathname: '/admin/articles/new', state: { from: '/admin/articles?page=2' } }],
  });
  const title = await screen.findByRole('textbox', { name: '标题' });
  await user.type(title, '草稿');
  await user.click(screen.getByRole('button', { name: '提交' }));
  expect(await screen.findByText('请选择有效频道')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '取消' }));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
  await user.click(screen.getByRole('button', { name: '继续编辑' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(title).toHaveValue('草稿');
  await user.clear(title);
  await user.click(screen.getByRole('button', { name: '取消' }));
  await waitFor(() =>
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/admin/articles?page=2',
    ),
  );
});

it('uses fresh copy data, truncates the title without splitting an emoji, and cancels without a write', async () => {
  const getSource = vi.fn(() => HttpResponse.error());
  const post = vi.fn(() => HttpResponse.error());
  server.use(
    http.get('*/api/admin/articles/1', getSource),
    http.post('*/api/admin/articles', post),
  );
  const client = createAppQueryClient();
  const prefix = `${'文'.repeat(93)}😀`;
  client.setQueryData(
    articleKeys.detail(1),
    makeArticle({ title: `${prefix}😀😀`, content: '## 复制正文' }),
  );
  const from = '/admin/articles?status=published&page=2&sortOrder=asc';
  const { user, router } = renderApp('/admin/articles/new?copyFrom=1', {
    client,
    entries: [{ pathname: '/admin/articles/new', search: '?copyFrom=1', state: { from } }],
  });
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue(`${prefix}（副本）`);
  expect(screen.getByRole('textbox', { name: '正文' })).toHaveTextContent(/^## 复制正文$/);
  await user.click(screen.getByRole('button', { name: '取消' }));

  expect(router.state.location.pathname + router.state.location.search).toBe(from);
  expect(getSource).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});

it('waits for stale copy data to refresh and keeps later user edits', async () => {
  let resolveSource!: (article: ReturnType<typeof makeArticle>) => void;
  const response = new Promise<ReturnType<typeof makeArticle>>((resolve) => {
    resolveSource = resolve;
  });
  server.use(http.get('*/api/admin/articles/1', async () => HttpResponse.json(await response)));
  const client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(articleKeys.detail(1), makeArticle({ title: '旧标题' }), {
    updatedAt: Date.now() - 61_000,
  });
  const { user } = renderApp('/admin/articles/new?copyFrom=1', { client });
  await screen.findByRole('heading', { name: '复制文章' });
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
  resolveSource(makeArticle({ title: '最新标题' }));

  const title = await screen.findByRole('textbox', { name: '标题' });
  expect(title).toHaveValue('最新标题（副本）');
  await user.type(title, '待保存');
  server.use(
    http.get('*/api/admin/articles/1', () => HttpResponse.json(makeArticle({ title: '后台更新' }))),
  );
  await act(() => client.invalidateQueries({ queryKey: articleKeys.detail(1), exact: true }));
  expect(title).toHaveValue('最新标题（副本）待保存');

  await user.click(screen.getByRole('button', { name: '取消' }));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: '存在未保存的修改' })).toBeVisible(),
  );
});

it.each(['', 'abc'])(
  'shows an error for invalid copyFrom=%s without offering a form',
  async (value) => {
    renderApp(`/admin/articles/new?copyFrom=${value}`);
    expect(await screen.findByText('无效的复制来源')).toBeVisible();
    expect(screen.getByRole('heading', { name: '复制文章' })).toBeVisible();
    expect(
      within(screen.getByRole('navigation', { name: '面包屑导航' })).getByText('复制文章'),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
  },
);

it('offers a return to the list when the copy source is missing', async () => {
  const { user, router } = renderApp('/admin/articles/new?copyFrom=99999');
  expect(await screen.findByText('来源文章不存在')).toBeVisible();
  expect(screen.queryByRole('button', { name: '提交' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '返回列表' }));
  expect(router.state.location.pathname).toBe('/admin/articles');
});

it('retries a failed source query before showing the copy form', async () => {
  server.use(http.get('*/api/admin/articles/1', () => HttpResponse.error(), { once: true }));
  const { user } = renderApp('/admin/articles/new?copyFrom=1');
  const retry = await screen.findByRole('button', { name: '重试' });
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();
  await user.click(retry);
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue('React 实践 01（副本）');
});

it('keeps the next copy session active if the previous create completes after leaving', async () => {
  let finishSaving!: () => void;
  const saving = new Promise<void>((resolve) => {
    finishSaving = resolve;
  });
  server.use(
    http.post('*/api/admin/articles', async () => {
      await saving;
      return HttpResponse.json(makeArticle({ id: 99 }), { status: 201 });
    }),
  );
  const { user, router, queryClient } = renderApp('/admin/articles/new?copyFrom=1');
  const title = await screen.findByRole('textbox', { name: '标题' });
  await user.type(title, '已编辑');
  const submit = screen.getByRole('button', { name: '提交' });
  await user.click(submit);
  await waitFor(() => expect(submit).toBeDisabled());
  await act(() => router.navigate('/admin/articles/new?copyFrom=2'));
  await user.click(await screen.findByRole('button', { name: '放弃修改并离开' }));
  const nextTitle = await screen.findByRole('textbox', { name: '标题' });
  expect(nextTitle).toHaveValue('Vue 笔记 02（副本）');
  expect(screen.getByRole('button', { name: '提交' })).toBeEnabled();
  await user.type(nextTitle, '下一篇');

  finishSaving();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()[0]?.state.status).toBe('success'),
  );
  expect(router.state.location).toMatchObject({
    pathname: '/admin/articles/new',
    search: '?copyFrom=2',
  });
  expect(nextTitle).toHaveValue('Vue 笔记 02（副本）下一篇');
  expect(screen.queryByText('新增成功')).not.toBeInTheDocument();
});

it('waits for the channel query and clears a disabled channel when copying', async () => {
  await updateChannel(1, { enabled: false });
  server.use(http.get('*/api/admin/channels', () => HttpResponse.error(), { once: true }));
  const { user } = renderApp('/admin/articles/new?copyFrom=1');
  const retry = await screen.findByRole('button', { name: '重试频道' });
  expect(screen.queryByRole('textbox', { name: '标题' })).not.toBeInTheDocument();

  await user.click(retry);
  expect(await screen.findByRole('textbox', { name: '标题' })).toHaveValue('React 实践 01（副本）');
  expect(screen.getByText('选择所属频道')).toBeVisible();
  await user.click(screen.getByRole('combobox', { name: '所属频道' }));
  expect(await screen.findByRole('option', { name: '产品' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: '技术' })).not.toBeInTheDocument();
});
