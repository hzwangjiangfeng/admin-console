import { it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/server';
import {
  getArticle,
  performArticleAction,
  getArticleReviewRecords,
  getArticles,
  getArticleStats,
  createArticle,
  updateArticle,
  deleteArticle,
} from './articles.api';
import { resetArticleStore, articleStore } from '../mocks/data/articles';
import { makeArticle } from '../test/fixtures';
import { DEFAULT_ARTICLE_PARAMS } from '../utils/articles/listParams';

it('returns status and channel counts across all articles', async () => {
  await expect(getArticleStats()).resolves.toMatchObject({
    total: 35,
    published: 12,
    draft: 12,
    archived: 11,
    byChannel: [
      { channelId: 1, count: 12 },
      { channelId: 2, count: 12 },
      { channelId: 3, count: 11 },
    ],
    createdByMonth: expect.any(Array),
  });
});

it('rejects an incomplete stats response instead of treating it as an empty dashboard', async () => {
  server.use(
    http.get('*/api/admin/articles/stats', () =>
      HttpResponse.json({ total: 0, published: 0, draft: 0, archived: 0 }),
    ),
  );
  await expect(getArticleStats()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});

it('rejects an HTML homepage returned with HTTP 200 instead of caching it as a list', async () => {
  server.use(
    http.get('*/api/admin/articles', () =>
      HttpResponse.html('<!doctype html><html><body>Vite homepage</body></html>'),
    ),
  );
  await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).rejects.toMatchObject({
    code: 'INVALID_RESPONSE',
    status: 200,
  });
});

it('reads articles from a server that has not added the cover field yet', async () => {
  const legacy = { ...makeArticle(), coverUrl: undefined };
  server.use(
    http.get('*/api/admin/articles', () => HttpResponse.json({ items: [legacy], total: 1 })),
    http.get('*/api/admin/articles/1', () => HttpResponse.json(legacy)),
  );
  await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).resolves.toMatchObject({
    items: [{ id: 1, coverUrl: null }],
  });
  await expect(getArticle(1)).resolves.toMatchObject({ id: 1, coverUrl: null });
});

it('persists multiple rounds, rejects stale decisions and clears review history on deletion', async () => {
  const { id, reviewRound } = await createArticle({
    title: '审核文章',
    channelId: 1,
    content: '正文',
  });
  expect(reviewRound).toBe(0);
  await performArticleAction({ id, action: 'submit' });
  expect(
    (await getArticles({ ...DEFAULT_ARTICLE_PARAMS, status: 'pending_review' })).items,
  ).toMatchObject([{ id, reviewRound: 1 }]);
  await expect(deleteArticle(id)).rejects.toMatchObject({ status: 409 });
  await expect(updateArticle(id, { title: '修改' })).rejects.toMatchObject({ status: 403 });
  await performArticleAction({ id, action: 'withdraw', reviewRound: 1 });
  await performArticleAction({ id, action: 'submit' });
  for (const action of ['approve', 'reject', 'withdraw'] as const) {
    await expect(
      performArticleAction({ id, action, reviewRound: 1, comment: '旧意见' }),
    ).rejects.toMatchObject({ status: 409, code: 'REVIEW_ROUND_MISMATCH' });
  }
  await expect(
    performArticleAction({ id, action: 'reject', reviewRound: 2, comment: '  ' }),
  ).rejects.toMatchObject({ status: 422 });
  await performArticleAction({ id, action: 'reject', reviewRound: 2, comment: ' 请修改标题 ' });
  expect((await getArticleStats()).rejected).toBe(1);
  await expect(performArticleAction({ id, action: 'submit' })).rejects.toMatchObject({
    status: 409,
  });
  expect(await updateArticle(id, { title: '新标题' })).toMatchObject({
    status: 'draft',
    reviewRound: 2,
  });
  await performArticleAction({ id, action: 'submit' });
  expect(await performArticleAction({ id, action: 'approve', reviewRound: 3 })).toMatchObject({
    status: 'published',
  });
  await expect(updateArticle(id, { title: '不能修改' })).rejects.toMatchObject({ status: 403 });
  await performArticleAction({ id, action: 'archive' });
  expect(await getArticleReviewRecords(id)).toMatchObject([
    { action: 'approve', reviewRound: 3, operatorName: '管理员', operatorId: 1 },
    { action: 'submit', reviewRound: 3 },
    {
      action: 'reject',
      reviewRound: 2,
      comment: '请修改标题',
      fromStatus: 'pending_review',
      toStatus: 'rejected',
    },
    { action: 'submit', reviewRound: 2 },
    { action: 'withdraw', reviewRound: 1 },
    { action: 'submit', reviewRound: 1 },
  ]);
  expect(await updateArticle(id, { title: '下架编辑' })).toMatchObject({ status: 'draft' });
  await deleteArticle(id);
  expect(articleStore.reviews).toEqual([]);
});

it.each([-1, 1.5, undefined, Number.MAX_SAFE_INTEGER + 1])(
  'rejects invalid review round %s',
  async (reviewRound) => {
    const item = { ...makeArticle(), reviewRound };
    server.use(
      http.get('*/api/admin/articles/1', () => HttpResponse.json(item)),
      http.get('*/api/admin/articles', () => HttpResponse.json({ items: [item], total: 1 })),
    );
    await expect(getArticle(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  },
);

it('rejects illegal transitions without changing the article', async () => {
  const created = await createArticle({ title: '不能跳过发布', channelId: 1, content: '正文' });
  await expect(
    performArticleAction({ id: created.id, action: 'approve', reviewRound: 1 }),
  ).rejects.toMatchObject({
    status: 409,
    code: 'INVALID_STATUS_TRANSITION',
  });
  await expect(getArticle(created.id)).resolves.toEqual(created);
});

it('rejects deleting a published article until it is archived', async () => {
  const article = makeArticle({ status: 'published' });
  resetArticleStore([article]);

  await expect(deleteArticle(article.id)).rejects.toMatchObject({
    status: 409,
    code: 'ARTICLE_NOT_DELETABLE',
  });
  await expect(getArticle(article.id)).resolves.toEqual(article);

  await performArticleAction({ id: article.id, action: 'archive' });
  await expect(deleteArticle(article.id)).resolves.toBeUndefined();
  await expect(getArticle(article.id)).rejects.toMatchObject({ status: 404 });
});

it('rejects unknown statuses and client-supplied creation statuses', async () => {
  const input = { title: '标题', channelId: 1, content: '正文' };
  const created = await createArticle(input);
  const send = (method: string, path: string, body: unknown) =>
    fetch(`http://localhost:5173/api/admin/articles${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  expect((await send('PATCH', `/${created.id}`, { status: 'pending' })).status).toBe(422);
  expect((await send('POST', '', { ...input, status: 'published' })).status).toBe(422);
  await expect(getArticle(created.id)).resolves.toEqual(created);
});

it.each([{}, { status: 'pending' }])(
  'rejects missing or unknown response status %#',
  async (override) => {
    const { id, title, channelId, createdAt, updatedAt } = makeArticle();
    const summary = { reviewRound: 0, id, title, channelId, createdAt, updatedAt };
    server.use(
      http.get('*/api/admin/articles', () =>
        HttpResponse.json({ items: [{ ...summary, ...override }], total: 1 }),
      ),
    );
    await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  },
);
it.each([
  { items: null, total: 0 },
  { items: [], total: -1 },
  { items: [{ id: 1 }], total: 1 },
  {},
])('rejects malformed list response %#', async (body) => {
  server.use(http.get('*/api/admin/articles', () => HttpResponse.json(body)));
  await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).rejects.toMatchObject({
    code: 'INVALID_RESPONSE',
  });
});
it('does not repeat writes or report deletion success when HTML is returned', async () => {
  let posts = 0,
    patches = 0,
    deletes = 0;
  const html = () => HttpResponse.html('<!doctype html><html>Wrong API destination</html>');
  server.use(
    http.post('*/api/admin/articles', () => {
      posts++;
      return html();
    }),
    http.patch('*/api/admin/articles/1', () => {
      patches++;
      return html();
    }),
    http.delete('*/api/admin/articles/1', () => {
      deletes++;
      return html();
    }),
  );
  await expect(
    createArticle({ title: '标题', channelId: 1, content: '正文' }),
  ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  await expect(updateArticle(1, { title: '修改' })).rejects.toMatchObject({
    code: 'INVALID_RESPONSE',
  });
  await expect(deleteArticle(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  expect({ posts, patches, deletes }).toEqual({ posts: 1, patches: 1, deletes: 1 });
});
it('keeps legitimate empty list responses valid', async () => {
  server.use(http.get('*/api/admin/articles', () => HttpResponse.json({ items: [], total: 0 })));
  await expect(getArticles(DEFAULT_ARTICLE_PARAMS)).resolves.toEqual({ items: [], total: 0 });
});
it('initializes identical server timestamps and refreshes only updatedAt on valid PATCH', async () => {
  const created = await createArticle({ title: '新文章', channelId: 1, content: '正文' });
  expect(created).toHaveProperty('updatedAt', created.createdAt);
  resetArticleStore([
    {
      ...makeArticle({ id: 1 }),
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-02T00:00:00.000Z',
    },
  ]);
  const lowerBound = Date.now();
  const updated = await updateArticle(1, { title: '修改后的文章' });
  expect(updated.createdAt).toBe('2020-01-01T00:00:00.000Z');
  expect(Date.parse(updated.updatedAt)).toBeGreaterThanOrEqual(lowerBound);
  expect(updated.updatedAt).toMatch(/Z$/);
  expect((await getArticle(1)).updatedAt).toBe(updated.updatedAt);
  expect((await getArticles(DEFAULT_ARTICLE_PARAMS)).items[0].updatedAt).toBe(updated.updatedAt);
});
it('rejects client timestamp changes and leaves both timestamps unchanged after failed writes', async () => {
  const seed = { ...makeArticle({ id: 1 }), updatedAt: '2020-01-02T00:00:00.000Z' };
  resetArticleStore([seed]);
  await expect(updateArticle(1, { title: '' })).rejects.toMatchObject({ status: 422 });
  for (const field of ['createdAt', 'updatedAt']) {
    const input = {
      title: '不应保存',
      channelId: 1,
      content: '正文',
      [field]: '2030-01-01T00:00:00.000Z',
    };
    await expect(updateArticle(1, input)).rejects.toMatchObject({ status: 422 });
    await expect(createArticle(input)).rejects.toMatchObject({ status: 422 });
  }
  expect(await getArticle(1)).toEqual(seed);
});
it('performs HTTP CRUD with generated IDs and unchanged creation time', async () => {
  const created = await createArticle({ title: ' 新建 ', channelId: 1, content: '一\n二' });
  expect(created.id).toBeGreaterThan(0);
  expect(created.title).toBe('新建');
  expect(created.createdAt).toMatch(/Z$/);
  expect(await getArticle(created.id)).toEqual(created);
  const updated = await updateArticle(created.id, { title: '更新' });
  expect(updated.content).toBe('一\n二');
  expect(updated.createdAt).toBe(created.createdAt);
  await expect(deleteArticle(created.id)).resolves.toBeUndefined();
  await expect(getArticle(created.id)).rejects.toMatchObject({
    status: 404,
    code: 'ARTICLE_NOT_FOUND',
  });
});
it('returns summaries and filtered totals before pagination', async () => {
  const list = await getArticles({ ...DEFAULT_ARTICLE_PARAMS, channelId: 1, pageSize: 2 });
  expect(list.total).toBe(12);
  expect(list.items).toHaveLength(2);
  expect(list.items[0].channelId).toBe(1);
  expect(list.items[0]).not.toHaveProperty('content');
  const empty = await getArticles({ ...DEFAULT_ARTICLE_PARAMS, page: 99 });
  expect(empty).toEqual({ items: [], total: 35 });
});
it('maps validation fields and response-less network failures', async () => {
  await expect(createArticle({ title: '', channelId: 99, content: '' })).rejects.toMatchObject({
    status: 422,
    code: 'VALIDATION_ERROR',
    fieldErrors: { channelId: expect.any(Array) },
  });
  server.use(http.get('*/api/admin/articles/1', () => HttpResponse.error()));
  await expect(getArticle(1)).rejects.toMatchObject({ status: null, code: 'NETWORK_ERROR' });
});
it('normalizes HTTP 400 and 500 without relying on fieldErrors', async () => {
  for (const status of [400, 500]) {
    server.use(
      http.get('*/api/admin/articles/1', () =>
        HttpResponse.json({ code: 'TEST_ERROR', message: '请求失败' }, { status }),
      ),
    );
    await expect(getArticle(1)).rejects.toMatchObject({ status, message: '请求失败' });
  }
});

it('rejects malformed review history before it reaches the query cache', async () => {
  await performArticleAction({ id: 1, action: 'submit' });
  const [record] = await getArticleReviewRecords(1);
  server.use(
    http.get('*/api/admin/articles/1/review-records', () =>
      HttpResponse.json([{ ...record, action: 'publish' }]),
    ),
  );
  await expect(getArticleReviewRecords(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
