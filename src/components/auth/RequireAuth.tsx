import { Alert, Button, Spin } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Fragment, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { sessionOptions } from '../../lib/authSession';
import styles from './auth.module.css';

/* 路由守卫：只有已登录的用户才能访问被包裹的子组件 */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const session = useQuery(sessionOptions);

  // 1. 已登录：直接渲染子组件，允许访问后台页面
  if (session.data?.status === 'authenticated')
    return (
      <Fragment key={session.data.user.id + ':' + session.data.user.role}>{children}</Fragment>
    );

  // 2. 已获取会话数据，但用户未登录、登录已失效或已主动退出
  if (session.data) {
    const { pathname, search, hash, state } = location;
    return (
      <Navigate
        to="/login"
        replace
        state={{
          returnTo:
            session.data.status === 'signed-out'
              ? undefined
              : { path: pathname + search + hash, state },
          expired: session.data.status === 'expired',
        }}
      />
    );
  }

  // 3. 尚未获得会话数据：显示错误提示或加载界面
  return (
    <main className={styles.screen}>
      {session.isError ? (
        <Alert
          type="error"
          showIcon
          title="无法验证登录状态"
          description={session.error.message}
          action={
            <Button
              aria-label="重试"
              loading={session.isFetching}
              onClick={() => void session.refetch()}
            >
              重试
            </Button>
          }
        />
      ) : (
        <div role="status" className={styles.loading}>
          <Spin /> 正在验证登录状态
        </div>
      )}
    </main>
  );
}
