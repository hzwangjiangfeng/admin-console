import { http, HttpResponse } from 'msw';
import { isRecord } from '../api/request';
import { rolePermissions, type Permission } from '../constants/permissions';
import { demoSessionCookie } from './authDemo';
import { withMockData, type MockData } from './data/storage';
import { hashPassword, type Account } from './data/users';

const unauthorized = () =>
  HttpResponse.json({ code: 'UNAUTHENTICATED', message: '请登录后继续' }, { status: 401 });
export const forbidden = () =>
  HttpResponse.json({ code: 'FORBIDDEN', message: '没有权限执行此操作' }, { status: 403 });

function currentAccount({ userStore }: MockData) {
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(demoSessionCookie + '='));
  const id = cookie?.slice(demoSessionCookie.length + 1);
  return userStore.accounts.find((a) => a.sessionId === id && a.user.status === 'active');
}

function profile({ user: { id, username, nickname, role } }: Account) {
  return { id, username, nickname, role, permissions: rolePermissions[role] };
}

export function withAccess(
  mode: 'readonly' | 'readwrite',
  permission: Permission,
  run: (data: MockData, can: (p: Permission) => boolean, actorId: number) => Response,
) {
  return withMockData(mode, (data) => {
    const account = currentAccount(data);
    if (!account) return unauthorized();
    const can = (p: Permission) => rolePermissions[account.user.role].includes(p);
    return can(permission) ? run(data, can, account.user.id) : forbidden();
  });
}

const badLogin = () => HttpResponse.json({ message: '用户名或密码错误' }, { status: 401 });
export const authHandlers = [
  http.post('*/api/auth/login', async ({ request }) => {
    const input: unknown = await request.json().catch(() => null);
    if (
      !isRecord(input) ||
      typeof input.username !== 'string' ||
      typeof input.password !== 'string'
    )
      return badLogin();
    const { username, password } = input;
    const hash = await hashPassword(password, username);
    const id = crypto.randomUUID();
    const response = await withMockData('readwrite', ({ userStore }) => {
      const account = userStore.accounts.find((a) => a.user.username === username);
      if (
        !account ||
        account.user.status !== 'active' ||
        (account.passwordHash === null
          ? password !== username + '-demo'
          : account.passwordHash !== hash)
      )
        return badLogin();
      account.sessionId = id;
      return HttpResponse.json(profile(account));
    });
    if (response.ok)
      document.cookie = demoSessionCookie + '=' + id + '; Path=/; SameSite=Lax; Max-Age=28800';
    return response;
  }),
  http.get('*/api/auth/me', () =>
    withMockData('readonly', (data) => {
      const account = currentAccount(data);
      return account ? HttpResponse.json(profile(account)) : unauthorized();
    }),
  ),
  http.post('*/api/auth/logout', async () => {
    const response = await withMockData('readwrite', (data) => {
      const account = currentAccount(data);
      if (account) account.sessionId = null;
      return new HttpResponse(null, { status: 204 });
    });
    if (response.ok) document.cookie = demoSessionCookie + '=; Path=/; SameSite=Lax; Max-Age=0';
    return response;
  }),
];
