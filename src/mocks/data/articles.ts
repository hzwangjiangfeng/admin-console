import type { Article, ArticleReviewRecord } from '../../types/articles';
const statuses = ['draft', 'published', 'archived'] as const;
const seedUpdates: Record<number, string> = {
  2: '2026-02-01T15:59:59.999Z',
  3: '2026-02-01T16:00:00.000Z',
};
export function createSeedArticles(): Article[] {
  return Array.from({ length: 35 }, (_, index) => {
    const id = index + 1;
    const createdAt = new Date(Date.UTC(2026, 0, index + 1)).toISOString();
    return {
      id,
      title: `${index % 2 === 0 ? 'React 实践' : 'Vue 笔记'} ${String(index + 1).padStart(2, '0')}`,
      channelId: (index % 3) + 1,
      content: `这是第 ${index + 1} 篇示例文章。\n\n用清晰的结构记录想法，让每一篇内容都井井有条。`,
      coverUrl: null,
      reviewRound: 0,
      status: statuses[Math.floor(index / 3) % statuses.length],
      createdAt,
      updatedAt: seedUpdates[id] ?? createdAt,
    };
  });
}
export const articleStore = {
  articles: createSeedArticles(),
  nextId: 36,
  reviews: [] as ArticleReviewRecord[],
  nextReviewId: 1,
};
export function resetArticleStore(seed: Article[] = createSeedArticles()) {
  articleStore.reviews = [];
  articleStore.nextReviewId = 1;
  articleStore.articles = structuredClone(seed);
  articleStore.nextId = Math.max(0, ...seed.map((a) => a.id)) + 1;
}
