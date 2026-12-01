import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { getArticles } from '../../api/articles.api';
import { renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { makeArticle } from '../../test/fixtures';
import { downloadFile } from '../../utils/downloadFile';

vi.mock('../../utils/downloadFile', () => ({ downloadFile: vi.fn() }));
vi.mock('../../api/articles.api', { spy: true });
beforeEach(() => {
  vi.mocked(downloadFile).mockClear();
  vi.mocked(getArticles).mockClear();
});

it.each([
  [{ items: [makeArticle()], total: 2 }, '导出数据不完整，请重试'],
  [{ items: [], total: 1001 }, '单次最多导出 1000 篇文章，请缩小筛选范围'],
  [{ items: [], total: 0 }, '没有符合筛选条件的文章'],
  [null, '导出失败，请重试'],
])('skips a download on an invalid or empty export response', async (result, feedback) => {
  server.use(
    http.get('*/api/admin/articles', ({ request }) => {
      if (new URL(request.url).searchParams.get('pageSize') !== '1000') {
        return HttpResponse.json({ items: [], total: 1 });
      }
      return result ? HttpResponse.json(result) : HttpResponse.error();
    }),
  );
  const { user } = renderApp('/admin/articles?page=2');
  await screen.findByText('共 1 篇');
  const trigger = screen.getByRole('button', { name: '导出 CSV' });
  await user.click(trigger);
  expect(await screen.findByRole('menuitem', { name: '导出已选（0 篇）' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await user.click(screen.getByRole('menuitem', { name: '导出筛选结果（1 篇）' }));

  expect(await screen.findByText(feedback)).toBeVisible();
  expect(trigger).toBeEnabled();
  expect(downloadFile).not.toHaveBeenCalled();
});

it('explains the cached count limit while keeping the selected export available', async () => {
  server.use(
    http.get('*/api/admin/articles', () =>
      HttpResponse.json({ items: [makeArticle({ title: '可导出的文章' })], total: 1001 }),
    ),
  );
  const { user } = renderApp('/admin/articles');
  await user.click(await screen.findByRole('checkbox', { name: '选择《可导出的文章》' }));
  await user.click(screen.getByRole('button', { name: '导出 CSV' }));

  expect(await screen.findByRole('menuitem', { name: /导出筛选结果（1001 篇）/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await waitFor(() =>
    expect(screen.getByText('单次最多导出 1000 篇文章，请缩小筛选范围')).toBeVisible(),
  );
  await user.click(screen.getByRole('menuitem', { name: '导出已选（1 篇）' }));
  expect(downloadFile).toHaveBeenCalledOnce();
  expect(getArticles).toHaveBeenCalledOnce();
});

it.each([false, true])(
  'handles a pending export when leaving the list is %s',
  async (leaveList) => {
    let startRequest!: (params: URLSearchParams) => void;
    let finishRequest!: () => void;
    const requestStarted = new Promise<URLSearchParams>((resolve) => {
      startRequest = resolve;
    });
    const finish = new Promise<void>((resolve) => {
      finishRequest = resolve;
    });
    server.use(
      http.get('*/api/admin/articles', async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get('pageSize') !== '1000') return;
        startRequest(params);
        await finish;
        return HttpResponse.json({ items: [makeArticle({ title: 'React 导出' })], total: 1 });
      }),
    );

    const { router, user } = renderApp('/admin/articles?keyword=React&page=2&sortOrder=asc');
    await screen.findByText('共 18 篇');
    const trigger = screen.getByRole('button', { name: '导出 CSV' });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: '导出筛选结果（18 篇）' }));
    const exportResponse = vi.mocked(getArticles).mock.results.at(-1)?.value;
    expect(exportResponse).toBeInstanceOf(Promise);
    expect(Object.fromEntries(await requestStarted)).toMatchObject({
      keyword: 'React',
      page: '1',
      pageSize: '1000',
      sortOrder: 'asc',
    });
    expect(trigger).toBeDisabled();

    try {
      if (leaveList) {
        await act(() => router.navigate('/admin/articles/new'));
        await screen.findByRole('heading', { name: '新增文章' });
      } else {
        await act(() => router.navigate('/admin/articles?keyword=Vue'));
        await screen.findByText('共 17 篇');
        expect(trigger).toBeDisabled();
      }
    } finally {
      await act(async () => {
        finishRequest();
        await exportResponse;
      });
    }

    if (leaveList) {
      expect(downloadFile).not.toHaveBeenCalled();
      expect(screen.queryByText(/已发起.*下载/)).not.toBeInTheDocument();
    } else {
      expect(await screen.findByText('已发起 1 篇文章的下载')).toBeVisible();
      expect(downloadFile).toHaveBeenCalledOnce();
      expect(trigger).toBeEnabled();
    }
  },
);
