import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import * as articlesApi from '../../api/articles.api';
import { ThemeProvider } from '../../app/ThemeProvider';
import ArticlePreviewDrawer from '../../components/articles/ArticlePreviewDrawer';
import { articleKeys } from '../../hooks/articles/articleKeys';
import { createAppQueryClient } from '../../lib/queryClient';
import { resetArticleStore } from '../../mocks/data/articles';
import { makeArticle } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { server } from '../../test/server';

function renderPreview(
  client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ArticlePreviewDrawer
            id={1}
            listState={{ from: '/admin/articles' }}
            onClose={() => {}}
            onAfterClose={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>
    </ConfigProvider>,
    { wrapper: ThemeProvider },
  );
}

it('preserves the list and shares preview data with the detail page', async () => {
  const article = makeArticle({
    id: 2,
    title: '预览文章 B',
    content: '## 正文小节\n\n<b>第一行</b>\n第二行',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  });
  resetArticleStore([makeArticle({ title: '预览文章 A' }), article]);
  const detailRequest = vi.spyOn(articlesApi, 'getArticle');
  let finishResponse!: () => void;
  const response = new Promise<void>((resolve) => {
    finishResponse = resolve;
  });
  server.use(
    http.get('*/api/admin/articles/2', async () => {
      await response;
      return HttpResponse.json(article);
    }),
  );
  const from = '/admin/articles?page=2&pageSize=1&keyword=%E9%A2%84%E8%A7%88&sortOrder=asc';
  const { user, router } = renderApp(from);
  const preview = await screen.findByRole('button', { name: '预览' });
  const selection = screen.getByRole('checkbox', { name: '选择《预览文章 B》' });
  const keyword = screen.getByRole('textbox', { name: '标题关键词' });
  expect(detailRequest).not.toHaveBeenCalled();
  await user.click(selection);
  await user.type(keyword, '草稿');
  const search = router.state.location.search;
  await user.click(preview);

  const opening = within(screen.getByRole('dialog'));
  await waitFor(() => expect(detailRequest).toHaveBeenCalledTimes(1));
  await user.click(opening.getByRole('button', { name: '关闭预览' }));
  await waitFor(() => expect(detailRequest.mock.calls[0]?.[1]?.aborted).toBe(true));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await user.click(preview);

  const drawer = within(screen.getByRole('dialog'));
  expect(drawer.getByRole('status', { name: '正在加载文章' })).toBeVisible();
  await waitFor(() => expect(detailRequest).toHaveBeenCalledTimes(2));
  finishResponse();
  expect(await drawer.findByRole('heading', { name: article.title })).toBeVisible();
  expect(drawer.getByText('技术')).toBeVisible();
  expect(drawer.getByText('草稿')).toBeVisible();
  expect(drawer.getByText(/^创建于/)).toBeVisible();
  expect(drawer.getByText(/^更新于/)).toBeVisible();
  expect(await drawer.findByRole('heading', { name: '正文小节', level: 2 })).toBeVisible();
  expect(drawer.getByText(/<b>第一行<\/b>/)).toBeVisible();
  expect(drawer.getByRole('article').querySelector('br')).toBeInTheDocument();
  expect(drawer.getByRole('button', { name: '编辑文章' })).toBeEnabled();

  await user.click(drawer.getByRole('button', { name: '关闭预览' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(selection).toBeChecked();
  expect(keyword).toHaveValue('预览草稿');
  expect(router.state.location.search).toBe(search);

  await user.click(preview);
  const reopened = within(screen.getByRole('dialog'));
  await user.click(reopened.getByRole('button', { name: '查看完整详情' }));
  expect(await screen.findByRole('heading', { name: article.title, level: 1 })).toBeVisible();
  expect(await screen.findByRole('heading', { name: '正文小节', level: 2 })).toBeVisible();
  expect(router.state.location.state).toEqual({ from: '/admin/articles' + search });
  expect(detailRequest).toHaveBeenCalledTimes(2);
}, 15_000);

it('retries a failed preview request', async () => {
  const request = vi
    .fn()
    .mockReturnValueOnce(
      HttpResponse.json({ code: 'INTERNAL_ERROR', message: '暂时无法预览' }, { status: 500 }),
    );
  server.use(
    http.get('*/api/admin/articles/1', () => request() ?? HttpResponse.json(makeArticle())),
  );
  const user = userEvent.setup();
  renderPreview();
  const drawer = within(screen.getByRole('dialog'));
  expect(await drawer.findByText('暂时无法预览')).toBeVisible();
  await user.click(drawer.getByRole('button', { name: '重试' }));
  expect(await drawer.findByText('文章正文')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
});

it('keeps cached content during a background refresh and after a temporary failure', async () => {
  const article = makeArticle();
  const client = createAppQueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(articleKeys.detail(1), article, { updatedAt: Date.now() - 61_000 });
  let finishResponse!: () => void;
  const response = new Promise<void>((resolve) => {
    finishResponse = resolve;
  });
  server.use(
    http.get('*/api/admin/articles/1', async () => {
      await response;
      return HttpResponse.json({ code: 'INTERNAL_ERROR', message: '刷新失败' }, { status: 500 });
    }),
  );
  renderPreview(client);
  const drawer = within(screen.getByRole('dialog'));
  expect(drawer.getByRole('status')).toHaveTextContent('正在刷新文章');
  expect(await drawer.findByText(article.content)).toBeVisible();
  finishResponse();
  expect(await drawer.findByText('刷新失败')).toBeVisible();
  expect(drawer.getByText(article.content)).toBeVisible();
});

it('shows a deleted article without automatically retrying or showing its cached body', async () => {
  const article = makeArticle();
  const client = createAppQueryClient();
  client.setQueryData(articleKeys.detail(1), article, { updatedAt: Date.now() - 61_000 });
  const request = vi.fn();
  server.use(
    http.get('*/api/admin/articles/1', () => {
      request();
      return HttpResponse.json(
        { code: 'ARTICLE_NOT_FOUND', message: '文章不存在' },
        { status: 404 },
      );
    }),
  );
  renderPreview(client);
  const drawer = within(screen.getByRole('dialog'));
  expect(await drawer.findByText('文章不存在或已删除')).toBeVisible();
  expect(drawer.queryByText(article.content)).not.toBeInTheDocument();
  expect(drawer.queryByRole('button', { name: '查看完整详情' })).not.toBeInTheDocument();
  expect(drawer.queryByRole('button', { name: '编辑文章' })).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
});
