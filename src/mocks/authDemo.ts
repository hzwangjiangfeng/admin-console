import { roleLabels, type Role } from '../constants/permissions';

export const demoCredentials = { username: 'admin', password: 'admin-demo' };
export const demoSessionCookie = 'admin-console.demo-session';
export const demoRoles = Object.keys(roleLabels) as Role[];
export const demoAdminId = 1;
