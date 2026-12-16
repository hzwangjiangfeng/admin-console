import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  type TableProps,
} from 'antd';
import { createUser, deleteUser, getUsers, resetPassword, updateUser } from '../../api/users.api';
import { roleLabels, type Role } from '../../constants/permissions';
import { usePermission } from '../../hooks/usePermission';
import { sessionOptions, endSession } from '../../lib/authSession';
import { demoAdminId } from '../../mocks/authDemo';
import type { CreateUserInput, User } from '../../types/users';
import { userParams } from '../../utils/users';
import styles from './UserListPage.module.css';

const roles = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
const statuses = [
  { value: 'active', label: '已启用' },
  { value: 'disabled', label: '已禁用' },
];
const demo =
  (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK === 'true') ||
  import.meta.env.VITE_DEMO_MODE === 'true';
type Dialog =
  | { action: '新建用户' }
  | { action: '编辑用户' | '重置密码' | '启用用户' | '禁用用户' | '删除用户'; target: User };
type Filters = { keyword?: string; role?: Role; status?: User['status'] };

export default function UserListPage() {
  const { message } = App.useApp();
  const { user, can } = usePermission();
  const client = useQueryClient();

  /* 列表查询：按 URL 中的搜索、分页和筛选条件加载 */
  const [search, setSearch] = useSearchParams();
  const params = useMemo(() => userParams(search), [search]);
  const users = useQuery({
    queryKey: ['users', 'list', params],
    queryFn: ({ signal }) => getUsers(params, signal),
  });

  /* URL -> 筛选表单 */
  const [form] = Form.useForm<Filters>();
  // 当 URL 查询参数发生变化时，将最新的查询条件同步到 Ant Design 表单中，保证表单显示的内容与 URL 保持一致
  useEffect(() => {
    form.setFieldsValue({
      keyword: params.keyword ?? '',
      role: params.role,
      status: params.status,
    });
  }, [form, params]);

  /* 筛选表单 -> URL */
  function changeSearch(filters: Filters, page = 1, pageSize = params.pageSize) {
    const next = new URLSearchParams();
    if (filters.keyword?.trim()) next.set('keyword', filters.keyword.trim());
    if (filters.role) next.set('role', filters.role);
    if (filters.status) next.set('status', filters.status);
    if (page !== 1) next.set('page', String(page));
    if (pageSize !== 10) next.set('pageSize', String(pageSize));
    setSearch(next, { flushSync: true });
  }
  // 重置：清空尚未提交的筛选输入，URL 查询参数全部恢复默认值，驱动当前组件按新条件重新渲染
  function resetFilters(pageSize = 10) {
    form.setFieldsValue({ keyword: '', role: undefined, status: undefined });
    changeSearch({}, 1, pageSize);
  }

  /* 弹窗 */
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const target = dialog && 'target' in dialog ? dialog.target : undefined;
  const action = dialog?.action;
  // 执行修改服务端数据的操作
  const save = useMutation({
    gcTime: 0,
    mutationFn: async (values: CreateUserInput) => {
      if (!dialog) return;
      if (dialog.action === '新建用户') return createUser(values);
      const { id } = dialog.target;
      switch (dialog.action) {
        case '编辑用户':
          return updateUser(id, { nickname: values.nickname, role: values.role });
        case '重置密码':
          return resetPassword(id, values.password);
        case '删除用户':
          return deleteUser(id);
        default:
          return updateUser(id, { status: dialog.action === '启用用户' ? 'active' : 'disabled' });
      }
    },
    onSuccess: () => {
      setDialog(null);
      void message.success(action + '成功');
      if (action === '重置密码' && target?.id === user?.id) {
        endSession(client, 'signed-out');
        return;
      }
      if (action === '编辑用户' && target?.id === user?.id)
        void client.invalidateQueries({ queryKey: sessionOptions.queryKey });
      if (action === '新建用户') resetFilters(params.pageSize);
      void client.invalidateQueries({ queryKey: ['users', 'list'] });
    },
  });
  // 打开弹窗
  function open(next: Dialog) {
    save.reset();
    setDialog(next);
  }
  // 通过这些布尔值控制表单字段是否显示
  const create = action === '新建用户';
  const edit = action === '编辑用户';
  const reset = action === '重置密码';

  /* 分页越界修正 */
  if (users.data && params.page > 1 && !users.data.items.length) {
    const next = new URLSearchParams(search);
    next.set('page', String(Math.max(1, Math.ceil(users.data.total / params.pageSize))));
    return <Navigate replace to={{ search: next.toString() }} />;
  }

  /* 定义表格列 */
  const columns: TableProps<User>['columns'] = [
    { title: '用户名', dataIndex: 'username', ellipsis: true },
    { title: '昵称', dataIndex: 'nickname', ellipsis: true },
    { title: '角色', dataIndex: 'role', width: 125, render: (role: Role) => roleLabels[role] },
    {
      title: '状态',
      width: 100,
      render: (_, row) => (
        <Tag color={row.status === 'active' ? 'green' : undefined}>
          {row.status === 'active' ? '已启用' : '已禁用'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 190,
      render: (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false }),
    },
    {
      title: '操作',
      width: 305,
      render: (_, row) => {
        const builtin = demo && row.id === demoAdminId;
        const locked = builtin || row.id === user?.id;
        const toggle = row.status === 'active' ? '禁用' : '启用';
        return (
          <Space size={0}>
            {can('user:update') && (
              <Button
                type="link"
                aria-label={`编辑「${row.username}」`}
                onClick={() => open({ action: '编辑用户', target: row })}
              >
                编辑
              </Button>
            )}
            {can('user:toggle') && !locked && (
              <Button
                type="link"
                aria-label={`${toggle}「${row.username}」`}
                onClick={() => open({ action: `${toggle}用户`, target: row })}
              >
                {toggle}
              </Button>
            )}
            {can('user:reset-password') && !builtin && (
              <Button
                type="link"
                aria-label={`重置「${row.username}」的密码`}
                onClick={() => open({ action: '重置密码', target: row })}
              >
                重置密码
              </Button>
            )}
            {can('user:delete') && !locked && (
              <Button
                type="link"
                danger
                aria-label={`删除「${row.username}」`}
                onClick={() => open({ action: '删除用户', target: row })}
              >
                删除
              </Button>
            )}
          </Space>
        );
      },
    },
  ];

  /* 渲染表格数据 */
  return (
    <section aria-labelledby="users-heading">
      {/* 页面头部：标题和新建用户入口 */}
      <Flex justify="space-between" align="center" gap="middle" wrap className={styles.header}>
        <h1 id="users-heading">用户管理</h1>
        {can('user:create') && can('user:assign-role') && (
          <Button size="large" type="primary" onClick={() => open({ action: '新建用户' })}>
            新建用户
          </Button>
        )}
      </Flex>

      {/* 用户列表：筛选条件、查询反馈和分页结果 */}
      <Card>
        {/* 筛选表单：提交后同步到 URL */}
        <Form<Filters>
          form={form}
          layout="inline"
          onFinish={(values) => changeSearch(values)}
          className={styles.filters}
        >
          <Form.Item label="用户名" name="keyword">
            <Input allowClear placeholder="请输入用户名" />
          </Form.Item>
          <Form.Item label="角色" name="role">
            <Select
              allowClear
              placeholder="全部角色"
              options={roles}
              virtual={false}
              style={{ minWidth: 135 }}
            />
          </Form.Item>
          <Form.Item label="状态" name="status">
            <Select
              allowClear
              placeholder="全部状态"
              options={statuses}
              virtual={false}
              style={{ minWidth: 120 }}
            />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" aria-label="查询">
              查询
            </Button>
            <Button aria-label="重置" onClick={() => resetFilters()}>
              重置
            </Button>
          </Space>
        </Form>

        {/* 查询错误提示 */}
        {users.error && (
          <Alert
            type="error"
            title={users.error.message}
            action={<Button onClick={() => void users.refetch()}>重试</Button>}
          />
        )}

        {/* 结果表格 */}
        <Table<User>
          rowKey="id"
          columns={columns}
          dataSource={users.data?.items}
          loading={users.isFetching}
          scroll={{ x: 1020 }}
          locale={{ emptyText: '没有匹配的用户' }}
          pagination={{
            current: params.page,
            pageSize: params.pageSize,
            total: users.data?.total ?? 0,
            showSizeChanger: true,
            showTotal: (total) => '共 ' + total + ' 位用户',
            onChange: (page, size) =>
              changeSearch(params, size === params.pageSize ? page : 1, size),
          }}
        />
      </Card>

      {/* 用户操作弹窗 */}
      {dialog && (
        <Modal
          open
          title={action}
          okText={action === '删除用户' ? '确认删除' : '确定'}
          cancelText="取消"
          okButtonProps={{
            form: 'user-dialog',
            htmlType: 'submit',
            danger: action === '删除用户' || action === '禁用用户',
            'aria-label': action === '删除用户' ? '确认删除' : '确定',
          }}
          confirmLoading={save.isPending}
          onCancel={() => {
            if (!save.isPending) setDialog(null);
          }}
        >
          {/* 弹窗表单：弹窗底部的确认按钮通过 form 属性关联此表单 */}
          <Form<CreateUserInput>
            id="user-dialog"
            name="user"
            layout="vertical"
            disabled={save.isPending}
            initialValues={edit ? target : { role: 'viewer' }}
            onFinish={(values) => save.mutate(values)}
          >
            {/* 用户名：新建时填写，操作已有账号时只读展示 */}
            {target && (
              <p>
                用户名：<strong>{target.username}</strong>
              </p>
            )}
            {create && (
              <Form.Item
                name="username"
                label="用户名"
                rules={[{ required: true, whitespace: true, message: '请输入用户名' }]}
                extra="创建后不可修改"
              >
                <Input autoComplete="off" />
              </Form.Item>
            )}

            {/* 基本信息：新建和编辑用户共用昵称与角色字段 */}
            {(edit || create) && (
              <>
                <Form.Item
                  name="nickname"
                  label="昵称"
                  rules={[{ required: true, whitespace: true, message: '请输入昵称' }]}
                >
                  <Input />
                </Form.Item>
                <Form.Item name="role" label="角色" rules={[{ required: true }]}>
                  <Select
                    options={roles}
                    virtual={false}
                    disabled={
                      save.isPending ||
                      !can('user:assign-role') ||
                      (!create && (target?.id === user?.id || (demo && target?.id === demoAdminId)))
                    }
                  />
                </Form.Item>
              </>
            )}

            {/* 密码：新建时设置初始密码，重置时设置新密码 */}
            {(create || reset) && (
              <Form.Item
                label={create ? '初始密码' : '新密码'}
                name="password"
                rules={[{ required: true, whitespace: true, message: '请输入密码' }]}
                extra={demo ? '仅用于本地演示，请勿使用真实密码。' : undefined}
              >
                <Input.Password autoComplete="new-password" />
              </Form.Item>
            )}

            {/* 操作确认：说明重置密码、删除或启禁用账号的影响 */}
            {reset && <p>重置后，该用户需要使用新密码重新登录。</p>}
            {action === '删除用户' && <p>确定删除此用户？删除后无法恢复，现有会话将失效。</p>}
            {action === '禁用用户' && <p>确定禁用此用户？现有会话将失效，启用前无法登录。</p>}
            {action === '启用用户' && <p>确定恢复此用户的登录权限？</p>}

            {/* 提交错误提示：保留弹窗，方便修改或重试 */}
            {save.error && <Alert showIcon type="error" title={save.error.message} />}
          </Form>
        </Modal>
      )}
    </section>
  );
}
