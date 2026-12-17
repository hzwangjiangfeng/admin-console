import type { ArticleStatus, ArticleReviewAction } from '../types/articles';

export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: '草稿',
  pending_review: '待审核',
  rejected: '已驳回',
  published: '已发布',
  archived: '已下架',
};
export const STATUS_OPTIONS = Object.entries(ARTICLE_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

// 传入文章状态，就能得到这篇文章允许执行哪些操作
export function getArticleRules(status: ArticleStatus) {
  const pending = status === 'pending_review';
  const editable = status === 'draft' || status === 'rejected' || status === 'archived';

  return {
    edit: editable,
    delete: editable,
    submit: status === 'draft' || status === 'archived',
    withdraw: pending,
    approve: pending,
    reject: pending,
    archive: status === 'published',
  };
}

export const ARTICLE_ACTION_PATHS = {
  submit: 'submit-review',
  withdraw: 'withdraw-review',
  approve: 'approve',
  reject: 'reject',
  archive: 'archive',
} as const;
export const REVIEW_LABELS: Record<ArticleReviewAction, string> = {
  submit: '提交审核',
  withdraw: '撤回审核',
  approve: '审核通过',
  reject: '审核驳回',
};
export function isArticleStatus(value: unknown): value is ArticleStatus {
  return typeof value === 'string' && Object.hasOwn(ARTICLE_STATUS_LABELS, value);
}
