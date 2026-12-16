import type { User } from '../../types/users';
import { roleLabels } from '../../constants/permissions';
import { demoRoles } from '../authDemo';

export interface Account {
  user: User;
  passwordHash: string | null;
  sessionId: string | null;
}

export function createUserStore() {
  const now = new Date().toISOString();
  const accounts: Account[] = demoRoles.map((role, i) => ({
    user: {
      id: i + 1,
      username: role,
      nickname: roleLabels[role],
      role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    passwordHash: null,
    sessionId: null,
  }));
  return { accounts, nextId: accounts.length + 1 };
}

export const userStore = createUserStore();

// 仅供本地演示。预设账号使用公开的演示密码，新增或重置的密码不以明文写入 IndexedDB。
export async function hashPassword(password: string, username: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode('admin-console:' + username),
      iterations: 600000,
    },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
