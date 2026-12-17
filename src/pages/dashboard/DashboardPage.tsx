import { Alert, Button, Spin } from 'antd';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import { ARTICLE_STATUS_LABELS } from '../../constants/articleStatuses';
import { useArticleStatsQuery } from '../../hooks/articles/useArticleQueries';
import { useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import styles from './DashboardPage.module.css';

const DashboardCharts = lazy(() => import('./DashboardCharts'));

const metrics = [
  { key: 'total', label: '文章总数' },
  { key: 'published', label: ARTICLE_STATUS_LABELS.published },
  { key: 'draft', label: ARTICLE_STATUS_LABELS.draft },
  { key: 'pending_review', label: ARTICLE_STATUS_LABELS.pending_review },
  { key: 'rejected', label: ARTICLE_STATUS_LABELS.rejected },
  { key: 'archived', label: ARTICLE_STATUS_LABELS.archived },
] as const;

const numberFormat = new Intl.NumberFormat('zh-CN');

export default function DashboardPage() {
  // 获取全部文章的聚合统计数据
  const stats = useArticleStatsQuery();
  // 获取频道列表数据
  const channels = useChannelListQuery();

  /* 渲染组件数据 */
  return (
    <section aria-labelledby="dashboard-heading" className={styles.dashboard}>
      {/* 页面标题 */}
      <h1 id="dashboard-heading">数据概览</h1>

      {/* 统计查询状态，显示加载提示或失败重试入口 */}
      {stats.isPending && (
        <div role="status" className={styles.loading}>
          <Spin size="small" /> 加载文章统计…
        </div>
      )}
      {stats.isError && (
        <Alert
          type="error"
          title="文章统计加载失败"
          description={stats.error.message}
          action={
            <Button onClick={() => void stats.refetch()} loading={stats.isFetching}>
              重试
            </Button>
          }
        />
      )}
      {stats.isSuccess && (
        <>
          {/* 统计卡：总数卡进入完整列表，状态卡进入对应的筛选列表 */}
          <div className={styles.metrics}>
            {metrics.map(({ key, label }) => (
              <Link
                className={`${styles.metric} ${styles[key]}`}
                key={key}
                to={key === 'total' ? '/admin/articles' : `/admin/articles?status=${key}`}
              >
                <span className={styles.metricLabel}>{label}</span>
                <strong className={styles.metricValue}>
                  {numberFormat.format(stats.data[key])}
                </strong>
                <span className={styles.metricArrow} aria-hidden="true">
                  ›
                </span>
              </Link>
            ))}
          </div>

          {/* 统计图表按需加载：由于 ECharts 是一个相对较大的依赖，所以把图表部分拆了出去，让统计卡片不需要等待 ECharts 模块加载完成后才能显示 */}
          <Suspense
            fallback={
              <div role="status" className={styles.loading}>
                加载图表…
              </div>
            }
          >
            <DashboardCharts stats={stats.data} channels={channels} />
          </Suspense>
        </>
      )}
    </section>
  );
}
