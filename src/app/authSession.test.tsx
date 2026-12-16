import { changePassword } from '../api/auth.api';
import { rolePermissions } from '../constants/permissions';
import { act, screen, waitFor } from '@testing-library/react';
import { http as mockHttp, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { sessionOptions, signIn } from '../lib/authSession';
import { http } from '../lib/http';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

it('keeps the workspace mounted on a failed background session check and clears cached data on 401', async () => {
  const { queryClient, router } = renderApp('/admin/articles');
  await screen.findByRole('heading', { name: '文章列表' });
  queryClient.setQueryData(['articles', 'cached'], 'previous session');
  server.use(mockHttp.get('*/api/auth/me', () => HttpResponse.error()));
  await act(() => queryClient.refetchQueries({ queryKey: sessionOptions.queryKey }));
  expect(screen.getByRole('heading', { name: '文章列表' })).toBeVisible();

  server.use(mockHttp.get('*/api/auth/me', () => new HttpResponse(null, { status: 401 })));
  await act(() => queryClient.refetchQueries({ queryKey: sessionOptions.queryKey }));
  await screen.findByText('登录已失效，请重新登录');
  expect(router.state.location.pathname).toBe('/login');
  expect(queryClient.getQueryData(['articles', 'cached'])).toBeUndefined();
});

it('ignores a late 401 from a previous session after a new login', async () => {
  const { queryClient } = renderApp('/admin/articles');
  await screen.findByRole('heading', { name: '文章列表' });
  let resolveResponse = (_value: Response) => {};
  const response = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  let resolveReceived = () => {};
  const received = new Promise<void>((resolve) => {
    resolveReceived = resolve;
  });
  server.use(
    mockHttp.get('*/api/admin/late-request', () => {
      resolveReceived();
      return response;
    }),
    mockHttp.get('*/api/admin/expired', () => new HttpResponse(null, { status: 401 })),
  );
  const oldRequest = http.get('/admin/late-request').catch(() => undefined);
  await received;
  await act(() => http.get('/admin/expired').catch(() => undefined));
  await screen.findByText('登录已失效，请重新登录');

  act(() =>
    signIn(queryClient, {
      id: 2,
      username: 'next-user',
      nickname: '用户',
      role: 'admin',
      permissions: rolePermissions.admin,
    }),
  );
  await screen.findByRole('heading', { name: '文章列表' });
  resolveResponse(new HttpResponse(null, { status: 401 }));
  await act(() => oldRequest);
  await waitFor(() => expect(screen.getByRole('button', { name: '账号菜单，用户' })).toBeVisible());
});

it('rejects a login return target outside the admin routes', async () => {
  const { router } = renderApp('/login', {
    entries: [
      { pathname: '/login', state: { returnTo: { path: '//other.example/admin/articles' } } },
    ],
  });
  await screen.findByRole('heading', { name: '文章列表' });
  expect(router.state.location.pathname).toBe('/admin/articles');
});

it('refreshes permissions on 403 and clears previous account data without logging out', async () => {
  const { queryClient, router, user } = renderApp('/admin/users');
  await screen.findByText('editor');
  server.use(
    mockHttp.get('*/api/auth/me', () =>
      HttpResponse.json({
        id: 4,
        username: 'viewer',
        nickname: '访客',
        role: 'viewer',
        permissions: rolePermissions.viewer,
      }),
    ),
    mockHttp.get('*/api/admin/users', () => new HttpResponse(null, { status: 403 })),
  );
  await act(() => http.get('/admin/users').catch(() => undefined));
  await screen.findByText('你没有权限访问此页面');
  expect(router.state.location.pathname).toBe('/admin/users');
  expect(screen.queryByLabelText('用户管理', { selector: 'a' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '账号菜单，访客' }));
  await waitFor(() => expect(screen.getByRole('menuitem', { name: '退出登录' })).toBeVisible());
  expect(queryClient.getQueriesData({ queryKey: ['users'] })).toEqual([]);
});

it('redirects to login when the session expires during a password change', async () => {
  renderApp('/admin/articles');
  await screen.findByRole('heading', { name: '文章列表' });
  server.use(
    mockHttp.post('*/api/auth/change-password', () => new HttpResponse(null, { status: 401 })),
  );
  await act(async () => {
    await expect(
      changePassword({ currentPassword: 'old', newPassword: 'new' }),
    ).rejects.toMatchObject({ status: 401 });
  });
  await screen.findByText('登录已失效，请重新登录');
});
