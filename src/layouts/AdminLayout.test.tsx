import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '../app/AppProviders';
import { createAppQueryClient } from '../lib/queryClient';
import AdminLayout from './AdminLayout';

function renderLayout() {
  const router = createMemoryRouter([{ path: '/', Component: AdminLayout }]);
  return render(
    <AppProviders queryClient={createAppQueryClient()}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

afterEach(() => vi.restoreAllMocks());

it('starts expanded when the stored preference is invalid', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockReturnValue('unexpected');
  renderLayout();
  expect(screen.getByRole('button', { name: '折叠侧边栏' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});

it('can still toggle when browser storage is unavailable', async () => {
  const blocked = () => {
    throw new DOMException('Storage unavailable', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  const user = userEvent.setup();
  renderLayout();
  await user.click(screen.getByRole('button', { name: '折叠侧边栏' }));
  expect(screen.getByRole('button', { name: '展开侧边栏' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

it('falls back to system for an invalid theme and keeps manual changes when saving fails', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockReturnValue('invalid');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage unavailable', 'SecurityError');
  });
  const user = userEvent.setup();
  renderLayout();
  expect(screen.getByText('跟随系统')).toBeVisible();
  await user.click(screen.getByRole('combobox', { name: '主题模式' }));
  await user.click(await screen.findByText('深色模式'));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
});
