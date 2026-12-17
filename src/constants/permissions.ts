export const roleLabels = {
  admin: '管理员',
  editor: '内容编辑',
  reviewer: '内容审核员',
  viewer: '访客',
};
export type Role = keyof typeof roleLabels;

const read = ['dashboard:view', 'article:view', 'channel:view'] as const;
const edit = [
  'article:create',
  'article:update',
  'article:submit-review',
  'article:withdraw-review',
] as const;
const review = ['article:approve', 'article:reject', 'article:archive'] as const;
const all = [
  ...read,
  ...edit,
  ...review,
  'article:review-history',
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
  editor: [...read, ...edit, 'article:review-history'],
  reviewer: [...read, ...review, 'article:review-history'],
  viewer: read,
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(roleLabels, value);
}

export function isPermission(value: unknown): value is Permission {
  return all.some((permission) => permission === value);
}
