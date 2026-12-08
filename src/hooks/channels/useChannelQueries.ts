import { queryOptions, useQuery } from '@tanstack/react-query';
import { getChannels } from '../../api/channels.api';
import type { ApiError } from '../../lib/apiError';
import type { ChannelListItem } from '../../types/channels';

export const channelListOptions = queryOptions<
  ChannelListItem[],
  ApiError,
  ChannelListItem[],
  readonly ['channels', 'list']
>({
  queryKey: ['channels', 'list'],
  queryFn: ({ signal }) => getChannels(signal),
});

export function useChannelListQuery(enabled = true) {
  return useQuery({ ...channelListOptions, enabled });
}
