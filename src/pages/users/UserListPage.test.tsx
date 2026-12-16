import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { login } from '../../api/auth.api';
import { createUser } from '../../api/users.api';
import { renderApp } from '../../test/renderApp';

it('lets another administrator manage admin while keeping self-protection', async () => {
  const credentials = { username: 'second', password: 'second-demo' };
  await createUser({ ...credentials, nickname: '第二管理员', role: 'admin' });
  await login(credentials);
  const { user } = renderApp('/admin/users');

  await screen.findByLabelText('重置「admin」的密码');
  expect(screen.getByLabelText('禁用「admin」')).toBeEnabled();
  expect(screen.getByLabelText('删除「admin」')).toBeEnabled();
  expect(screen.queryByLabelText('禁用「second」')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('删除「second」')).not.toBeInTheDocument();

  await user.click(screen.getByLabelText('编辑「admin」'));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByRole('combobox')).toBeEnabled();
  await user.click(dialog.getByRole('button', { name: '关闭' }));
  await user.click(screen.getByLabelText('编辑「second」'));
  expect(within(await screen.findByRole('dialog')).getByRole('combobox')).toBeDisabled();
});
