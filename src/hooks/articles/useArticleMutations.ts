import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  performArticleAction,
  createArticle,
  updateArticle,
  deleteArticle,
} from '../../api/articles.api';
import type {
  ArticleActionInput,
  Article,
  CreateArticleInput,
  UpdateArticleInput,
} from '../../types/articles';
import type { ApiError } from '../../lib/apiError';
import { articleKeys } from './articleKeys';
import { invalidateChannelList } from '../channels/useChannelMutations';

function invalidateArticleListsAndStats(client: QueryClient) {
  void client.invalidateQueries({ queryKey: articleKeys.lists() }).catch(() => {});
  void client.invalidateQueries({ queryKey: articleKeys.stats(), exact: true }).catch(() => {});
}

function removeArticleCache(client: QueryClient, id: number) {
  client.removeQueries({ queryKey: articleKeys.detail(id), exact: true });
  client.removeQueries({ queryKey: articleKeys.reviewRecords(id), exact: true });
}

export function useArticleActionMutation() {
  const client = useQueryClient();
  return useMutation<Article, ApiError, ArticleActionInput>({
    mutationFn: performArticleAction,
    onSettled: (_, error, { id }) => {
      if (error && error.status !== 409) return;
      invalidateArticleListsAndStats(client);
      void client.invalidateQueries({ queryKey: articleKeys.detail(id) });
      void client.invalidateQueries({ queryKey: articleKeys.reviewRecords(id) });
    },
  });
}

export function useCreateArticleMutation() {
  const client = useQueryClient();
  return useMutation<Article, ApiError, CreateArticleInput>({
    mutationFn: createArticle,
    onSuccess: () => {
      invalidateArticleListsAndStats(client);
      invalidateChannelList(client);
    },
  });
}
export function useUpdateArticleMutation() {
  const client = useQueryClient();
  return useMutation<Article, ApiError, { id: number; input: UpdateArticleInput }>({
    mutationFn: (v) => updateArticle(v.id, v.input),
    onSuccess: (_, v) => {
      invalidateArticleListsAndStats(client);
      if (v.input.channelId !== undefined) invalidateChannelList(client);
      void client
        .invalidateQueries({ queryKey: articleKeys.detail(v.id), exact: true })
        .catch(() => {});
    },
  });
}
export function useDeleteArticleMutation() {
  const client = useQueryClient();
  return useMutation<void, ApiError, number>({
    mutationFn: deleteArticle,
    onSuccess: (_, id) => {
      removeArticleCache(client, id);
      invalidateArticleListsAndStats(client);
      invalidateChannelList(client);
    },
  });
}

export function useDeleteArticlesMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: number[]) => {
      const deletedIds: number[] = [];
      const failedIds: number[] = [];
      for (const id of ids) {
        try {
          await deleteArticle(id);
          deletedIds.push(id);
        } catch {
          failedIds.push(id);
        }
      }
      return { deletedIds, failedIds };
    },
    onSuccess: ({ deletedIds }) => {
      for (const id of deletedIds) removeArticleCache(client, id);
      invalidateArticleListsAndStats(client);
      if (deletedIds.length > 0) invalidateChannelList(client);
    },
  });
}

export function useArchiveArticlesMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: number[]) => {
      const updatedIds: number[] = [];
      const failedIds: number[] = [];
      for (const id of ids) {
        try {
          await performArticleAction({ id, action: 'archive' });
          updatedIds.push(id);
        } catch {
          failedIds.push(id);
        }
      }
      return { updatedIds, failedIds };
    },
    onSuccess: ({ updatedIds }) => {
      for (const id of updatedIds) {
        void client
          .invalidateQueries({ queryKey: articleKeys.detail(id), exact: true })
          .catch(() => {});
      }
      invalidateArticleListsAndStats(client);
    },
  });
}
