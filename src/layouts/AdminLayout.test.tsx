import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import AdminLayout from './AdminLayout';

function renderLayout() {
  return render(
    <MemoryRouter>
      <AdminLayout />
    </MemoryRouter>,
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
