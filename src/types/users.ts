import type { Role } from '../constants/permissions';

export interface User {
  id: number;
  username: string;
  nickname: string;
  role: Role;
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export type CreateUserInput = Pick<User, 'username' | 'nickname' | 'role'> & { password: string };
export type UpdateUserInput = Partial<Pick<User, 'nickname' | 'role' | 'status'>>;
