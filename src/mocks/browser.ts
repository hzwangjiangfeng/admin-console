import { focusManager } from '@tanstack/react-query';
import { setupWorker } from 'msw/browser';
import { authHandlers } from './auth.handlers';
import { handlers } from './handlers';

const worker = setupWorker(...authHandlers, ...handlers);

function reactivateMockClient(activeWorker: ServiceWorker) {
  return new Promise<void>((resolve) => {
    const listeners = new AbortController();
    const finish = () => {
      listeners.abort();
      resolve();
    };
    const options = { signal: listeners.signal };

    // 浏览器回收 Worker 后会丢失活跃客户端。使用生成的 MSW Worker 协议恢复当前标签页。
    navigator.serviceWorker.addEventListener(
      'message',
      (event) => {
        if (event.source === activeWorker && event.data?.type === 'MOCKING_ENABLED') finish();
      },
      options,
    );
    // 等不到确认时继续查询，让现有错误提示和重试入口处理失败。
    AbortSignal.timeout(1000).addEventListener('abort', finish, options);

    try {
      activeWorker.postMessage('MOCK_ACTIVATE');
    } catch {
      finish();
    }
  });
}

export async function startMocking() {
  const registration = await worker.start({ onUnhandledRequest: 'bypass' });
  if (!registration) return;

  focusManager.setEventListener((onFocus) => {
    const onVisibilityChange = async () => {
      const controller = navigator.serviceWorker.controller;
      if (
        document.visibilityState === 'visible' &&
        controller &&
        controller.scriptURL === registration.active?.scriptURL
      ) {
        await reactivateMockClient(controller);
      }
      onFocus();
    };

    window.addEventListener('visibilitychange', onVisibilityChange);
    return () => window.removeEventListener('visibilitychange', onVisibilityChange);
  });
}
