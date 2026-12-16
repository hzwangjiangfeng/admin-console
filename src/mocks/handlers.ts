import { userHandlers } from './users.handlers';
import { articleHandlers } from './articles.handlers';
import { channelHandlers } from './channels.handlers';
import { uploadHandlers } from './uploads.handlers';

export const handlers = [
  ...userHandlers,
  ...articleHandlers,
  ...channelHandlers,
  ...uploadHandlers,
];
