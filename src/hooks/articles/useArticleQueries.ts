import { queryOptions, skipToken, useQuery } from '@tanstack/react-query';
import { getArticle, getArticles, getArticleStats } from '../../api/articles.api';
import { articleKeys } from './articleKeys';
import type { ArticleListParams } from '../../types/articles';
import type { ApiError } from '../../lib/apiError';
export const articleDetailOptions = (id: number | null) =>
  queryOptions<
    Awaited<ReturnType<typeof getArticle>>,
    ApiError,
    Awaited<ReturnType<typeof getArticle>>,
    ReturnType<typeof articleKeys.detail>
  >({
    queryKey: articleKeys.detail(id),
    queryFn: id === null ? skipToken : ({ signal }) => getArticle(id, signal),
  });
export const useArticleDetailQuery = (id: number | null) => useQuery(articleDetailOptions(id));
export const useArticleListQuery = (p: ArticleListParams) =>
  useQuery<Awaited<ReturnType<typeof getArticles>>, ApiError>({
    queryKey: articleKeys.list(p),
    queryFn: ({ signal }) => getArticles(p, signal),
  });
export const useArticleStatsQuery = () =>
  useQuery<Awaited<ReturnType<typeof getArticleStats>>, ApiError>({
    queryKey: articleKeys.stats(),
    queryFn: ({ signal }) => getArticleStats(signal),
  });
