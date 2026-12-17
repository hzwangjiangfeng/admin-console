import type { ArticleListParams } from '../../types/articles';
export const articleKeys = {
  all: ['articles'] as const,
  lists: () => ['articles', 'list'] as const,
  list: (params: ArticleListParams) => ['articles', 'list', params] as const,
  stats: () => ['articles', 'stats'] as const,
  reviewRecords: (id: number) => ['articles', 'review-records', id] as const,
  details: () => ['articles', 'detail'] as const,
  detail: (id: number | null) => ['articles', 'detail', id] as const,
};
