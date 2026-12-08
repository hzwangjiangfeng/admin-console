import type { Channel } from '../../types/channels';

const seedTime = '2026-01-01T00:00:00.000Z';
const seedChannels: Channel[] = ['技术', '产品', '随笔'].map((name, index) => ({
  id: index + 1,
  name,
  enabled: true,
  createdAt: seedTime,
  updatedAt: seedTime,
}));

export const channelStore = { channels: structuredClone(seedChannels), nextId: 4 };

export function resetChannelStore() {
  channelStore.channels = structuredClone(seedChannels);
  channelStore.nextId = 4;
}
