import { Alert, Button } from 'antd';
import type { useChannelListQuery } from '../../hooks/channels/useChannelQueries';

type ChannelQuery = Pick<
  ReturnType<typeof useChannelListQuery>,
  'data' | 'error' | 'isFetching' | 'refetch'
>;

export default function ChannelQueryError({
  query,
  className,
}: {
  query: ChannelQuery;
  className?: string;
}) {
  if (!query.error) return null;
  return (
    <Alert
      className={className}
      type={query.data ? 'warning' : 'error'}
      title="频道加载失败"
      description={query.error.message}
      action={
        <Button onClick={() => void query.refetch()} loading={query.isFetching}>
          重试频道
        </Button>
      }
    />
  );
}
