import type {
  Article,
  ArticleListItem,
  ArticleListResponse,
  ArticleStats,
} from '../types/articles';
import { isArticleStatus } from '../constants/articleStatuses';
import { ApiError } from '../lib/apiError';

type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));
function isArticleSummary(value: unknown): value is ArticleListItem {
  return (
    isRecord(value) &&
    isPositiveInteger(value.id) &&
    typeof value.title === 'string' &&
    isPositiveInteger(value.channelId) &&
    isArticleStatus(value.status) &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt)
  );
}
export function invalidArticleResponse(status: number) {
  return new ApiError(
    '接口响应格式异常，请检查 API 地址、Mock 或后端配置',
    status,
    'INVALID_RESPONSE',
  );
}
export function readArticleList(data: unknown, status: number): ArticleListResponse {
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    !data.items.every(isArticleSummary) ||
    !isCount(data.total)
  )
    throw invalidArticleResponse(status);
  return { items: data.items, total: data.total };
}
export function readArticleStats(data: unknown, status: number): ArticleStats {
  if (!isRecord(data)) throw invalidArticleResponse(status);
  const { total, published, draft, archived, byChannel, createdByMonth } = data;
  if (
    !isCount(total) ||
    !isCount(published) ||
    !isCount(draft) ||
    !isCount(archived) ||
    total !== published + draft + archived ||
    !Array.isArray(byChannel) ||
    !byChannel.every(
      (item) => isRecord(item) && isPositiveInteger(item.channelId) && isCount(item.count),
    ) ||
    !Array.isArray(createdByMonth) ||
    createdByMonth.length !== 12 ||
    !createdByMonth.every(
      (item) =>
        isRecord(item) &&
        typeof item.month === 'string' &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month) &&
        isCount(item.count),
    )
  )
    throw invalidArticleResponse(status);
  return { total, published, draft, archived, byChannel, createdByMonth };
}
export function readArticle(data: unknown, status: number): Article {
  if (!isRecord(data)) throw invalidArticleResponse(status);
  const content = data.content;
  if (!isArticleSummary(data) || typeof content !== 'string') throw invalidArticleResponse(status);
  return { ...data, content };
}
