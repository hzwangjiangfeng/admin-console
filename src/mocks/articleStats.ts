import { ARTICLE_TIME_ZONE } from '../utils/articles/calendar';
import { channelStore } from './data/channels';
import type { Article, ArticleStats } from '../types/articles';

const monthFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ARTICLE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
});

function getMonthKey(date: Date) {
  const parts = monthFormatter.formatToParts(date);
  const year = parts.find(({ type }) => type === 'year')?.value;
  const month = parts.find(({ type }) => type === 'month')?.value;
  return `${year}-${month}`;
}

export function summarizeArticles(articles: Article[], now = new Date()): ArticleStats {
  const stats = {
    total: articles.length,
    published: 0,
    draft: 0,
    pending_review: 0,
    rejected: 0,
    archived: 0,
  };
  const channelCounts = new Map<number, number>(channelStore.channels.map(({ id }) => [id, 0]));
  const monthCounts = new Map<string, number>();
  const [year, month] = getMonthKey(now).split('-').map(Number);

  for (let offset = 11; offset >= 0; offset -= 1) {
    const key = new Date(Date.UTC(year, month - 1 - offset)).toISOString().slice(0, 7);
    monthCounts.set(key, 0);
  }

  for (const article of articles) {
    stats[article.status] += 1;
    channelCounts.set(article.channelId, (channelCounts.get(article.channelId) ?? 0) + 1);
    const key = getMonthKey(new Date(article.createdAt));
    const count = monthCounts.get(key);
    if (count !== undefined) monthCounts.set(key, count + 1);
  }

  return {
    ...stats,
    byChannel: Array.from(channelCounts, ([channelId, count]) => ({ channelId, count })),
    createdByMonth: Array.from(monthCounts, ([month, count]) => ({ month, count })),
  };
}
