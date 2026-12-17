import { useLocation, useNavigate, useParams } from 'react-router';
import { Alert, Button, Card, Skeleton, Tag } from 'antd';
import { usePermission } from '../../hooks/usePermission';
import { getArticleRules } from '../../constants/articleStatuses';
import ArticleReviewActions from '../../components/articles/ArticleReviewActions';
import ArticleReviewTimeline from '../../components/articles/ArticleReviewTimeline';
import ArticleCoverImage from '../../components/articles/ArticleCoverImage';
import ArticleMarkdownPreview from '../../components/articles/ArticleMarkdownPreview';
import ArticleStatusTag from '../../components/articles/ArticleStatusTag';
import ChannelQueryError from '../../components/channels/ChannelQueryError';
import { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import { getChannelName } from '../../utils/channels';
import { parseArticleId } from '../../utils/articles/listParams';
import { getArticleListReturnTo } from '../../utils/articles/navigation';
import { useArticleDetailQuery } from '../../hooks/articles/useArticleQueries';
import styles from './ArticlePages.module.css';

/* 文章详情页组件 */
export default function ArticleDetailPage() {
  const id = parseArticleId(useParams().id);
  return id === null ? <InvalidArticle /> : <ArticleDetailSession id={id} />;
}

/* 文章不存在或无效时的提示页面 */
function InvalidArticle() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className={styles.errorPage}>
      <h1>无效的文章地址</h1>
      <Button
        aria-label="返回列表"
        onClick={() => navigate(getArticleListReturnTo(location.state))} // location.state 用于获取进入当前页面时携带的路由状态
      >
        返回列表
      </Button>
    </div>
  );
}

/* 文章详情内容组件 */
function ArticleDetailSession({ id }: { id: number }) {
  const navigate = useNavigate();
  const location = useLocation();
  // 返回列表按钮，location.state 用于获取进入当前页面时携带的路由状态
  const back = (
    <Button aria-label="返回列表" onClick={() => navigate(getArticleListReturnTo(location.state))}>
      返回列表
    </Button>
  );

  // 获取文章详情数据
  const query = useArticleDetailQuery(id);
  // 获取频道列表数据
  const channels = useChannelListQuery();
  const { can } = usePermission();
  const article = query.data;
  const allowed = article && getArticleRules(article.status);
  const canApprove = allowed?.approve && can('article:approve');
  const canReject = allowed?.reject && can('article:reject');
  if (query.error?.status === 404)
    return (
      <div className={styles.errorPage}>
        <h1>文章不存在</h1>
        {back}
      </div>
    );

  /* 渲染文章详情内容 */
  return (
    <section>
      {/* 页头：文章标题和返回列表按钮 */}
      <div className={styles.pageHeader}>
        <div>
          <div className={styles.eyebrow}>ARTICLE DETAIL</div>
          <h1>{article?.title ?? '文章详情'}</h1>
        </div>
        {back}
      </div>

      {/* 错误提示：查询失败时显示原因和重试按钮 */}
      {query.isError && (
        <Alert
          className={styles.notice}
          type="error"
          title={query.error.message}
          action={
            <Button aria-label="重试" onClick={() => void query.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <ChannelQueryError query={channels} className={styles.notice} />

      {/* 内容卡片：等待首次加载时显示骨架屏，有数据时展示文章 */}
      <Card className={styles.panel}>
        {query.isPending ? (
          <Skeleton active />
        ) : (
          article && (
            <>
              <div className={styles.detailMeta}>
                <Tag className={styles.channelTag} color="blue">
                  {getChannelName(channels.data, article.channelId)}
                </Tag>
                <ArticleStatusTag status={article.status} />
                {article.reviewRound > 0 && <span>第 {article.reviewRound} 轮审核</span>}
                <span>
                  创建于 {new Date(article.createdAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
                <span>
                  更新于 {new Date(article.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                </span>
              </div>
              {article.coverUrl && <ArticleCoverImage src={article.coverUrl} />}
              <ArticleMarkdownPreview className={styles.body} content={article.content} />
              {(canApprove || canReject) && <ArticleReviewActions key={id} article={article} />}
            </>
          )
        )}
      </Card>
      {article && can('article:review-history') && <ArticleReviewTimeline id={id} />}
    </section>
  );
}
