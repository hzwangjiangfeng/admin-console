import { expect, it } from 'vitest';
import { makeArticle } from '../test/fixtures';
import { summarizeArticles } from './articleStats';

it('buckets creation times across Beijing month boundaries and fills months without articles', () => {
  const stats = summarizeArticles(
    [
      makeArticle({ createdAt: '2025-11-30T15:59:59.999Z' }),
      makeArticle({ createdAt: '2025-11-30T16:00:00.000Z' }),
      makeArticle({
        createdAt: '2026-11-30T15:59:59.999Z',
        updatedAt: '2026-12-01T02:00:00.000Z',
      }),
      makeArticle({ createdAt: '2026-11-30T16:00:00.000Z' }),
    ],
    new Date('2026-12-01T12:00:00.000Z'),
  );

  expect(stats.total).toBe(4);
  expect(stats.createdByMonth).toHaveLength(12);
  expect(stats.createdByMonth[0]).toEqual({ month: '2026-01', count: 0 });
  expect(stats.createdByMonth.slice(-2)).toEqual([
    { month: '2026-11', count: 1 },
    { month: '2026-12', count: 1 },
  ]);
  expect(stats.createdByMonth.slice(0, -2).every(({ count }) => count === 0)).toBe(true);
});
