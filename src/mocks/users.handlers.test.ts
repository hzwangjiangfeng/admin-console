import { expect, it } from 'vitest';
import { login, logout, getCurrentUser } from '../api/auth.api';
import { createUser, deleteUser, getUsers, resetPassword, updateUser } from '../api/users.api';
import {
  performArticleAction,
  getArticleReviewRecords,
  createArticle,
  deleteArticle,
  getArticle,
  updateArticle,
} from '../api/articles.api';
import { updateChannel, createChannel, deleteChannel } from '../api/channels.api';
import { http } from '../lib/http';
import { userParams } from '../utils/users';
import { demoSessionCookie } from './authDemo';

const account = {
  username: 'writer',
  nickname: '作者',
  password: 'writer-test',
  role: 'editor',
} as const;
const list = (params = '') => getUsers(userParams(new URLSearchParams(params)));

it('filters and paginates users, rejects invalid fields and omits credentials', async () => {
  const created = await createUser(account);
  expect(created).toMatchObject({ username: 'writer', status: 'active' });
  expect(Object.keys(created).sort()).toEqual([
    'createdAt',
    'id',
    'nickname',
    'role',
    'status',
    'updatedAt',
    'username',
  ]);
  await expect(createUser(account)).rejects.toMatchObject({ status: 409 });
  await expect(list('role=editor&page=2&pageSize=1')).resolves.toMatchObject({
    items: [{ username: 'editor' }],
    total: 2,
  });
  await updateUser(created.id, { nickname: '新作者', role: 'viewer', status: 'disabled' });
  await expect(list('keyword=WR&status=disabled&role=viewer')).resolves.toMatchObject({
    items: [{ nickname: '新作者' }],
    total: 1,
  });
  for (const input of [
    { role: 'root' },
    { username: 'illegal' },
    { nickname: ' ' },
    { status: 'other' },
    { password: 'secret' },
    {},
  ]) {
    await expect(http.patch('/admin/users/' + created.id, input)).rejects.toMatchObject({
      response: { status: 422 },
    });
  }
  await expect(createUser({ ...account, username: ' ' })).rejects.toMatchObject({ status: 422 });
  await expect(resetPassword(created.id, '   ')).rejects.toMatchObject({ status: 422 });
});

it('only prevents administrators from deleting, disabling or changing the role of their own account', async () => {
  const second = await createUser({ ...account, role: 'admin' });
  await login(account);
  await expect(deleteUser(second.id)).rejects.toMatchObject({ status: 409 });
  await expect(updateUser(second.id, { role: 'viewer' })).rejects.toMatchObject({ status: 409 });
  await expect(updateUser(second.id, { status: 'disabled' })).rejects.toMatchObject({
    status: 409,
  });
  await expect(updateUser(second.id, { nickname: '昵称' })).resolves.toMatchObject({
    nickname: '昵称',
  });

  const [admin] = (await list('keyword=admin')).items;
  await resetPassword(admin.id, 'updated');
  await expect(updateUser(admin.id, { role: 'viewer', status: 'disabled' })).resolves.toMatchObject(
    {
      role: 'viewer',
      status: 'disabled',
    },
  );
  await deleteUser(admin.id);
  expect((await list('keyword=admin')).total).toBe(0);
});

it('checks current permissions on every request and revokes existing sessions on account changes', async () => {
  const user = await createUser(account);
  const adminCookie = document.cookie;
  const asAdmin = () => {
    document.cookie = adminCookie + '; Path=/';
  };
  const signedIn = await login(account);
  expect(await getCurrentUser()).toEqual(signedIn);
  const editorCookie = document.cookie;
  asAdmin();
  await updateUser(user.id, { role: 'viewer' });
  document.cookie = editorCookie + '; Path=/';
  await expect(updateArticle(1, { title: '拒绝修改' })).rejects.toMatchObject({ status: 403 });
  await expect(getCurrentUser()).resolves.toMatchObject({ role: 'viewer' });
  asAdmin();
  await updateUser(user.id, { status: 'disabled' });
  document.cookie = editorCookie + '; Path=/';
  await expect(getArticle(1)).rejects.toMatchObject({ status: 401 });
  await expect(login(account)).rejects.toMatchObject({ status: 401 });
  asAdmin();
  await updateUser(user.id, { status: 'active' });
  await login(account);
  const beforeReset = document.cookie;
  asAdmin();
  await resetPassword(user.id, 'new-password');
  document.cookie = beforeReset + '; Path=/';
  expect(await getCurrentUser()).toBeNull();
  await expect(login(account)).rejects.toMatchObject({ status: 401 });
  await login({ ...account, password: 'new-password' });
  const beforeDelete = document.cookie;
  asAdmin();
  await deleteUser(user.id);
  const replacement = await createUser(account);
  expect(replacement.id).not.toBe(user.id);
  document.cookie = beforeDelete + '; Path=/';
  expect(await getCurrentUser()).toBeNull();
});

it.each(['viewer', 'editor', 'reviewer'])(
  'enforces %s permissions for articles, uploads, channels and accounts',
  async (role) => {
    await performArticleAction({ id: 2, action: 'submit' });
    const profile = await login({ username: role, password: role + '-demo' });
    expect(profile.role).toBe(role);
    await expect(list()).rejects.toMatchObject({ status: 403 });
    await expect(updateUser(1, { nickname: '修改' })).rejects.toMatchObject({ status: 403 });
    await expect(createChannel('频道')).rejects.toMatchObject({ status: 403 });
    await expect(updateChannel(1, { enabled: false })).rejects.toMatchObject({ status: 403 });
    await expect(deleteChannel(1)).rejects.toMatchObject({ status: 403 });
    await expect(deleteArticle(1)).rejects.toMatchObject({ status: 403 });
    await expect(updateArticle(4, { coverUrl: null })).rejects.toMatchObject({ status: 403 });
    const draft = { title: '新标题', channelId: 1, content: '正文' };
    if (role === 'editor') {
      await expect(createArticle(draft)).resolves.toMatchObject(draft);
      await expect(updateArticle(1, draft)).resolves.toMatchObject(draft);
    } else {
      await expect(createArticle(draft)).rejects.toMatchObject({ status: 403 });
      await expect(updateArticle(1, draft)).rejects.toMatchObject({ status: 403 });
      await expect(http.post('/admin/uploads/images', new FormData())).rejects.toMatchObject({
        response: { status: 403 },
      });
    }
    const approve = { id: 2, action: 'approve', reviewRound: 1 } as const;
    if (role === 'reviewer') {
      expect(await performArticleAction(approve)).toMatchObject({ status: 'published' });
      expect(await performArticleAction({ id: 2, action: 'archive' })).toMatchObject({
        status: 'archived',
      });
    } else {
      await expect(performArticleAction(approve)).rejects.toMatchObject({ status: 403 });
      await expect(performArticleAction({ id: 4, action: 'archive' })).rejects.toMatchObject({
        status: 403,
      });
    }
    if (role === 'editor') {
      await performArticleAction({ id: 1, action: 'submit' });
      await performArticleAction({ id: 1, action: 'withdraw', reviewRound: 1 });
    } else {
      await expect(performArticleAction({ id: 1, action: 'submit' })).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        performArticleAction({ id: 2, action: 'withdraw', reviewRound: 1 }),
      ).rejects.toMatchObject({ status: 403 });
    }
    if (role === 'viewer')
      await expect(getArticleReviewRecords(2)).rejects.toMatchObject({ status: 403 });
    else expect((await getArticleReviewRecords(2)).length).toBeGreaterThan(0);
    await logout();
    expect(await getCurrentUser()).toBeNull();
    document.cookie = demoSessionCookie + '=active; Path=/';
    await expect(list()).rejects.toMatchObject({ status: 401 });
  },
);
