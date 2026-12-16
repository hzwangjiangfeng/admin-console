import { isRole } from '../constants/permissions';
import { parseArticleId } from './articles/listParams';

export function userParams(search: URLSearchParams) {
  const role = search.get('role');
  const status = search.get('status');
  return {
    keyword: search.get('keyword')?.trim() || undefined,
    role: isRole(role) ? role : undefined,
    status: status === 'active' || status === 'disabled' ? status : undefined,
    page: parseArticleId(search.get('page')) ?? 1,
    pageSize: parseArticleId(search.get('pageSize')) ?? 10,
  } as const;
}
