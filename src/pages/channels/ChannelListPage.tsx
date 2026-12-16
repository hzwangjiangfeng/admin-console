import { usePermission } from '../../hooks/usePermission';
import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, App, Button, Card, Flex, Input, Modal, Space, Table, Tag } from 'antd';
import type { TableProps } from 'antd';
import ChannelFormModal from '../../components/channels/ChannelFormModal';
import ChannelQueryError from '../../components/channels/ChannelQueryError';
import {
  useCreateChannelMutation,
  useDeleteChannelMutation,
  useUpdateChannelMutation,
} from '../../hooks/channels/useChannelMutations';
import { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import type { ChannelListItem } from '../../types/channels';
import styles from './ChannelListPage.module.css';

export default function ChannelListPage() {
  const { can } = usePermission();
  const { message } = App.useApp();

  /* 搜索频道列表 */
  const channels = useChannelListQuery();
  const [keyword, setKeyword] = useState('');
  const search = keyword.trim().toLowerCase();
  const rows = (channels.data ?? []).filter(({ name }) => name.toLowerCase().includes(search));

  /* 新建/编辑频道 */
  const create = useCreateChannelMutation();
  const update = useUpdateChannelMutation();
  // 正在编辑的频道：null 表示没有正在编辑的频道，'new' 表示正在创建新频道，ChannelListItem 表示正在编辑的已有频道
  // 弹窗的打开与关闭由 editing 的值决定：null 表示关闭，'new' 或 ChannelListItem 表示打开
  const [editing, setEditing] = useState<ChannelListItem | 'new' | null>(null);
  // 打开编辑器：新建频道或编辑已有频道
  function openEditor(channel: ChannelListItem | 'new') {
    create.reset();
    update.reset();
    setEditing(channel);
  }
  // 保存新建或编辑的频道
  async function save(name: string) {
    if (editing === null || isWriting) return;
    try {
      if (editing === 'new') await create.mutateAsync(name);
      else await update.mutateAsync({ id: editing.id, input: { name } });
    } catch {
      return;
    }
    void message.success(editing === 'new' ? '频道已创建' : '频道名称已更新');
    setEditing(null);
  }

  /* 启用/禁用频道 */
  async function toggle(channel: ChannelListItem) {
    try {
      await update.mutateAsync({ id: channel.id, input: { enabled: !channel.enabled } });
      void message.success(channel.enabled ? '频道已禁用' : '频道已启用');
    } catch (error) {
      void message.error(error instanceof Error ? error.message : '频道状态更新失败');
    }
  }

  /* 删除频道 */
  const deletion = useDeleteChannelMutation();
  // 正在删除的频道：null 表示没有正在删除的频道，ChannelListItem 表示正在删除的频道
  // 弹窗的打开与关闭由 deleting 的值决定：null 表示关闭，ChannelListItem 表示打开
  const [deleting, setDeleting] = useState<ChannelListItem | null>(null);
  // 删除指定的频道
  async function remove() {
    if (!deleting || isWriting) return;
    try {
      await deletion.mutateAsync(deleting.id);
    } catch {
      return;
    }
    setDeleting(null);
    void message.success('频道已删除');
  }

  // 派生状态
  const isWriting = create.isPending || update.isPending || deletion.isPending;
  const actionsDisabled = isWriting || channels.isFetching;

  /* 定义表格列 */
  const columns: TableProps<ChannelListItem>['columns'] = [
    { title: '频道名称', dataIndex: 'name' },
    {
      title: '文章数',
      dataIndex: 'articleCount',
      width: 90,
      render: (count: number, { id, name }) => (
        <Link
          to={`/admin/articles?channelId=${id}`}
          aria-label={`查看「${name}」的 ${count} 篇文章`}
        >
          {count}
        </Link>
      ),
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      width: 85,
      render: (enabled: boolean) => (
        <Tag color={enabled ? 'green' : undefined}>{enabled ? '启用' : '禁用'}</Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 190,
      render: (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false }),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 190,
      render: (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false }),
    },
    {
      title: '操作',
      key: 'actions',
      hidden: !can('channel:update') && !can('channel:toggle') && !can('channel:delete'),
      width: 220,
      render: (_, channel) => {
        const toggleLabel = channel.enabled ? '禁用' : '启用';
        const inUse = channel.articleCount > 0;
        const deleteHint = inUse ? '频道仍有关联文章，无法删除' : undefined;
        return (
          <Space size="small">
            {can('channel:update') && (
              <Button
                type="link"
                aria-label={`编辑「${channel.name}」`}
                disabled={actionsDisabled}
                onClick={() => openEditor(channel)}
              >
                编辑
              </Button>
            )}
            {can('channel:toggle') && (
              <Button
                type="link"
                aria-label={`${toggleLabel}「${channel.name}」`}
                disabled={actionsDisabled}
                onClick={() => void toggle(channel)}
              >
                {toggleLabel}
              </Button>
            )}
            {can('channel:delete') && (
              <span title={deleteHint}>
                <Button
                  type="link"
                  danger
                  aria-label={`删除「${channel.name}」`}
                  aria-description={deleteHint}
                  disabled={inUse || actionsDisabled}
                  onClick={() => {
                    deletion.reset();
                    setDeleting(channel);
                  }}
                >
                  删除
                </Button>
              </span>
            )}
          </Space>
        );
      },
    },
  ];

  /* 渲染组件数据 */
  return (
    <section aria-labelledby="channel-list-heading">
      <Flex className={styles.header} justify="space-between" align="center" gap="middle" wrap>
        <h1 id="channel-list-heading">频道管理</h1>
        {can('channel:create') && (
          <Button
            type="primary"
            size="large"
            disabled={actionsDisabled || !channels.data}
            onClick={() => openEditor('new')}
          >
            新建频道
          </Button>
        )}
      </Flex>
      <ChannelQueryError query={channels} className={styles.notice} />
      <Card>
        <Input
          className={styles.search}
          aria-label="搜索频道"
          placeholder="请输入频道名称"
          allowClear
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={channels.isPending}
          pagination={false}
          scroll={{ x: 940 }}
          locale={{ emptyText: search ? '没有匹配的频道' : '暂无频道' }}
        />
      </Card>
      {editing !== null && (
        <ChannelFormModal
          initialName={editing === 'new' ? undefined : editing.name}
          error={(editing === 'new' ? create.error : update.error)?.message}
          isSubmitting={isWriting}
          onSubmit={save}
          onCancel={() => {
            if (!isWriting) setEditing(null);
          }}
        />
      )}
      <Modal
        open={deleting !== null}
        title="删除频道"
        okText="确认删除"
        cancelText="取消"
        okButtonProps={{ danger: true, 'aria-label': '确认删除' }}
        cancelButtonProps={{ disabled: deletion.isPending, 'aria-label': '取消' }}
        confirmLoading={deletion.isPending}
        onOk={() => void remove()}
        onCancel={() => {
          if (!isWriting) setDeleting(null);
        }}
      >
        <p>确认删除「{deleting?.name}」？</p>
        {deletion.error && <Alert type="error" title={deletion.error.message} />}
      </Modal>
    </section>
  );
}
