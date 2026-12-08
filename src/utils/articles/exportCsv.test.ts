import { expect, it } from 'vitest';
import { makeArticle } from '../../test/fixtures';
import { channelStore } from '../../mocks/data/channels';
import { createArticlesCsv, getArticleExportFilename } from './exportCsv';

it('exports the list fields with localized values and preserves CSV special characters', () => {
  const article = makeArticle({
    id: 7,
    title: '文章, "引号"\n第二行',
    channelId: 2,
    status: 'published',
    content: '正文不导出',
  });
  const created = new Date(article.createdAt).toLocaleString('zh-CN', { hour12: false });
  const updated = new Date(article.updatedAt).toLocaleString('zh-CN', { hour12: false });

  const channels = channelStore.channels.map((channel) =>
    channel.id === 2 ? { ...channel, name: '产品设计' } : channel,
  );
  expect(createArticlesCsv([article], channels)).toBe(
    '"文章 ID","文章标题","所属频道","状态","创建时间","更新时间"\r\n' +
      `"7","文章, ""引号""\n第二行","产品设计","已发布","${created}","${updated}"`,
  );
});

it.each(['=1+1', '+123', '-123', '@标题', ' ＝1+1', '\t标题', '\r\n标题'])(
  'adds an Excel text prefix for %j without changing the remaining title',
  (title) => {
    expect(createArticlesCsv([makeArticle({ title })], channelStore.channels)).toContain(
      `,"\t${title}",`,
    );
  },
);

it('uses the local calendar date in the filename', () => {
  expect(getArticleExportFilename(new Date(2026, 10, 2, 0, 30))).toBe('articles_2026-11-02.csv');
});
