import type { ArticleDateField, ArticleDateRange, ArticleListParams } from '../../types/articles';
import { isArticleStatus } from '../../constants/articleStatuses';
import { isChannelId } from '../../constants/channels';
export const DEFAULT_ARTICLE_PARAMS: ArticleListParams = {
  page: 1,
  pageSize: 10,
  keyword: '',
  channelId: null,
  status: null,
  sortBy: 'createdAt',
  sortOrder: 'desc',
};
export function parseArticleId(raw: string | undefined | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function isArticleDateField(value: string | null): value is ArticleDateField {
  return value === 'createdAt' || value === 'updatedAt';
}

function isCalendarDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseDateRange(search: URLSearchParams): ArticleDateRange | undefined {
  const field = search.get('dateField') ?? 'createdAt';
  const startDate = search.get('startDate');
  const endDate = search.get('endDate');
  if (
    isArticleDateField(field) &&
    isCalendarDate(startDate) &&
    isCalendarDate(endDate) &&
    startDate <= endDate
  ) {
    return { field, startDate, endDate };
  }
}

export function normalizeArticleParams(search: URLSearchParams): ArticleListParams {
  const channel = parseArticleId(search.get('channelId'));
  const status = search.get('status');
  const dateRange = parseDateRange(search);
  return {
    page: parseArticleId(search.get('page')) ?? 1,
    pageSize: parseArticleId(search.get('pageSize')) ?? 10,
    keyword: (search.get('keyword') ?? '').trim(),
    channelId: channel !== null && isChannelId(channel) ? channel : null,
    status: isArticleStatus(status) ? status : null,
    ...(dateRange && { dateRange }),
    sortBy: search.get('sortBy') === 'updatedAt' ? 'updatedAt' : 'createdAt',
    sortOrder: search.get('sortOrder') === 'asc' ? 'asc' : 'desc',
  };
}
export function serializeArticleParams(params: ArticleListParams) {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });
  if (params.keyword) search.set('keyword', params.keyword);
  if (params.channelId !== null) search.set('channelId', String(params.channelId));
  if (params.status !== null) search.set('status', params.status);
  if (params.dateRange) {
    search.set('dateField', params.dateRange.field);
    search.set('startDate', params.dateRange.startDate);
    search.set('endDate', params.dateRange.endDate);
  }
  return search;
}

export function serializeArticleRequestParams({ dateRange, ...params }: ArticleListParams) {
  const search = serializeArticleParams(params);
  if (dateRange) {
    const { field, startDate, endDate } = dateRange;
    // 先计算日历上的次日，再转换到本地零点，避免把一天固定为 24 小时。
    const nextDay = new Date(`${endDate}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nextDate = nextDay.toISOString().split('T')[0];
    search.set('dateField', field);
    search.set('startAt', new Date(`${startDate}T00:00:00`).toISOString());
    search.set('endBefore', new Date(`${nextDate}T00:00:00`).toISOString());
  }
  return search;
}
