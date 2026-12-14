import { ApiError } from '../lib/apiError';
import { http } from '../lib/http';
import { invalidResponse, isPositiveInteger, isRecord, request } from './request';

export interface AuthUser {
  id: number;
  username: string;
}

export interface LoginInput {
  username: string;
  password: string;
}

function readUser({ data, status }: { data: unknown; status: number }): AuthUser {
  if (
    !isRecord(data) ||
    !isPositiveInteger(data.id) ||
    typeof data.username !== 'string' ||
    !data.username.trim()
  ) {
    throw invalidResponse(status);
  }
  return { id: data.id, username: data.username };
}

export const login = (input: LoginInput) =>
  request(() => http.post('/auth/login', input), readUser);

export async function getCurrentUser(signal?: AbortSignal) {
  try {
    return await request(() => http.get('/auth/me', { signal }), readUser);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logout() {
  await request(
    () => http.post('/auth/logout', undefined, { validateStatus: (s) => s === 204 || s === 401 }),
    () => undefined,
  );
}
