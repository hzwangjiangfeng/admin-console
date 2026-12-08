import type { Channel } from '../types/channels';

export function validateChannelName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return '请输入频道名称';
  if ([...trimmed].length > 20) return '频道名称最多 20 个字符';
  return null;
}

export function getChannelName(channels: readonly Channel[] | undefined, id: number) {
  return channels ? (channels.find((channel) => channel.id === id)?.name ?? '未知频道') : '—';
}

export function canSelectChannel(channel: Channel, retainedChannelId?: number) {
  return channel.enabled || channel.id === retainedChannelId;
}
