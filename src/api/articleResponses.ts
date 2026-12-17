import type {
  Article,
  ArticleListItem,
  ArticleListResponse,
  ArticleStats,
  ArticleReviewRecord,
} from '../types/articles';
import { isArticleStatus, REVIEW_LABELS } from '../constants/articleStatuses';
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
    isCount(value.reviewRound) &&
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
  const { total, published, draft, pending_review, rejected, archived, byChannel, createdByMonth } =
    data;
  if (
    !isCount(total) ||
    !isCount(published) ||
    !isCount(draft) ||
    !isCount(archived) ||
    !isCount(pending_review) ||
    !isCount(rejected) ||
    total !== published + draft + archived + pending_review + rejected ||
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
  return { total, published, draft, pending_review, rejected, archived, byChannel, createdByMonth };
}
export function readArticle(data: unknown, status: number): Article {
  if (!isRecord(data)) throw invalidResponse(status);
  const content = data.content;
  if (!isArticleSummary(data) || typeof content !== 'string') throw invalidResponse(status);
  return { ...data, content, coverUrl: data.coverUrl ?? null };
}

export function readReviewRecords(data: unknown, status: number): ArticleReviewRecord[] {
  if (
    !Array.isArray(data) ||
    !data.every(
      (record: unknown): record is ArticleReviewRecord =>
        isRecord(record) &&
        isPositiveInteger(record.id) &&
        isPositiveInteger(record.articleId) &&
        isPositiveInteger(record.reviewRound) &&
        typeof record.action === 'string' &&
        Object.hasOwn(REVIEW_LABELS, record.action) &&
        isArticleStatus(record.fromStatus) &&
        isArticleStatus(record.toStatus) &&
        isPositiveInteger(record.operatorId) &&
        typeof record.operatorName === 'string' &&
        (typeof record.comment === 'string' || record.comment === null) &&
        isTimestamp(record.createdAt),
    )
  )
    throw invalidResponse(status);
  return data;
}
