import { useState, useSyncExternalStore } from 'react';
import { App, Button, Select, Tooltip } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usePermission } from '../hooks/usePermission';
import ForbiddenPage from '../pages/ForbiddenPage';
import { NavLink, Outlet, useMatches } from 'react-router';
import { logout } from '../api/auth.api';
import AdminBreadcrumb, { type AdminBreadcrumbHandle } from '../components/AdminBreadcrumb';
import { useTheme, type ThemeMode } from '../hooks/useTheme';
import { endSession, sessionOptions } from '../lib/authSession';
import { PreferenceStorage } from '../lib/PreferenceStorage';
import styles from './AdminLayout.module.css';

// 导航菜单配置
const navigation = [
  {
    to: '/admin/dashboard',
    permission: 'dashboard:view',
    label: '数据看板',
    path: 'M3 3v18h18 M8 16v-4 M13 16V7 M18 16v-6',
  },
  {
    to: '/admin/articles',
    permission: 'article:view',
    label: '文章管理',
    path: 'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5',
  },
  {
    to: '/admin/channels',
    permission: 'channel:view',
    label: '频道管理',
    path: 'M4 5h6l2 3h8v11H4z M8 12h8 M8 15h5',
  },
  {
    to: '/admin/users',
    permission: 'user:view',
    label: '用户管理',
    path: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 3a4 4 0 0 1 0 8 M17 14a5 5 0 0 1 5 5v2',
  },
] as const;

// 监听屏幕宽度：视口宽度小于等于 760px 时，narrowScreen.matches 为 true，否则为 false
const narrowScreen = window.matchMedia('(max-width: 760px)');
// 订阅窄屏媒体查询的结果变化
function subscribe(callback: () => void) {
  // 监听窄屏媒体查询的结果变化：当 narrowScreen.matches 的结果发生变化时，浏览器会自动执行 callback
  narrowScreen.addEventListener('change', callback);
  // 返回取消订阅函数：当组件卸载或需要重新订阅时，React 会调用该函数
  return () => narrowScreen.removeEventListener('change', callback);
}

export default function AdminLayout() {
  const { user, can } = usePermission();
  // 获取当前 URL 匹配的所有路由，取最后一个（最深层匹配路由）的 handle 配置
  const handle = useMatches().at(-1)?.handle as AdminBreadcrumbHandle | undefined;

  // 退出登录
  const client = useQueryClient();
  const { message } = App.useApp();
  const signOut = useMutation({
    mutationFn: logout,
    onMutate: () => client.getQueryData(sessionOptions.queryKey),
    onSuccess: (_data, _input, previousSession) => {
      if (client.getQueryData(sessionOptions.queryKey) === previousSession) {
        endSession(client, 'signed-out');
      }
    },
    onError: (error) => void message.error(error.message),
    retry: false,
  });

  // 读取共享的主题状态
  const { mode, selectMode } = useTheme();

  // 桌面端侧边栏是否折叠：从 localStorage 中读取用户偏好
  const [desktopCollapsed, setDesktopCollapsed] = useState(
    () => PreferenceStorage.desktopCollapsed.read() === 'true',
  );
  // 切换桌面端侧边栏折叠状态，并保存用户偏好
  function toggleSidebar() {
    const next = !desktopCollapsed;
    setDesktopCollapsed(next);
    PreferenceStorage.desktopCollapsed.write(String(next));
  }
  // 是否为窄屏：通过 useSyncExternalStore 订阅窄屏媒体查询的结果变化
  const isSmallScreen = useSyncExternalStore(subscribe, () => narrowScreen.matches);
  // 侧边栏最终折叠状态：窄屏强制折叠，桌面端尊重用户偏好
  const collapsed = isSmallScreen || desktopCollapsed;

  /* 渲染组件数据 */
  return (
    <div className={styles.shell}>
      {/* 侧边栏 */}
      <aside id="admin-sidebar" className={styles.sidebar} data-collapsed={collapsed}>
        {/* 品牌标识，展开时显示后台名称 */}
        <div className={styles.brand}>
          <svg className={styles.mark} viewBox="0 0 36 36" aria-hidden="true">
            <rect x="8" y="11" width="15" height="18" rx="3" fill="#bfdbfe" />
            <rect x="13" y="7" width="15" height="18" rx="3" fill="white" />
            <path d="M17 13 H24 M17 17 H22" fill="none" />
          </svg>
          {!collapsed && <span>管理后台</span>}
        </div>

        {/* 导航菜单，折叠时通过悬停或聚焦图标查看菜单名称 */}
        <nav aria-label="后台导航" className={styles.nav}>
          {navigation
            .filter((item) => can(item.permission))
            .map(({ to, label, path }) => {
              const link = (
                <NavLink key={to} className={styles.navLink} to={to} aria-label={label}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={path} />
                  </svg>
                  {!collapsed && <span>{label}</span>}
                </NavLink>
              );
              if (!collapsed) return link;
              return (
                <Tooltip key={to} placement="right" title={label} trigger={['hover', 'focus']}>
                  {link}
                </Tooltip>
              );
            })}
        </nav>
      </aside>

      {/* 工作区 */}
      <div className={styles.workspace}>
        {/* 顶栏，包含桌面端折叠按钮、面包屑和主题切换 */}
        <header className={styles.header}>
          {!isSmallScreen && (
            <button
              type="button"
              className={styles.toggle}
              aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
              aria-expanded={!collapsed}
              aria-controls="admin-sidebar"
              onClick={toggleSidebar}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="M8 4v16" />
                <path d={collapsed ? 'm13 9 3 3-3 3' : 'm16 9-3 3 3 3'} />
              </svg>
            </button>
          )}
          <AdminBreadcrumb className={styles.breadcrumb} />
          <Select<ThemeMode>
            id="admin-theme-mode"
            className={styles.themeSelect}
            aria-label="主题模式"
            value={mode}
            onChange={selectMode}
            options={[
              { value: 'system', label: '跟随系统' },
              { value: 'light', label: '浅色模式' },
              { value: 'dark', label: '深色模式' },
            ]}
          />
          {user && (
            <div className={styles.account}>
              <span className={styles.username} title={user.nickname}>
                {user.username}
              </span>
              <Button size="small" onClick={() => signOut.mutate()} loading={signOut.isPending}>
                退出登录
              </Button>
            </div>
          )}
        </header>

        {/* 主内容区，显示演示模式提示并渲染当前子路由页面 */}
        <main className={styles.main}>
          {import.meta.env.VITE_DEMO_MODE === 'true' && (
            <p role="status">演示模式：数据保存在当前浏览器中。</p>
          )}
          {/* 如果当前路由配置了 handle，但用户不具备该路由所需的访问权限，则渲染 403 禁止访问页面 */}
          {handle && !can(handle.permission) ? <ForbiddenPage /> : <Outlet />}
        </main>
      </div>
    </div>
  );
}
