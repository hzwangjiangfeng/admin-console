import { isPermission, isRole, type Permission } from '../constants/permissions';
import type { User } from '../types/users';
import { ApiError } from '../lib/apiError';
import { http } from '../lib/http';
import { invalidResponse, isPositiveInteger, isRecord, request } from './request';

export interface AuthUser extends Pick<User, 'id' | 'username' | 'nickname' | 'role'> {
  permissions: readonly Permission[];
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

function readUser({ data, status }: { data: unknown; status: number }): AuthUser {
  if (
    !isRecord(data) ||
    !isPositiveInteger(data.id) ||
    typeof data.username !== 'string' ||
    !data.username.trim() ||
    typeof data.nickname !== 'string' ||
    !data.nickname.trim() ||
    !isRole(data.role) ||
    !Array.isArray(data.permissions) ||
    !data.permissions.every(isPermission)
  ) {
    throw invalidResponse(status);
  }
  return {
    id: data.id,
    username: data.username,
    nickname: data.nickname,
    role: data.role,
    permissions: data.permissions,
  };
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

export const updateNickname = (nickname: string) =>
  request(() => http.patch('/auth/me', { nickname }), readUser);

export function changePassword(input: ChangePasswordInput) {
  return request(
    () => http.post('/auth/change-password', input),
    ({ status }) => {
      if (status !== 204) throw invalidResponse(status);
    },
  );
}

export async function logout() {
  await request(
    () => http.post('/auth/logout', undefined, { validateStatus: (s) => s === 204 || s === 401 }),
    () => undefined,
  );
}
