import { http, HttpResponse } from 'msw';
import { isPositiveInteger, isRecord } from '../api/request';
import { ARTICLE_ACTION_PATHS, getArticleRules } from '../constants/articleStatuses';
import type { Article, ArticleReviewAction, ArticleStatus, FieldErrors } from '../types/articles';
import { summarizeArticles } from './articleStats';
import { withAccess, forbidden } from './auth.handlers';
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

function articleAction(action: ArticleReviewAction | 'archive', toStatus: ArticleStatus) {
  const path = ARTICLE_ACTION_PATHS[action];
  return http.post(`*/api/admin/articles/:id/${path}`, async ({ params, request }) => {
    const input: unknown = request.body ? await request.json().catch(() => null) : {};
    return withAccess(
      'readwrite',
      `article:${path}`,
      ({ articleStore, userStore }, _can, actorId) => {
        const article = articleStore.articles.find(
          (a) => a.id === parseArticleId(String(params.id)),
        );
        if (!article) return notFound();
        const fromStatus = article.status;
        if (!getArticleRules(fromStatus)[action])
          return HttpResponse.json(
            { code: 'INVALID_STATUS_TRANSITION', message: '文章状态已变化，请重新确认' },
            { status: 409 },
          );
        if (!isRecord(input)) return malformed();
        let comment: string | null = null;
        if (action !== 'submit' && action !== 'archive') {
          if (!isPositiveInteger(input.reviewRound)) return validationError({}, '审核轮次无效');
          if (input.reviewRound !== article.reviewRound)
            return HttpResponse.json(
              { code: 'REVIEW_ROUND_MISMATCH', message: '审核轮次已变化，请重新确认文章内容' },
              { status: 409 },
            );
          if (action !== 'withdraw') {
            if (input.comment !== undefined && typeof input.comment !== 'string')
              return malformed();
            comment = input.comment?.trim() || null;
            if (action === 'reject' && !comment) return validationError({}, '请填写驳回原因');
          }
        }
        article.status = toStatus;
        article.updatedAt = new Date().toISOString();
        if (action === 'submit') article.reviewRound++;
        if (action !== 'archive') {
          const operator = userStore.accounts.find((a) => a.user.id === actorId)!.user;
          articleStore.reviews.push({
            id: articleStore.nextReviewId++,
            articleId: article.id,
            reviewRound: article.reviewRound,
            action,
            fromStatus,
            toStatus,
            operatorId: actorId,
            operatorName: operator.nickname,
            comment,
            createdAt: article.updatedAt,
          });
        }
        return HttpResponse.json(article);
      },
    );
  });
}

export const articleHandlers = [
  articleAction('submit', 'pending_review'),
  articleAction('withdraw', 'draft'),
  articleAction('approve', 'published'),
  articleAction('reject', 'rejected'),
  articleAction('archive', 'archived'),
  http.get('*/api/admin/articles/:id/review-records', ({ params }) =>
    withAccess('readonly', 'article:review-history', ({ articleStore }) => {
      const id = parseArticleId(String(params.id));
      if (!articleStore.articles.some((a) => a.id === id)) return notFound();
      return HttpResponse.json(articleStore.reviews.filter((r) => r.articleId === id).reverse());
    }),
  ),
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
        .map(({ id, title, channelId, coverUrl, status, reviewRound, createdAt, updatedAt }) => ({
          id,
          title,
          channelId,
          coverUrl,
          status,
          reviewRound,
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
        reviewRound: 0,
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
    return withAccess('readwrite', 'article:update', ({ articleStore, channelStore }) => {
      const article = articleStore.articles.find((a) => a.id === parseArticleId(String(params.id)));
      if (!article) return notFound();
      const result = validateArticleInput(input, 'update', {
        channels: channelStore.channels,
        retainedChannelId: article.channelId,
      });
      if (!result.ok) return validationError(result.fieldErrors, result.formError);
      if (!getArticleRules(article.status).edit) return forbidden();
      Object.assign(article, result.values, {
        status: 'draft',
        updatedAt: new Date().toISOString(),
      });
      return HttpResponse.json(article);
    });
  }),
  http.delete('*/api/admin/articles/:id', ({ params }) =>
    withAccess('readwrite', 'article:delete', ({ articleStore }) => {
      const index = articleStore.articles.findIndex(
        (a) => a.id === parseArticleId(String(params.id)),
      );
      if (index === -1) return notFound();
      const article = articleStore.articles[index];
      if (!getArticleRules(article.status).delete)
        return HttpResponse.json(
          { code: 'ARTICLE_NOT_DELETABLE', message: '待审核或已发布文章不能删除' },
          { status: 409 },
        );
      articleStore.articles.splice(index, 1);
      articleStore.reviews = articleStore.reviews.filter(
        (record) => record.articleId !== article.id,
      );
      return new HttpResponse(null, { status: 204 });
    }),
  ),
];
