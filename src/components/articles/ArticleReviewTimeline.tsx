import { Alert, Button, Card, Empty, Timeline } from 'antd';
import { REVIEW_LABELS } from '../../constants/articleStatuses';
import { useArticleReviewRecordsQuery } from '../../hooks/articles/useArticleQueries';

const colors = { submit: 'blue', withdraw: 'gray', approve: 'green', reject: 'red' };

export default function ArticleReviewTimeline({ id }: { id: number }) {
  const query = useArticleReviewRecordsQuery(id);

  return (
    <Card title="审核记录" loading={query.isPending}>
      {query.isError ? (
        <Alert
          type="error"
          showIcon
          title="审核记录加载失败"
          description={query.error.message}
          action={
            <Button loading={query.isFetching} onClick={() => void query.refetch()}>
              重试
            </Button>
          }
        />
      ) : query.data?.length ? (
        <Timeline
          items={query.data.map((record) => ({
            key: record.id,
            color: colors[record.action],
            title: `第 ${record.reviewRound} 轮 · ${REVIEW_LABELS[record.action]}`,
            content: (
              <>
                <div>
                  {record.operatorName} ·{' '}
                  {new Date(record.createdAt).toLocaleString('zh-CN', { hour12: false })}
                </div>
                {record.comment && (
                  <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {record.comment}
                  </div>
                )}
              </>
            ),
          }))}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无审核记录" />
      )}
    </Card>
  );
}
