import { Alert, Button, Card, Form, Input } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router';
import { login, type LoginInput } from '../../api/auth.api';
import { isRecord } from '../../api/request';
import styles from '../../components/auth/auth.module.css';
import { ApiError } from '../../lib/apiError';
import { sessionOptions, signIn } from '../../lib/authSession';
import { roleLabels } from '../../constants/permissions';
import { demoRoles } from '../../mocks/authDemo';

// 返回登录后的目标路径以及需要恢复的路由状态
function getReturnTo(state: unknown): { path: string; state?: unknown } {
  const fallback = { path: '/admin/articles' };
  const target = isRecord(state) ? state.returnTo : undefined;
  if (!isRecord(target) || typeof target.path !== 'string' || !target.path.startsWith('/')) {
    return fallback;
  }
  try {
    const url = new URL(target.path, window.location.origin);
    if (url.origin === window.location.origin && /^\/admin(?:\/|$)/.test(url.pathname)) {
      return { path: url.pathname + url.search + url.hash, state: target.state };
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export default function LoginPage() {
  const { state } = useLocation();
  const client = useQueryClient();
  const session = useQuery(sessionOptions);
  const submit = useMutation({
    mutationFn: login,
    onSuccess: (user) => signIn(client, user),
    gcTime: 0,
  });

  // 已登录时执行跳转
  // 场景一：已登录用户访问登录页面
  // 场景二：未登录用户提交表单并成功登录，signIn() 更新会话缓存
  if (session.data?.status === 'authenticated') {
    const target = getReturnTo(state);
    return <Navigate to={target.path} state={target.state} replace />;
  }
  // 只有开发环境开启 Mock，或者开启演示模式，才展示演示账号和密码
  const showDemo =
    (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK === 'true') ||
    import.meta.env.VITE_DEMO_MODE === 'true';

  return (
    <main className={styles.screen}>
      <Card className={styles.card}>
        <h1>登录管理后台</h1>
        {isRecord(state) && state.expired === true && (
          <Alert className={styles.notice} type="warning" title="登录已失效，请重新登录" showIcon />
        )}
        {showDemo && (
          <div className={styles.notice}>
            <p>
              初始演示账号，密码为账号名加 <code>-demo</code>
            </p>
            <div className={styles.accounts}>
              {demoRoles.map((role) => (
                <span key={role}>
                  {roleLabels[role]} <code>{role}</code>
                </span>
              ))}
            </div>
          </div>
        )}
        {submit.error && (
          <Alert
            className={styles.notice}
            type="error"
            title={
              submit.error instanceof ApiError && submit.error.status === 401
                ? '用户名或密码错误'
                : submit.error.message
            }
            showIcon
          />
        )}
        <Form<LoginInput>
          layout="vertical"
          disabled={submit.isPending}
          onFinish={({ username, password }) =>
            submit.mutate({ username: username.trim(), password })
          }
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, whitespace: true, message: '请输入用户名' }]}
          >
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label="登录"
            block
            loading={submit.isPending}
            disabled={session.isPending}
          >
            登录
          </Button>
        </Form>
      </Card>
    </main>
  );
}
