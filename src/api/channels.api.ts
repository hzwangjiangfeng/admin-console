import { http } from '../lib/http';
import type { Channel, ChannelListItem, UpdateChannelInput } from '../types/channels';
import {
  invalidResponse,
  isCount,
  isPositiveInteger,
  isRecord,
  isTimestamp,
  request,
} from './request';

const endpoint = '/admin/channels';

function isChannel(value: unknown): value is Channel {
  return (
    isRecord(value) &&
    isPositiveInteger(value.id) &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.enabled === 'boolean' &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt)
  );
}

function isChannelListItem(value: unknown): value is ChannelListItem {
  return isRecord(value) && isCount(value.articleCount) && isChannel(value);
}

function readChannel(data: unknown, status: number) {
  if (!isChannel(data)) throw invalidResponse(status);
  return data;
}

export function getChannels(signal?: AbortSignal) {
  return request(
    () => http.get(endpoint, { signal }),
    ({ data, status }) => {
      if (!isRecord(data) || !Array.isArray(data.items) || !data.items.every(isChannelListItem))
        throw invalidResponse(status);
      return data.items;
    },
  );
}

export const createChannel = (name: string) =>
  request(
    () => http.post(endpoint, { name }),
    ({ data, status }) => readChannel(data, status),
  );

export const updateChannel = (id: number, input: UpdateChannelInput) =>
  request(
    () => http.patch(`${endpoint}/${id}`, input),
    ({ data, status }) => readChannel(data, status),
  );

export const deleteChannel = (id: number) =>
  request(
    () => http.delete(`${endpoint}/${id}`),
    ({ status }) => {
      if (status !== 204) throw invalidResponse(status);
    },
  );
