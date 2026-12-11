import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../app/ThemeProvider';
import { channelStore } from '../../mocks/data/channels';
import ArticleForm from './ArticleForm';

afterEach(() => vi.unstubAllGlobals());

it('keeps the latest valid cover after a failed replacement and ignores superseded callbacks', async () => {
  const releasePreview = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn((file: File) => `blob:${file.name}`);
      static revokeObjectURL = releasePreview;
    },
  );
  const requests: TestRequest[] = [];
  class TestRequest {
    upload = { onprogress: (_event: ProgressEvent) => {} };
    onload?: () => void;
    status = 0;
    responseText = '';
    open = vi.fn();
    setRequestHeader = vi.fn();
    send = vi.fn((_: FormData) => requests.push(this));
    abort = vi.fn();

    respond(status: number, body: object) {
      this.status = status;
      this.responseText = JSON.stringify(body);
      this.onload?.();
    }
  }
  vi.stubGlobal('XMLHttpRequest', TestRequest);

  const onDirtyChange = vi.fn();
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  const { container, unmount } = render(
    <ArticleForm
      initialValues={{
        title: '标题',
        channelId: 1,
        content: '正文',
        coverUrl: '/api/uploads/images/a',
      }}
      channels={channelStore.channels}
      isSubmitting={false}
      onDirtyChange={onDirtyChange}
      onSubmit={onSubmit}
      onCancel={() => {}}
    />,
    { wrapper: ThemeProvider },
  );
  const picker = () => container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const submit = screen.getByRole('button', { name: '提交' });
  const file = (name: string) => new File(['image'], name, { type: 'image/png' });

  await user.upload(picker(), file('stale.png'));
  expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  expect(submit).toBeDisabled();
  const [stale] = requests;
  expect(stale.open).toHaveBeenCalledWith('post', '/api/admin/uploads/images', true);
  expect(stale.send.mock.calls[0][0].get('file')).toHaveProperty('name', 'stale.png');

  await user.upload(picker(), file('b.png'));
  expect(stale.abort).toHaveBeenCalledOnce();
  act(() => requests[1].respond(201, { url: '/api/uploads/images/b' }));
  act(() => {
    stale.upload.onprogress(new ProgressEvent('progress', { loaded: 1, total: 2 }));
    stale.respond(201, { url: '/api/uploads/images/stale' });
  });
  expect(screen.getByRole('img', { name: '文章封面' })).toHaveAttribute(
    'src',
    '/api/uploads/images/b',
  );
  expect(submit).toBeEnabled();

  await user.upload(picker(), file('c.png'));
  act(() => requests[2].respond(503, { message: '网络中断' }));
  await waitFor(() => expect(screen.getByText('网络中断')).toBeVisible());
  expect(submit).toBeDisabled();
  expect(screen.getByRole('img', { name: '文章封面' })).toHaveAttribute(
    'src',
    '/api/uploads/images/b',
  );
  await user.click(screen.getByRole('button', { name: '保留当前封面' }));
  await user.click(submit);
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ coverUrl: '/api/uploads/images/b' }),
    ),
  );

  await user.upload(picker(), file('cancelled.png'));
  await user.click(await screen.findByRole('button', { name: '取消上传' }));
  expect(requests[3].abort).toHaveBeenCalledOnce();
  expect(submit).toBeEnabled();

  await user.upload(picker(), file('leaving.png'));
  unmount();
  expect(requests[4].abort).toHaveBeenCalledOnce();
  expect(releasePreview.mock.calls.flat()).toEqual([
    'blob:stale.png',
    'blob:b.png',
    'blob:c.png',
    'blob:cancelled.png',
    'blob:leaving.png',
  ]);
});
