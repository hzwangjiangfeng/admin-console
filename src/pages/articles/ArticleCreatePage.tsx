import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { App, Alert, Button, Card, Skeleton } from 'antd';
import { useSessionActive } from '../../hooks/useSessionActive';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import ArticleForm from '../../components/articles/ArticleForm';
import ChannelQueryError from '../../components/channels/ChannelQueryError';
import { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import { useCreateArticleMutation } from '../../hooks/articles/useArticleMutations';
import { useArticleDetailQuery } from '../../hooks/articles/useArticleQueries';
import { parseArticleId } from '../../utils/articles/listParams';
import { getArticleCreateTitle, getArticleListReturnTo } from '../../utils/articles/navigation';
import { ARTICLE_FIELD_LIMITS } from '../../utils/articles/validation';
import type { ArticleFormValues } from '../../types/articles';
import styles from './ArticlePages.module.css';

// 生成复制文章的标题：在原文章标题后加上“（副本）”，并保证不超过最大长度
function getCopyTitle(title: string) {
  const suffix = '（副本）';
  const limit = ARTICLE_FIELD_LIMITS.title - suffix.length;
  let prefix = '';
  for (const character of title.trim()) {
    if (prefix.length + character.length > limit) break;
    prefix += character;
  }
  return prefix + suffix;
}

export default function ArticleCreatePage() {
  const [search] = useSearchParams();
  // sourceId 缺省是 undefined，无效是 null，有效是文章 ID
  const sourceId = search.has('copyFrom') ? parseArticleId(search.get('copyFrom')) : undefined;
  return <ArticleCreateSession key={String(sourceId)} sourceId={sourceId} />;
}

function ArticleCreateSession({ sourceId }: { sourceId: number | null | undefined }) {
  // 获取文章详情数据
  const detail = useArticleDetailQuery(sourceId ?? null);
  // 获取频道列表数据
  const channels = useChannelListQuery(sourceId !== null);
  // 是否复制模式
  const isCopy = sourceId !== undefined;
  // 初始化表单数据
  const [initialValues, setInitialValues] = useState<Partial<ArticleFormValues> | null>(
    // 普通新增可以直接展示空表单，但复制模式需要等待原文章数据，这里的 null 表示表单尚未完成初始化
    isCopy ? null : { title: '', content: '', coverUrl: null },
  );
  // 表单仅初始化一次：
  // 1. 首次渲染时，如果已有新鲜缓存且没有正在刷新，条件直接满足，调用 setInitialValues()，React 重新渲染并显示 ArticleForm
  // 2. 如果没有缓存，或已有旧缓存但后台正在刷新，则先显示 Skeleton，等待查询成功且结束后，由 TanStack Query 触发重新渲染，再初始化表单
  // 3. 后续即使后台再次刷新，由于 initialValues 已不为 null，也不会重新初始化，避免覆盖用户正在编辑的内容
  if (
    initialValues === null &&
    detail.isSuccess &&
    detail.fetchStatus === 'idle' &&
    channels.isSuccess &&
    channels.fetchStatus === 'idle'
  ) {
    const { title, channelId, content, coverUrl } = detail.data;
    // 查找原文章所属的频道
    const channel = channels.data.find(({ id }) => id === channelId);
    setInitialValues({
      title: getCopyTitle(title),
      channelId: channel?.enabled ? channelId : undefined, // 如果原频道已被禁用，则不预选频道
      content,
      coverUrl,
    });
  }

  // 创建文章的异步操作
  const mutation = useCreateArticleMutation();
  const { setDirty, leaveDialog } = useUnsavedChangesGuard();

  const navigate = useNavigate();
  const location = useLocation();
  const back = () => navigate(getArticleListReturnTo(location.state));
  const isSessionActive = useSessionActive();
  const { notification } = App.useApp();

  return (
    <section>
      {/* 页面头部：新增或复制文章的标题和简介 */}
      <div className={styles.pageHeader}>
        <div>
          <div className={styles.eyebrow}>{isCopy ? 'COPY ARTICLE' : 'CREATE ARTICLE'}</div>
          <h1>{getArticleCreateTitle(isCopy)}</h1>
          <p className={styles.subtitle}>
            {isCopy ? '基于已有文章创建草稿。' : '将新的想法整理成文章。'}
          </p>
        </div>
        {!initialValues && <Button onClick={back}>返回列表</Button>}
      </div>

      {sourceId === null && <Alert className={styles.notice} type="error" title="无效的复制来源" />}
      {!initialValues && detail.isError && (
        <Alert
          className={styles.notice}
          type="error"
          title={detail.error.status === 404 ? '来源文章不存在' : detail.error.message}
          action={
            detail.error.status !== 404 && (
              <Button
                aria-label="重试"
                loading={detail.isFetching}
                onClick={() => void detail.refetch()}
              >
                重试
              </Button>
            )
          }
        />
      )}

      {sourceId !== null && <ChannelQueryError query={channels} className={styles.notice} />}

      {/* 提交错误提示：新增失败时显示原因 */}
      {mutation.isError && (
        <Alert className={styles.notice} type="error" title={mutation.error.message} />
      )}

      {/* 表单卡片：使用 ArticleForm 填写文章，支持提交或取消 */}
      {(initialValues ||
        (typeof sourceId === 'number' && !detail.isError && !channels.isError)) && (
        <Card className={`${styles.panel} ${styles.formCard}`}>
          {initialValues ? (
            <ArticleForm
              initialValues={initialValues}
              channels={channels.data}
              isSubmitting={mutation.isPending}
              fieldErrors={mutation.error?.fieldErrors}
              onDirtyChange={setDirty} // 用户修改表单时，ArticleForm 会比较当前值与初始值，然后调用 setDirty
              onCancel={back}
              onSubmit={async (values) => {
                let article;
                try {
                  article = await mutation.mutateAsync(values);
                } catch {
                  return;
                }
                if (!isSessionActive()) return;
                // 避免保存成功后的误拦截：当拦截器读到 dirtyRef 为 false，不会拦截
                setDirty(false);
                navigate('/admin/articles', { replace: true });
                // 成功通知：提供“查看文章”按钮，跳转到刚创建的文章详情页
                notification.success({
                  key: 'article-created',
                  title: '新增成功',
                  description: '文章已保存，可继续管理内容或查看刚创建的文章。',
                  duration: 0,
                  actions: (
                    <Button
                      aria-label="查看文章"
                      onClick={() => {
                        notification.destroy('article-created');
                        navigate(`/admin/articles/${article.id}`, {
                          state: { from: '/admin/articles' },
                        });
                      }}
                    >
                      查看文章
                    </Button>
                  ),
                });
              }}
            />
          ) : (
            <Skeleton active />
          )}
        </Card>
      )}
      {leaveDialog}
    </section>
  );
}
