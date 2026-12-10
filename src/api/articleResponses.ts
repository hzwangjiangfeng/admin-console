import type {
  Article,
  ArticleListItem,
  ArticleListResponse,
  ArticleStats,
} from '../types/articles';
import { isArticleStatus } from '../constants/articleStatuses';
import { isCoverUrl } from '../utils/articles/cover';
import { invalidResponse, isCount, isPositiveInteger, isRecord, isTimestamp } from './request';

function isArticleSummary(
  value: unknown,
): value is Omit<ArticleListItem, 'coverUrl'> & { coverUrl?: string | null } {
  return (
    isRecord(value) &&
    isPositiveInteger(value.id) &&
    typeof value.title === 'string' &&
    (value.coverUrl == null || isCoverUrl(value.coverUrl)) &&
    isPositiveInteger(value.channelId) &&
    isArticleStatus(value.status) &&
    isTimestamp(value.createdAt) &&
    isTimestamp(value.updatedAt)
  );
}
export function readArticleList(data: unknown, status: number): ArticleListResponse {
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    !data.items.every(isArticleSummary) ||
    !isCount(data.total)
  )
    throw invalidResponse(status);
  return {
    items: data.items.map((item) => ({ ...item, coverUrl: item.coverUrl ?? null })),
    total: data.total,
  };
}
export function readArticleStats(data: unknown, status: number): ArticleStats {
  if (!isRecord(data)) throw invalidResponse(status);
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
    throw invalidResponse(status);
  return { total, published, draft, archived, byChannel, createdByMonth };
}
export function readArticle(data: unknown, status: number): Article {
  if (!isRecord(data)) throw invalidResponse(status);
  const content = data.content;
  if (!isArticleSummary(data) || typeof content !== 'string') throw invalidResponse(status);
  return { ...data, content, coverUrl: data.coverUrl ?? null };
}
