import type { ArticleStatus } from '../types/articles';
/* 该文件供 MSW 模拟后端使用 */

export const roleLabels = {
  admin: '管理员',
  editor: '内容编辑',
  reviewer: '内容审核员',
  viewer: '访客',
};
export type Role = keyof typeof roleLabels;

const read = ['dashboard:view', 'article:view', 'channel:view'] as const;
const edit = ['article:create', 'article:update'] as const;
const review = ['article:publish', 'article:archive'] as const;
const all = [
  ...read,
  ...edit,
  ...review,
  'article:update-published',
  'article:delete',
  'article:export',
  'channel:create',
  'channel:update',
  'channel:toggle',
  'channel:delete',
  'user:view',
  'user:create',
  'user:update',
  'user:assign-role',
  'user:toggle',
  'user:reset-password',
  'user:delete',
] as const;
export type Permission = (typeof all)[number];
export const rolePermissions: Record<Role, readonly Permission[]> = {
  admin: all,
  editor: [...read, ...edit],
  reviewer: [...read, ...review],
  viewer: read,
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(roleLabels, value);
}

export function isPermission(value: unknown): value is Permission {
  return all.some((permission) => permission === value);
}

export function canEditArticle(can: (permission: Permission) => boolean, status: ArticleStatus) {
  return can('article:update') && (status !== 'published' || can('article:update-published'));
}
