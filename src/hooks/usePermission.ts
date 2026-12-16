import { useQuery } from '@tanstack/react-query';
import type { Permission } from '../constants/permissions';
import { sessionOptions } from '../lib/authSession';

/* 从 TanStack Query 的会话缓存中获取当前登录用户，并提供统一的权限判断方法 */
export function usePermission() {
  const { data } = useQuery({ ...sessionOptions, enabled: false });
  const user = data?.status === 'authenticated' ? data.user : undefined;
  return { user, can: (permission: Permission) => user?.permissions.includes(permission) ?? false };
}
