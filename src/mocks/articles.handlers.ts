import { http, HttpResponse } from 'msw';
import { ARTICLE_STATUS_NEXT } from '../constants/articleStatuses';
import type { Article, FieldErrors } from '../types/articles';
import { summarizeArticles } from './articleStats';
import { withAccess, forbidden } from './auth.handlers';
import { canEditArticle } from '../constants/permissions';
import {
  isArticleDateField,
  normalizeArticleParams,
  parseArticleId,
} from '../utils/articles/listParams';
import { validateArticleInput } from '../utils/articles/validation';
const notFound = () =>
  HttpResponse.json({ code: 'ARTICLE_NOT_FOUND', message: '文章不存在' }, { status: 404 });
const malformed = () =>
  HttpResponse.json({ code: 'BAD_REQUEST', message: '请求格式错误' }, { status: 400 });
const validationError = (fieldErrors: FieldErrors, message = '请检查表单内容') =>
  HttpResponse.json({ code: 'VALIDATION_ERROR', message, fieldErrors }, { status: 422 });

export const articleHandlers = [
  http.get('*/api/admin/articles', ({ request }) => {
    const search = new URL(request.url).searchParams;
    const p = normalizeArticleParams(search);
    const dateField = search.get('dateField');
    const startAt = search.get('startAt');
    const endBefore = search.get('endBefore');
    const startTime = Date.parse(startAt ?? '');
    const endTime = Date.parse(endBefore ?? '');
    if (
      (dateField !== null || startAt !== null || endBefore !== null) &&
      (!isArticleDateField(dateField) ||
        !startAt?.endsWith('Z') ||
        !endBefore?.endsWith('Z') ||
        !Number.isFinite(startTime) ||
        !Number.isFinite(endTime) ||
        startTime > endTime)
    ) {
      return malformed();
    }

    return withAccess('readonly', 'article:view', ({ articleStore }) => {
      const filtered = articleStore.articles.filter((a) => {
        if (isArticleDateField(dateField)) {
          const time = Date.parse(a[dateField]);
          if (!(time >= startTime && time < endTime)) return false;
        }
        return (
          (!p.keyword || a.title.includes(p.keyword)) &&
          (p.channelId === null || a.channelId === p.channelId) &&
          (p.status === null || a.status === p.status)
        );
      });
      const direction = p.sortOrder === 'desc' ? -1 : 1;
      filtered.sort(
        (a, b) => direction * (Date.parse(a[p.sortBy]) - Date.parse(b[p.sortBy]) || a.id - b.id),
      );
      const start = (p.page - 1) * p.pageSize;
      const items = filtered
        .slice(start, start + p.pageSize)
        .map(({ id, title, channelId, coverUrl, status, createdAt, updatedAt }) => ({
          id,
          title,
          channelId,
          coverUrl,
          status,
          createdAt,
          updatedAt,
        }));
      return HttpResponse.json({ items, total: filtered.length });
    });
  }),
  http.get('*/api/admin/articles/stats', () =>
    withAccess('readonly', 'dashboard:view', ({ articleStore }) =>
      HttpResponse.json(summarizeArticles(articleStore.articles)),
    ),
  ),
  http.get('*/api/admin/articles/:id', ({ params }) =>
    withAccess('readonly', 'article:view', ({ articleStore }) => {
      const article = articleStore.articles.find((a) => a.id === parseArticleId(String(params.id)));
      return article ? HttpResponse.json(article) : notFound();
    }),
  ),
  http.post('*/api/admin/articles', async ({ request }) => {
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return malformed();
    }
    return withAccess('readwrite', 'article:create', ({ articleStore, channelStore }) => {
      const result = validateArticleInput(input, 'create', { channels: channelStore.channels });
      if (!result.ok) return validationError(result.fieldErrors, result.formError);
      const now = new Date().toISOString();
      const article: Article = {
        ...result.values,
        id: articleStore.nextId++,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };
      articleStore.articles.push(article);
      return HttpResponse.json(article, { status: 201 });
    });
  }),
  http.patch('*/api/admin/articles/:id', async ({ params, request }) => {
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return malformed();
    }
    return withAccess('readwrite', 'article:view', ({ articleStore, channelStore }, can) => {
      const article = articleStore.articles.find((a) => a.id === parseArticleId(String(params.id)));
      if (!article) return notFound();
      const result = validateArticleInput(input, 'update', {
        channels: channelStore.channels,
        retainedChannelId: article.channelId,
      });
      if (!result.ok) return validationError(result.fieldErrors, result.formError);
      const { status } = result.values;
      if (status !== undefined) {
        if (!can(status === 'published' ? 'article:publish' : 'article:archive'))
          return forbidden();
        if (ARTICLE_STATUS_NEXT[article.status] !== status)
          return HttpResponse.json(
            { code: 'INVALID_STATUS_TRANSITION', message: '当前状态不支持此操作' },
            { status: 409 },
          );
        if (Object.keys(result.values).length !== 1)
          return validationError({}, '请单独修改文章状态');
      } else if (!canEditArticle(can, article.status)) return forbidden();
      Object.assign(article, result.values, { updatedAt: new Date().toISOString() });
      return HttpResponse.json(article);
    });
  }),
  http.delete('*/api/admin/articles/:id', ({ params }) =>
    withAccess('readwrite', 'article:delete', ({ articleStore }) => {
      const index = articleStore.articles.findIndex(
        (a) => a.id === parseArticleId(String(params.id)),
      );
      if (index === -1) return notFound();
      if (articleStore.articles[index].status === 'published')
        return HttpResponse.json(
          { code: 'ARTICLE_IS_PUBLISHED', message: '已发布文章不能删除，请先下架' },
          { status: 409 },
        );
      articleStore.articles.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  ),
];
