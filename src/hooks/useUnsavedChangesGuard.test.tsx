import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { createMemoryRouter, useNavigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { expect, it } from 'vitest';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';

it('resets a blocked navigation when saving ends before the next render', async () => {
  let finishLoading!: () => void;
  const loadingSavedPage = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });

  function Editor() {
    const { setDirty, setSaving, leaveDialog } = useUnsavedChangesGuard(false);
    const navigate = useNavigate();

    return (
      <>
        <button
          onClick={() => {
            setSaving(true);
            void navigate('/other');
            setSaving(false);
            setDirty(false);
            void navigate('/saved', { replace: true });
          }}
        >
          模拟保存完成与导航同时发生
        </button>
        {leaveDialog}
      </>
    );
  }

  const router = createMemoryRouter(
    [
      { path: '/edit', Component: Editor },
      { path: '/other', element: <p>其他页面</p> },
      { path: '/saved', element: <p>已保存</p>, loader: () => loadingSavedPage },
    ],
    { initialEntries: ['/edit'] },
  );
  render(
    <App>
      <RouterProvider router={router} />
    </App>,
  );

  await userEvent.setup().click(screen.getByRole('button', { name: '模拟保存完成与导航同时发生' }));
  const blocked = [...router.state.blockers.values()].some(
    (blocker) => blocker.state === 'blocked',
  );
  expect(screen.queryByText('正在保存，请稍候')).not.toBeInTheDocument();
  expect(router.state.navigation.location?.pathname).toBe('/saved');
  finishLoading();
  expect(await screen.findByText('已保存')).toBeVisible();
  expect(blocked).toBe(false);
});
