import { articleHandlers } from './articles.handlers';
import { channelHandlers } from './channels.handlers';

export const handlers = [...articleHandlers, ...channelHandlers];
