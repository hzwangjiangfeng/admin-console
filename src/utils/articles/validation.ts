import type { ArticleFormValues, UpdateArticleInput, FieldErrors } from '../../types/articles';
import { isArticleStatus } from '../../constants/articleStatuses';
import type { Channel } from '../../types/channels';
import { canSelectChannel } from '../channels';
import { isCoverUrl } from './cover';

interface ChannelValidation {
  channels: readonly Channel[];
  retainedChannelId?: number;
}

export type ValidationResult<T> =
  { ok: true; values: T } | { ok: false; fieldErrors: FieldErrors; formError?: string };
export const ARTICLE_FIELD_LIMITS = { title: 100, content: 20000 };
export function validateArticleInput(
  value: unknown,
  mode: 'create',
  channelContext?: ChannelValidation,
): ValidationResult<ArticleFormValues>;
export function validateArticleInput(
  value: unknown,
  mode: 'update',
  channelContext?: ChannelValidation,
): ValidationResult<UpdateArticleInput>;
export function validateArticleInput(
  value: unknown,
  mode: 'create' | 'update',
  channelContext?: ChannelValidation,
): ValidationResult<ArticleFormValues | UpdateArticleInput> {
  const fieldErrors: FieldErrors = {};
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { ok: false, fieldErrors, formError: '请求体必须是对象' };
  const input = value as Record<string, unknown>;
  const allowed = ['title', 'channelId', 'content', 'coverUrl'];
  if (mode === 'update') allowed.push('status');
  if (Object.keys(input).some((key) => !allowed.includes(key)))
    return { ok: false, fieldErrors, formError: '包含不可编辑的字段' };
  if (mode === 'update' && Object.keys(input).length === 0)
    return { ok: false, fieldErrors, formError: '至少提交一个可编辑字段' };
  const values: UpdateArticleInput = {};
  if (mode === 'update' && Object.hasOwn(input, 'status')) {
    if (!isArticleStatus(input.status))
      return { ok: false, fieldErrors, formError: '无效的文章状态' };
    values.status = input.status;
  }
  if (mode === 'create' || Object.hasOwn(input, 'title')) {
    if (
      typeof input.title !== 'string' ||
      !input.title.trim() ||
      input.title.trim().length > ARTICLE_FIELD_LIMITS.title
    )
      fieldErrors.title = ['标题需为 1–100 字符，且不能只有空白'];
    else values.title = input.title.trim();
  }
  if (mode === 'create' || Object.hasOwn(input, 'channelId')) {
    const channelId = input.channelId;
    if (typeof channelId !== 'number' || !Number.isSafeInteger(channelId) || channelId <= 0) {
      fieldErrors.channelId = ['请选择有效频道'];
    } else if (channelContext) {
      const channel = channelContext.channels.find(({ id }) => id === channelId);
      if (!channel) fieldErrors.channelId = ['请选择有效频道'];
      else if (!canSelectChannel(channel, channelContext.retainedChannelId))
        fieldErrors.channelId = ['该频道已禁用，请选择其他频道'];
      else values.channelId = channelId;
    } else {
      values.channelId = channelId;
    }
  }
  if (mode === 'create' || Object.hasOwn(input, 'content')) {
    if (
      typeof input.content !== 'string' ||
      !input.content.trim() ||
      input.content.length > ARTICLE_FIELD_LIMITS.content
    )
      fieldErrors.content = ['正文需为 1–20,000 字符，且不能只有空白'];
    else values.content = input.content;
  }
  if (mode === 'create' && input.coverUrl === undefined) {
    values.coverUrl = null;
  } else if (Object.hasOwn(input, 'coverUrl')) {
    if (input.coverUrl === null || isCoverUrl(input.coverUrl)) values.coverUrl = input.coverUrl;
    else fieldErrors.coverUrl = ['封面图片地址无效'];
  }
  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, values };
}
