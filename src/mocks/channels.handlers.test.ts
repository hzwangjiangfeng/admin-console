import { expect, it } from 'vitest';
import {
  createArticle,
  deleteArticle,
  getArticle,
  getArticles,
  getArticleStats,
  updateArticle,
  performArticleAction,
} from '../api/articles.api';
import { createChannel, deleteChannel, getChannels, updateChannel } from '../api/channels.api';
import { makeArticle } from '../test/fixtures';
import { DEFAULT_ARTICLE_PARAMS } from '../utils/articles/listParams';
import { resetArticleStore } from './data/articles';

it('validates channel names across enabled and disabled channels and preserves IDs on rename', async () => {
  await expect(createChannel('   ')).rejects.toMatchObject({ status: 422 });
  await expect(createChannel('频'.repeat(21))).rejects.toMatchObject({ status: 422 });
  await expect(createChannel(' 技术 ')).rejects.toMatchObject({
    status: 409,
    code: 'CHANNEL_NAME_CONFLICT',
  });
  const channel = await createChannel(' 前端开发 ');
  expect(channel).toMatchObject({ id: 4, name: '前端开发', enabled: true });
  expect((await getArticleStats()).byChannel).toContainEqual({ channelId: channel.id, count: 0 });
  await updateChannel(channel.id, { enabled: false });
  await expect(createChannel('前端开发')).rejects.toMatchObject({ status: 409 });
  await expect(updateChannel(2, { name: '前端开发' })).rejects.toMatchObject({ status: 409 });
  await expect(updateChannel(channel.id, { name: ' 前端开发 ' })).resolves.toMatchObject({
    id: channel.id,
  });
  await expect(updateChannel(channel.id, { name: '前端工程' })).resolves.toMatchObject({
    id: channel.id,
    name: '前端工程',
    enabled: false,
  });
  await deleteChannel(channel.id);
  expect((await getArticleStats()).byChannel).not.toContainEqual({
    channelId: channel.id,
    count: 0,
  });
});

it('counts draft, published and archived references and blocks deletion until none remain', async () => {
  resetArticleStore([
    makeArticle({ id: 1 }),
    makeArticle({ id: 2, status: 'published' }),
    makeArticle({ id: 3, status: 'archived' }),
  ]);
  expect((await getChannels()).find(({ id }) => id === 1)?.articleCount).toBe(3);
  await expect(deleteChannel(1)).rejects.toMatchObject({ status: 409, code: 'CHANNEL_IN_USE' });
  await performArticleAction({ id: 2, action: 'archive' });
  await deleteArticle(2);
  await deleteArticle(3);
  expect((await getChannels()).find(({ id }) => id === 1)?.articleCount).toBe(1);
  await expect(deleteChannel(1)).rejects.toMatchObject({ status: 409 });
  await updateArticle(1, { channelId: 2 });
  await deleteChannel(1);
  expect((await getChannels()).map(({ id }) => id)).toEqual([2, 3]);
});

it('rejects new disabled associations while keeping existing articles editable and filterable', async () => {
  const channel = await createChannel('动态频道');
  const values = { title: '动态文章', content: '正文', channelId: channel.id };
  const article = await createArticle(values);
  await updateChannel(channel.id, { name: '更新后的频道', enabled: false });
  expect((await getArticle(article.id)).channelId).toBe(channel.id);
  await expect(createArticle(values)).rejects.toMatchObject({
    status: 422,
    fieldErrors: { channelId: ['该频道已禁用，请选择其他频道'] },
  });
  await expect(updateArticle(1, { channelId: channel.id })).rejects.toMatchObject({ status: 422 });
  await expect(createArticle({ ...values, channelId: 99 })).rejects.toMatchObject({ status: 422 });
  await expect(
    updateArticle(article.id, { ...values, content: '继续编辑' }),
  ).resolves.toMatchObject({
    channelId: channel.id,
    content: '继续编辑',
  });
  const id = article.id;
  await performArticleAction({ id, action: 'submit' });
  await performArticleAction({ id, action: 'approve', reviewRound: 1 });
  await performArticleAction({ id, action: 'archive' });
  await performArticleAction({ id, action: 'submit' });
  expect(await performArticleAction({ id, action: 'approve', reviewRound: 2 })).toMatchObject({
    status: 'published',
  });
  const list = await getArticles({ ...DEFAULT_ARTICLE_PARAMS, channelId: channel.id });
  expect(list.items.map(({ id }) => id)).toEqual([article.id]);
  expect((await getArticleStats()).byChannel).toContainEqual({ channelId: channel.id, count: 1 });
  await updateChannel(channel.id, { enabled: true });
  await expect(createArticle(values)).resolves.toMatchObject({ channelId: channel.id });
});
