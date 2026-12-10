export type ArticleStatus = 'draft' | 'published' | 'archived';
export interface ArticleStats {
  total: number;
  published: number;
  draft: number;
  archived: number;
  byChannel: { channelId: number; count: number }[];
  createdByMonth: { month: string; count: number }[];
}
export interface Article {
  id: number;
  title: string;
  channelId: number;
  content: string;
  coverUrl: string | null;
  status: ArticleStatus;
  createdAt: string;
  updatedAt: string;
}
export type ArticleListItem = Omit<Article, 'content'>;
export interface ArticleListResponse {
  items: ArticleListItem[];
  total: number;
}
export interface CreateArticleInput {
  title: string;
  channelId: number;
  content: string;
  coverUrl?: string | null;
}
export type UpdateArticleInput = Partial<CreateArticleInput> & { status?: ArticleStatus };
export type ArticleFormValues = CreateArticleInput & { coverUrl: string | null };
export type FieldErrors = Partial<Record<keyof ArticleFormValues, string[]>>;
export interface ApiErrorResponse {
  code: string;
  message: string;
  fieldErrors?: FieldErrors;
}
export type ArticleDateField = 'createdAt' | 'updatedAt';
export interface ArticleDateRange {
  field: ArticleDateField;
  startDate: string;
  endDate: string;
}
export interface ArticleListParams {
  page: number;
  pageSize: number;
  keyword: string;
  channelId: number | null;
  status: ArticleStatus | null;
  dateRange?: ArticleDateRange;
  sortBy: ArticleDateField;
  sortOrder: 'asc' | 'desc';
}
