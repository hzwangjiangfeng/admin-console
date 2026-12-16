import { http, HttpResponse } from 'msw';
import { isRecord } from '../api/request';
import { isRole } from '../constants/permissions';
import { userParams } from '../utils/users';
import { parseArticleId } from '../utils/articles/listParams';
import { demoAdminId } from './authDemo';
import { withAccess, forbidden } from './auth.handlers';
import { hashPassword } from './data/users';
import type { User } from '../types/users';

const endpoint = '*/api/admin/users';
const invalid = () =>
  HttpResponse.json({ code: 'VALIDATION_ERROR', message: '请检查用户信息' }, { status: 422 });
const conflict = (message: string) =>
  HttpResponse.json({ code: 'USER_CONFLICT', message }, { status: 409 });
const missing = () =>
  HttpResponse.json({ code: 'USER_NOT_FOUND', message: '用户不存在' }, { status: 404 });

export const userHandlers = [
  http.get(endpoint, ({ request }) =>
    withAccess('readonly', 'user:view', ({ userStore }) => {
      const { keyword, role, status, page, pageSize } = userParams(
        new URL(request.url).searchParams,
      );
      const users = userStore.accounts
        .map((a) => a.user)
        .filter(
          (u) =>
            (!role || u.role === role) &&
            (!status || u.status === status) &&
            (!keyword || u.username.toLowerCase().includes(keyword.toLowerCase())),
        );
      const start = (page - 1) * pageSize;
      return HttpResponse.json({
        items: users.slice(start, start + pageSize),
        total: users.length,
      });
    }),
  ),
  http.post(endpoint, async ({ request }) => {
    const input: unknown = await request.json().catch(() => null);
    if (
      !isRecord(input) ||
      Object.keys(input).some((k) => !['username', 'nickname', 'password', 'role'].includes(k))
    )
      return invalid();
    const { username, nickname, role, password } = input;
    if (
      typeof username !== 'string' ||
      !username.trim() ||
      typeof nickname !== 'string' ||
      !nickname.trim() ||
      !isRole(role) ||
      typeof password !== 'string' ||
      !password.trim()
    )
      return invalid();
    const passwordHash = await hashPassword(password, username.trim());
    return withAccess('readwrite', 'user:create', ({ userStore }, can) => {
      if (!can('user:assign-role')) return forbidden();
      if (userStore.accounts.some((a) => a.user.username === username.trim()))
        return conflict('用户名已存在');
      const now = new Date().toISOString();
      const user: User = {
        id: userStore.nextId++,
        username: username.trim(),
        nickname: nickname.trim(),
        role,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      userStore.accounts.unshift({ user, passwordHash, sessionId: null });
      return HttpResponse.json(user, { status: 201 });
    });
  }),
  http.patch(endpoint + '/:id', async ({ params, request }) => {
    const input: unknown = await request.json().catch(() => null);
    return withAccess('readwrite', 'user:view', ({ userStore }, can, actorId) => {
      if (
        !isRecord(input) ||
        !Object.keys(input).length ||
        Object.keys(input).some((k) => !['nickname', 'status', 'role'].includes(k))
      )
        return invalid();
      const id = parseArticleId(String(params.id));
      const account = userStore.accounts.find((a) => a.user.id === id);
      if (!account) return missing();
      const { user } = account;
      if (
        ('nickname' in input && !can('user:update')) ||
        ('role' in input && !can('user:assign-role')) ||
        ('status' in input && !can('user:toggle'))
      )
        return forbidden();
      const { nickname = user.nickname, role = user.role, status = user.status } = input;
      if (
        typeof nickname !== 'string' ||
        !nickname.trim() ||
        !isRole(role) ||
        (status !== 'active' && status !== 'disabled')
      )
        return invalid();
      if ((id === actorId || id === demoAdminId) && (role !== user.role || status !== user.status))
        return conflict('不能更改当前账号或内置管理员的角色和状态');
      Object.assign(user, {
        nickname: nickname.trim(),
        role,
        status,
        updatedAt: new Date().toISOString(),
      });
      if (status === 'disabled') account.sessionId = null;
      return HttpResponse.json(user);
    });
  }),
  http.delete(endpoint + '/:id', ({ params }) =>
    withAccess('readwrite', 'user:delete', ({ userStore }, _, actorId) => {
      const id = parseArticleId(String(params.id));
      if (id === actorId || id === demoAdminId) return conflict('不能删除当前账号或内置管理员');
      const index = userStore.accounts.findIndex((a) => a.user.id === id);
      if (index === -1) return missing();
      userStore.accounts.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  http.post(endpoint + '/:id/reset-password', async ({ params, request }) => {
    const input: unknown = await request.json().catch(() => null);
    if (
      !isRecord(input) ||
      Object.keys(input).length !== 1 ||
      typeof input.password !== 'string' ||
      !input.password.trim()
    )
      return invalid();
    const id = parseArticleId(String(params.id));
    const lookup = await withAccess('readonly', 'user:reset-password', ({ userStore }) => {
      if (id === demoAdminId) return conflict('不能重置内置管理员的密码');
      const account = userStore.accounts.find((a) => a.user.id === id);
      return account ? HttpResponse.text(account.user.username) : missing();
    });
    if (!lookup.ok) return lookup;
    const passwordHash = await hashPassword(input.password, await lookup.text());
    return withAccess('readwrite', 'user:reset-password', ({ userStore }) => {
      const account = userStore.accounts.find((a) => a.user.id === id);
      if (!account) return missing();
      account.passwordHash = passwordHash;
      account.sessionId = null;
      account.user.updatedAt = new Date().toISOString();
      return new HttpResponse(null, { status: 204 });
    });
  }),
];
