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

function sessionId() {
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(demoSessionCookie + '='));
  return cookie?.slice(demoSessionCookie.length + 1) ?? '';
}

function currentAccount({ userStore }: MockData, id = sessionId()) {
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
const badRequest = (message: string) => HttpResponse.json({ message }, { status: 400 });

function matchesPassword(account: Account, password: string, hash: string) {
  return account.passwordHash === null
    ? password === account.user.username + '-demo'
    : account.passwordHash === hash;
}

function clearSessionCookie() {
  document.cookie = demoSessionCookie + '=; Path=/; SameSite=Lax; Max-Age=0';
}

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
      if (!account || account.user.status !== 'active' || !matchesPassword(account, password, hash))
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
  http.patch('*/api/auth/me', async ({ request }) => {
    const id = sessionId();
    const input: unknown = await request.json().catch(() => null);
    return withMockData('readwrite', (data) => {
      const account = currentAccount(data, id);
      if (!account) return unauthorized();
      if (
        !isRecord(input) ||
        Object.keys(input).length !== 1 ||
        typeof input.nickname !== 'string' ||
        !input.nickname.trim()
      )
        return badRequest('请输入有效的昵称');
      account.user.nickname = input.nickname.trim();
      account.user.updatedAt = new Date().toISOString();
      return HttpResponse.json(profile(account));
    });
  }),
  http.post('*/api/auth/change-password', async ({ request }) => {
    const id = sessionId();
    const lookup = await withMockData('readonly', (data) => {
      const account = currentAccount(data, id);
      return account ? HttpResponse.text(account.user.username) : unauthorized();
    });
    if (!lookup.ok) return lookup;
    const input: unknown = await request.json().catch(() => null);
    if (
      !isRecord(input) ||
      Object.keys(input).length !== 2 ||
      typeof input.currentPassword !== 'string' ||
      !input.currentPassword ||
      typeof input.newPassword !== 'string' ||
      !input.newPassword.trim()
    )
      return badRequest('请填写原密码和新密码');
    const { currentPassword, newPassword } = input;
    if (newPassword === currentPassword) return badRequest('新密码不能与原密码相同');
    const username = await lookup.text();
    const [currentHash, newHash] = await Promise.all([
      hashPassword(currentPassword, username),
      hashPassword(newPassword, username),
    ]);
    const response = await withMockData('readwrite', (data) => {
      const account = currentAccount(data, id);
      if (!account) return unauthorized();
      if (!matchesPassword(account, currentPassword, currentHash))
        return badRequest('原密码不正确');
      account.passwordHash = newHash;
      account.user.updatedAt = new Date().toISOString();
      account.sessionId = null;
      return new HttpResponse(null, { status: 204 });
    });
    if (response.ok && sessionId() === id) clearSessionCookie();
    return response;
  }),
  http.post('*/api/auth/logout', async () => {
    const response = await withMockData('readwrite', (data) => {
      const account = currentAccount(data);
      if (account) account.sessionId = null;
      return new HttpResponse(null, { status: 204 });
    });
    if (response.ok) clearSessionCookie();
    return response;
  }),
];
