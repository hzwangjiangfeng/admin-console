import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { login } from '../../api/auth.api';
import { sessionOptions, signIn } from '../../lib/authSession';
import { renderApp } from '../../test/renderApp';
import { server } from '../../test/server';

async function openDialog(user: ReturnType<typeof renderApp>['user'], name: string) {
  await user.click(await screen.findByRole('button', { name: /账号菜单/ }));
  const item = await screen.findByRole('menuitem', { name });
  await waitFor(() => expect(item).toBeVisible());
  await user.click(item);
  return within(await screen.findByRole('dialog'));
}

it('discards nickname drafts and synchronizes the header and user list after saving', async () => {
  const { user } = renderApp('/admin/users');
  await screen.findByText('editor');
  const first = await openDialog(user, '个人信息');
  expect(first.getByRole('textbox')).toHaveAccessibleName('昵称');
  await waitFor(() => expect(first.getByText('admin')).toBeVisible());
  expect(first.getByText('管理员')).toBeVisible();
  await user.type(first.getByLabelText('昵称'), '未保存');
  await user.click(first.getByRole('button', { name: '关闭' }));
  const form = await openDialog(user, '个人信息');
  const nickname = form.getByLabelText('昵称');
  const save = form.getByRole('button', { name: '保存' });
  expect(nickname).toHaveValue('管理员');
  expect(save).toBeDisabled();
  await user.type(nickname, ' ');
  expect(save).toBeDisabled();
  await user.clear(nickname);
  expect(save).toBeDisabled();
  await user.type(nickname, '   ');
  expect(save).toBeDisabled();
  await form.findByText('请输入昵称');
  await user.type(nickname, '管理员');
  expect(save).toBeDisabled();
  await user.clear(nickname);
  await user.type(nickname, '  站点管理员  ');
  expect(save).toBeEnabled();
  await user.click(save);
  await screen.findByRole('button', { name: '账号菜单，站点管理员' });
  await screen.findByText('站点管理员', { selector: 'td' });
});

it('validates both new password fields and allows retry after an incorrect current password', async () => {
  await login({ username: 'viewer', password: 'viewer-demo' });
  const { user } = renderApp('/admin/articles');
  const form = await openDialog(user, '修改密码');
  const current = form.getByLabelText('原密码');
  const next = form.getByLabelText('新密码');
  const confirm = form.getByLabelText('确认新密码');
  const submit = form.getByRole('button', { name: '确认修改' });
  await user.type(current, 'wrong');
  await user.type(next, 'wrong');
  await user.type(confirm, 'updated');
  await user.click(submit);
  await form.findByText('新密码不能与原密码相同');
  await form.findByText('两次输入的新密码不一致');
  await user.clear(next);
  await user.type(next, 'updated');
  await user.click(submit);
  await form.findByText('原密码不正确');
  expect(confirm).toHaveValue('updated');
  await user.clear(current);
  await user.type(current, 'viewer-demo');
  await user.click(submit);
  await screen.findByRole('heading', { name: '登录管理后台' });
  expect(screen.queryByText('登录已失效，请重新登录')).not.toBeInTheDocument();
});

it.each(['个人信息', '修改密码'])(
  'ignores a late %s response after switching accounts',
  async (name) => {
    const viewer = await login({ username: 'viewer', password: 'viewer-demo' });
    const { user, queryClient } = renderApp('/admin/articles');
    const form = await openDialog(user, name);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    if (name === '个人信息') {
      server.use(
        http.patch('*/api/auth/me', async () => {
          await pending;
          return HttpResponse.json({ ...viewer, nickname: '旧昵称' });
        }),
      );
      await user.type(form.getByLabelText('昵称'), '旧昵称');
      await user.click(form.getByRole('button', { name: '保存' }));
    } else {
      server.use(
        http.post('*/api/auth/change-password', async () => {
          await pending;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await user.type(form.getByLabelText('原密码'), 'viewer-demo');
      await user.type(form.getByLabelText('新密码'), 'new');
      await user.type(form.getByLabelText('确认新密码'), 'new');
      await user.click(form.getByRole('button', { name: '确认修改' }));
    }
    await waitFor(() => expect(queryClient.isMutating()).toBe(1));
    const admin = await login({ username: 'admin', password: 'admin-demo' });
    act(() => signIn(queryClient, admin));
    release();
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(queryClient.getQueryData(sessionOptions.queryKey)).toEqual({
      status: 'authenticated',
      user: admin,
    });
  },
);
