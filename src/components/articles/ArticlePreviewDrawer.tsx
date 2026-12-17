import { usePermission } from '../../hooks/usePermission';
import { getArticleRules } from '../../constants/articleStatuses';
import { Alert, Button, Drawer, Flex, Skeleton, Tag, Typography } from 'antd';
import { lazy, Suspense, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import ChannelQueryError from '../channels/ChannelQueryError';
import { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import { getChannelName } from '../../utils/channels';
import { useArticleDetailQuery } from '../../hooks/articles/useArticleQueries';
import styles from '../../pages/articles/ArticlePages.module.css';
import ArticleCoverImage from './ArticleCoverImage';
import ArticleStatusTag from './ArticleStatusTag';

const ArticleMarkdownPreview = lazy(() => import('./ArticleMarkdownPreview'));

interface ArticlePreviewDrawerProps {
  id: number | null; // 当前预览的文章 ID
  listState: { from: string }; // 原来的列表地址
  onClose: () => void; // 关闭抽屉的回调函数
  onAfterClose: () => void; // 抽屉关闭动画结束后执行的函数
}

export default function ArticlePreviewDrawer({
  id,
  listState,
  onClose,
  onAfterClose,
}: ArticlePreviewDrawerProps) {
  // 获取文章详情数据
  const { data, error, isPending, isFetching, refetch } = useArticleDetailQuery(id);
  // 获取频道列表数据
  const channels = useChannelListQuery(id !== null);
  const { can } = usePermission();
  const navigate = useNavigate();

  let content: ReactNode;
  if (id === null) {
    content = null;
  } else if (error?.status === 404) {
    content = <Alert type="warning" title="文章不存在或已删除" />;
  } else if (isPending) {
    content = (
      <div role="status" aria-label="正在加载文章">
        <Skeleton active />
      </div>
    );
  } else {
    content = (
      <Flex vertical gap="middle" style={{ minHeight: '100%' }}>
        {error && (
          <Alert
            type={data ? 'warning' : 'error'}
            title={error.message}
            description={data ? '后台刷新失败，当前显示缓存内容。' : undefined}
            action={
              <Button aria-label="重试" onClick={() => void refetch()} loading={isFetching}>
                重试
              </Button>
            }
          />
        )}
        <ChannelQueryError query={channels} />
        {data && (
          <>
            {!error && isFetching && <span role="status">正在刷新文章…</span>}
            <Typography.Title level={2} style={{ margin: 0, overflowWrap: 'anywhere' }}>
              {data.title}
            </Typography.Title>
            <div>
              <div className={styles.detailMeta}>
                <Tag className={styles.channelTag} color="blue">
                  {getChannelName(channels.data, data.channelId)}
                </Tag>
                <ArticleStatusTag status={data.status} />
                <span>
                  创建于 {new Date(data.createdAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
                <span>
                  更新于 {new Date(data.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
              </div>
              {data.coverUrl && <ArticleCoverImage src={data.coverUrl} />}
              <Suspense fallback={<Skeleton active />}>
                <ArticleMarkdownPreview className={styles.body} content={data.content} />
              </Suspense>
            </div>
            <Flex
              wrap
              justify="flex-end"
              gap="small"
              style={{
                marginBlockStart: 'auto',
                paddingBlockStart: 16,
                borderBlockStart: '1px solid var(--border)',
              }}
            >
              <Button onClick={() => void navigate(`/admin/articles/${id}`, { state: listState })}>
                查看完整详情
              </Button>
              {getArticleRules(data.status).edit && can('article:update') && (
                <Button
                  type="primary"
                  onClick={() => void navigate(`/admin/articles/${id}/edit`, { state: listState })}
                >
                  编辑文章
                </Button>
              )}
            </Flex>
          </>
        )}
      </Flex>
    );
  }

  /* 渲染抽屉组件 */
  return (
    <Drawer
      title="文章预览"
      size="min(640px, 100vw)"
      open={id !== null}
      onClose={onClose}
      afterOpenChange={(open) => {
        if (!open) onAfterClose();
      }}
      closable={{ 'aria-label': '关闭预览' }}
      focusable={{ focusTriggerAfterClose: false }}
      mask={{ closable: true }}
    >
      {content}
    </Drawer>
  );
}
