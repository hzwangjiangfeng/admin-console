import { isRole } from '../constants/permissions';
import { http } from '../lib/http';
import type { User, CreateUserInput, UpdateUserInput } from '../types/users';
import type { userParams } from '../utils/users';
import {
  request,
  isRecord,
  isCount,
  isTimestamp,
  isPositiveInteger,
  invalidResponse,
} from './request';

const endpoint = '/admin/users';
function isUser(data: unknown): data is User {
  return (
    isRecord(data) &&
    isPositiveInteger(data.id) &&
    typeof data.username === 'string' &&
    !!data.username.trim() &&
    typeof data.nickname === 'string' &&
    !!data.nickname.trim() &&
    isRole(data.role) &&
    (data.status === 'active' || data.status === 'disabled') &&
    isTimestamp(data.createdAt) &&
    isTimestamp(data.updatedAt)
  );
}

export function getUsers(params: ReturnType<typeof userParams>, signal?: AbortSignal) {
  return request(
    () => http.get(endpoint, { params, signal }),
    ({ data, status }) => {
      if (
        !isRecord(data) ||
        !isCount(data.total) ||
        !Array.isArray(data.items) ||
        !data.items.every(isUser)
      )
        throw invalidResponse(status);
      return { items: data.items, total: data.total };
    },
  );
}

function readUser({ data, status }: { data: unknown; status: number }) {
  if (!isUser(data)) throw invalidResponse(status);
  return data;
}
function noContent({ status }: { status: number }) {
  if (status !== 204) throw invalidResponse(status);
}
export const createUser = (input: CreateUserInput) =>
  request(() => http.post(endpoint, input), readUser);
export const updateUser = (id: number, input: UpdateUserInput) =>
  request(() => http.patch(endpoint + '/' + id, input), readUser);
export const deleteUser = (id: number) =>
  request(() => http.delete(endpoint + '/' + id), noContent);
export const resetPassword = (id: number, password: string) =>
  request(() => http.post(endpoint + '/' + id + '/reset-password', { password }), noContent);
