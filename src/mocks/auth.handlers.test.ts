import { expect, it } from 'vitest';
import { changePassword, getCurrentUser, login, logout, updateNickname } from '../api/auth.api';
import { http } from '../lib/http';
import { demoCredentials } from './authDemo';

const viewer = { username: 'viewer', password: 'viewer-demo' };
const passwords = { currentPassword: viewer.password, newPassword: ' updated ' };

it('only allows the signed-in account to change its own nickname', async () => {
  const user = await login(viewer);
  for (const input of [
    { nickname: ' ' },
    { nickname: '昵称', role: 'admin' },
    { nickname: '昵称', id: 1 },
  ]) {
    await expect(http.patch('/auth/me', input)).rejects.toMatchObject({
      response: { status: 400 },
    });
  }
  const updated = await updateNickname('  新访客  ');
  expect(updated).toEqual({ ...user, nickname: '新访客' });
  expect(await getCurrentUser()).toEqual(updated);
  await logout();
  await expect(updateNickname('昵称')).rejects.toMatchObject({ status: 401 });
});

it('rejects invalid password changes without signing out', async () => {
  const user = await login(viewer);
  for (const input of [
    { ...passwords, newPassword: '   ' },
    { ...passwords, newPassword: viewer.password },
    { ...passwords, currentPassword: 'wrong' },
    { ...passwords, id: 1 },
  ]) {
    await expect(http.post('/auth/change-password', input)).rejects.toMatchObject({
      response: { status: 400 },
    });
  }
  expect(await getCurrentUser()).toEqual(user);
});

it.each([viewer, demoCredentials])(
  'revokes the session and accepts only the new password for $username',
  async (credentials) => {
    const user = await login(credentials);
    const cookie = document.cookie;
    await changePassword({
      currentPassword: credentials.password,
      newPassword: passwords.newPassword,
    });
    expect(document.cookie).not.toContain(cookie);
    document.cookie = cookie + '; Path=/';
    expect(await getCurrentUser()).toBeNull();
    await expect(changePassword(passwords)).rejects.toMatchObject({ status: 401 });
    await expect(login(credentials)).rejects.toMatchObject({ status: 401 });
    expect(
      await login({ username: credentials.username, password: passwords.newPassword }),
    ).toEqual(user);
    await changePassword({ currentPassword: passwords.newPassword, newPassword: 'another' });
    expect(await getCurrentUser()).toBeNull();
  },
);
