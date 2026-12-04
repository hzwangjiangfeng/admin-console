import { useState, useSyncExternalStore } from 'react';
import { Tooltip } from 'antd';
import { matchPath, NavLink, Outlet, useLocation } from 'react-router';
import styles from './AdminLayout.module.css';

// 导航菜单配置
const navigation = [
  { to: '/admin/dashboard', label: '数据看板', path: 'M3 3v18h18 M8 16v-4 M13 16V7 M18 16v-6' },
  { to: '/admin/articles', label: '文章管理', path: 'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5' },
];
// 用户偏好存储的 localStorage 键名
const preferenceKey = 'admin-console.sidebar.desktopCollapsed';
// 创建窄屏媒体查询，视口宽度小于等于 760px 时，narrowScreen.matches 为 true，否则为 false
const narrowScreen = window.matchMedia('(max-width: 760px)');
// 订阅媒体查询的结果变化
function subscribe(callback: () => void) {
  // 监听媒体查询的结果变化：当 narrowScreen.matches 的结果发生变化时，浏览器会自动执行 callback
  narrowScreen.addEventListener('change', callback);
  // 返回取消订阅函数：当组件卸载或需要重新订阅时，React 会调用该函数
  return () => narrowScreen.removeEventListener('change', callback);
}

export default function AdminLayout() {
  // 保存桌面端侧边栏是否折叠，并从 localStorage 中读取用户偏好
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    try {
      return localStorage.getItem(preferenceKey) === 'true';
    } catch {
      return false;
    }
  });
  // 切换桌面端侧边栏折叠状态，并保存用户偏好
  function toggleSidebar() {
    setDesktopCollapsed(!desktopCollapsed);
    // 为什么需要 try...catch？浏览器可能会禁止本地存储访问
    try {
      localStorage.setItem(preferenceKey, String(!desktopCollapsed));
    } catch {
      /* empty */
    }
  }

  // 是否为小屏幕
  const isSmallScreen = useSyncExternalStore(subscribe, () => narrowScreen.matches);
  // 侧边栏最终折叠状态：窄屏强制折叠，桌面端尊重用户偏好
  const collapsed = isSmallScreen || desktopCollapsed;

  // 找到当前路由对应的导航菜单项
  const { pathname } = useLocation();
  const currentSection = navigation.find(({ to }) => matchPath({ path: to, end: false }, pathname));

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
          {navigation.map(({ to, label, path }) => {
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
        {/* 顶栏，包含桌面端折叠按钮和当前栏目名称 */}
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
          <span>工作空间{currentSection && ` / ${currentSection.label}`}</span>
        </header>

        {/* 主内容区，显示演示模式提示并渲染当前子路由页面 */}
        <main className={styles.main}>
          {import.meta.env.VITE_DEMO_MODE === 'true' && (
            <p role="status">演示模式：数据仅保存在当前页面内存中，刷新后恢复示例数据。</p>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
