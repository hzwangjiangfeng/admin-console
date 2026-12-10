import { articleHandlers } from './articles.handlers';
import { channelHandlers } from './channels.handlers';
import { uploadHandlers } from './uploads.handlers';

export const handlers = [...articleHandlers, ...channelHandlers, ...uploadHandlers];
