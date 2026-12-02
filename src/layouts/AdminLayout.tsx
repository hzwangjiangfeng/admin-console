import { NavLink, Outlet, useMatch } from 'react-router';
import styles from './AdminLayout.module.css';
export default function AdminLayout() {
  const isDashboard = useMatch('/admin/dashboard');
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            A
          </span>
          <div>管理后台</div>
        </div>
        <nav aria-label="后台导航" className={styles.nav}>
          <NavLink className={styles.navLink} to="/admin/dashboard" end>
            数据看板
          </NavLink>
          <NavLink className={styles.navLink} to="/admin/articles">
            文章管理
          </NavLink>
        </nav>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.header}>
          <span>工作空间 / {isDashboard ? '数据看板' : '文章管理'}</span>
        </header>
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
