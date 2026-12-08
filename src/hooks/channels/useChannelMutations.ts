import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { createChannel, deleteChannel, updateChannel } from '../../api/channels.api';
import type { ApiError } from '../../lib/apiError';
import type { Channel, UpdateChannelInput } from '../../types/channels';
import { articleKeys } from '../articles/articleKeys';
import { channelListOptions } from './useChannelQueries';

export function invalidateChannelList(client: QueryClient) {
  void client.invalidateQueries({ queryKey: channelListOptions.queryKey }).catch(() => {});
}

function invalidateChannelListAndStats(client: QueryClient) {
  invalidateChannelList(client);
  void client.invalidateQueries({ queryKey: articleKeys.stats(), exact: true }).catch(() => {});
}

export function useCreateChannelMutation() {
  const client = useQueryClient();
  return useMutation<Channel, ApiError, string>({
    mutationFn: createChannel,
    onSuccess: () => invalidateChannelListAndStats(client),
  });
}

export function useUpdateChannelMutation() {
  const client = useQueryClient();
  return useMutation<Channel, ApiError, { id: number; input: UpdateChannelInput }>({
    mutationFn: ({ id, input }) => updateChannel(id, input),
    onSuccess: () => invalidateChannelList(client),
  });
}

export function useDeleteChannelMutation() {
  const client = useQueryClient();
  return useMutation<void, ApiError, number>({
    mutationFn: deleteChannel,
    onSuccess: () => invalidateChannelListAndStats(client),
    onError: (error) => {
      if (error.code === 'CHANNEL_IN_USE') invalidateChannelList(client);
    },
  });
}
