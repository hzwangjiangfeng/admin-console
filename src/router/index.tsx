import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import App from '../App';
import type { AdminBreadcrumbHandle } from '../components/AdminBreadcrumb';
import RequireAuth from '../components/auth/RequireAuth';
import AdminLayout from '../layouts/AdminLayout';
import { getArticleCreateTitle } from '../utils/articles/navigation';

function RedirectToArticleList() {
  return <Navigate to="/admin/articles" replace />;
}

export const routes: RouteObject[] = [
  {
    Component: App,
    children: [
      { path: '/', Component: RedirectToArticleList },
      {
        path: '/login',
        lazy: async () => ({ Component: (await import('../pages/auth/LoginPage')).default }),
      },
      {
        path: '/admin',
        // 组件包裹式路由守卫：将 AdminLayout 作为 children 参数传递给 RequireAuth。只需要在父路由设置一次认证守卫，就可以保护所有后台子路由，无需在每个页面重复判断登录状态
        element: (
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, Component: RedirectToArticleList },
          {
            path: 'dashboard',
            // satisfies 是 TypeScript 的类型检查运算符，用于检查这个对象是否符合 AdminBreadcrumbHandle 的类型要求
            handle: {
              permission: 'dashboard:view',
              breadcrumb: '数据看板',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/dashboard/DashboardPage')).default,
            }),
          },
          {
            path: 'channels',
            handle: {
              permission: 'channel:view',
              breadcrumb: '频道管理',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/channels/ChannelListPage')).default,
            }),
          },
          {
            path: 'users',
            handle: {
              permission: 'user:view',
              breadcrumb: '用户管理',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/users/UserListPage')).default,
            }),
          },
          {
            path: 'articles',
            handle: {
              permission: 'article:view',
              breadcrumb: '文章管理',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/articles/ArticleListPage')).default,
            }),
          },
          {
            path: 'articles/:id/edit',
            handle: {
              permission: 'article:update',
              section: 'articles',
              breadcrumb: '编辑文章',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/articles/ArticleEditPage')).default,
            }),
          },
          {
            path: 'articles/new',
            handle: {
              permission: 'article:create',
              section: 'articles',
              breadcrumb: (search) => getArticleCreateTitle(search.has('copyFrom')),
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/articles/ArticleCreatePage')).default,
            }),
          },
          {
            path: 'articles/:id',
            handle: {
              permission: 'article:view',
              section: 'articles',
              breadcrumb: '文章详情',
            } satisfies AdminBreadcrumbHandle,
            lazy: async () => ({
              Component: (await import('../pages/articles/ArticleDetailPage')).default,
            }),
          },
        ],
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('../pages/NotFoundPage')).default }),
      },
    ],
  },
];
export function createAppRouter() {
  return createBrowserRouter(routes);
}
