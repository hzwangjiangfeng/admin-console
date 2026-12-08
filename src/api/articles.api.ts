import type { ArticleListParams, CreateArticleInput, UpdateArticleInput } from '../types/articles';
import { http } from '../lib/http';
import { serializeArticleRequestParams } from '../utils/articles/listParams';
import { readArticle, readArticleList, readArticleStats } from './articleResponses';
import { invalidResponse, request } from './request';

export const getArticles = (params: ArticleListParams, signal?: AbortSignal) =>
  request(
    () => http.get('/admin/articles', { params: serializeArticleRequestParams(params), signal }),
    (response) => readArticleList(response.data, response.status),
  );
export const getArticleStats = (signal?: AbortSignal) =>
  request(
    () => http.get('/admin/articles/stats', { signal }),
    (response) => readArticleStats(response.data, response.status),
  );
export const getArticle = (id: number, signal?: AbortSignal) =>
  request(
    () => http.get(`/admin/articles/${id}`, { signal }),
    (response) => readArticle(response.data, response.status),
  );
export const createArticle = (input: CreateArticleInput) =>
  request(
    () => http.post('/admin/articles', input),
    (response) => readArticle(response.data, response.status),
  );
export const updateArticle = (id: number, input: UpdateArticleInput) =>
  request(
    () => http.patch(`/admin/articles/${id}`, input),
    (response) => readArticle(response.data, response.status),
  );
export async function deleteArticle(id: number): Promise<void> {
  await request(
    () => http.delete(`/admin/articles/${id}`),
    (response) => {
      if (response.status !== 204) throw invalidResponse(response.status);
    },
  );
}
