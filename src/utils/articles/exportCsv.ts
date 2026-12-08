import { ARTICLE_STATUS_LABELS } from '../../constants/articleStatuses';
import { getChannelName } from '../channels';
import type { Channel } from '../../types/channels';
import type { ArticleListItem } from '../../types/articles';

function escapeCell(value: string | number) {
  const text = String(value);
  // 仅用规范化文本检测公式前缀，保留标题中的原始字符。
  const needsTextPrefix =
    typeof value === 'string' && /^[\s\p{Cc}]*[=+@-]|^\p{Cc}/u.test(text.normalize('NFKC'));
  // Excel 文本前缀保留在 CSV 中，供直接打开文件查看。
  return `"${needsTextPrefix ? '\t' : ''}${text.replaceAll('"', '""')}"`;
}

export function createArticlesCsv(
  articles: readonly ArticleListItem[],
  channels: readonly Channel[],
) {
  const headers = ['文章 ID', '文章标题', '所属频道', '状态', '创建时间', '更新时间'];
  const rows = articles.map((article) => [
    article.id,
    article.title,
    getChannelName(channels, article.channelId),
    ARTICLE_STATUS_LABELS[article.status],
    new Date(article.createdAt).toLocaleString('zh-CN', { hour12: false }),
    new Date(article.updatedAt).toLocaleString('zh-CN', { hour12: false }),
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}

export function getArticleExportFilename(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `articles_${year}-${month}-${day}.csv`;
}
