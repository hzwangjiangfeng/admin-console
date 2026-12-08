export interface Channel {
  id: number;
  name: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelListItem extends Channel {
  articleCount: number;
}

export type UpdateChannelInput = Partial<Pick<Channel, 'name' | 'enabled'>>;
