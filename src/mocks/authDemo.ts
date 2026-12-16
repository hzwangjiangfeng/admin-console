import { roleLabels, type Role } from '../constants/permissions';

export const demoCredentials = { username: 'admin', password: 'admin-demo' };
export const demoSessionCookie = 'admin-console.demo-session';
export const demoRoles = Object.keys(roleLabels) as Role[];

// Playwright 也会在没有 Vite 环境变量的 Node 中导入演示账号。
export const isDemo =
  (import.meta.env?.DEV && import.meta.env.VITE_ENABLE_MOCK === 'true') ||
  import.meta.env?.VITE_DEMO_MODE === 'true';
