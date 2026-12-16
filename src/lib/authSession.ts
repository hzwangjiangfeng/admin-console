import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { isAxiosError, type InternalAxiosRequestConfig } from 'axios';
import { getCurrentUser, type AuthUser } from '../api/auth.api';
import { http } from './http';

type Session =
  { status: 'authenticated'; user: AuthUser } | { status: 'anonymous' | 'expired' | 'signed-out' };

export const sessionOptions = queryOptions({
  queryKey: ['auth', 'me'] as const,
  refetchOnWindowFocus: 'always',
  queryFn: async ({ signal, client, queryKey }): Promise<Session> => {
    const user = await getCurrentUser(signal);
    const previous = client.getQueryData<Session>(queryKey);
    if (
      previous?.status === 'authenticated' &&
      user &&
      (previous.user.id !== user.id || previous.user.role !== user.role)
    )
      clearBusinessData(client);
    return user ? { status: 'authenticated', user } : { status: 'anonymous' };
  },
  retry: false,
});

export function signIn(client: QueryClient, user: AuthUser) {
  // 取消正在进行的会话查询，避免旧查询结果覆盖新的登录状态
  void client.cancelQueries({ queryKey: sessionOptions.queryKey });
  // 直接更新会话缓存，将用户状态设置为 authenticated
  client.setQueryData(sessionOptions.queryKey, (): Session => ({ status: 'authenticated', user }));
}

export function endSession(client: QueryClient, status: 'expired' | 'signed-out') {
  void client.cancelQueries();
  client.setQueryData(sessionOptions.queryKey, { status });
  clearBusinessData(client);
}

function clearBusinessData(client: QueryClient) {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
  client.getMutationCache().clear();
}

export function captureSessionExpiry(client: QueryClient) {
  const session = client.getQueryData(sessionOptions.queryKey);
  return () => {
    // A response from an old session must not sign out a newly signed-in user.
    if (
      session?.status === 'authenticated' &&
      client.getQueryData(sessionOptions.queryKey) === session
    ) {
      endSession(client, 'expired');
    }
  };
}

export function watchSession(client: QueryClient) {
  const pending = new WeakMap<InternalAxiosRequestConfig, () => void>();
  const request = http.interceptors.request.use(
    (config) => {
      pending.set(config, captureSessionExpiry(client));
      return config;
    },
    undefined,
    {
      synchronous: true,
      runWhen: ({ url }) =>
        url === '/auth/me' ||
        url === '/auth/change-password' ||
        url?.startsWith('/admin/') === true,
    },
  );
  const response = http.interceptors.response.use(undefined, (error: unknown) => {
    if (isAxiosError(error) && error.config && error.response?.status === 401) {
      pending.get(error.config)?.();
    }
    if (
      isAxiosError(error) &&
      error.response?.status === 403 &&
      error.config?.url?.startsWith('/admin/')
    ) {
      void client.invalidateQueries({ queryKey: sessionOptions.queryKey });
    }
    throw error;
  });
  return () => {
    http.interceptors.request.eject(request);
    http.interceptors.response.eject(response);
  };
}
