export const ARTICLE_TIME_ZONE = '+08:00';

const calendarDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: ARTICLE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function articleToday() {
  return calendarDate.format(new Date());
}

export function articleDayStart(date: string) {
  return new Date(`${date}T00:00:00${ARTICLE_TIME_ZONE}`);
}

export function articleMonthRange(month: string) {
  const startDate = month + '-01';
  const lastDay = new Date(startDate + 'T00:00:00Z');
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  return { dateField: 'createdAt', startDate, endDate: lastDay.toISOString().slice(0, 10) };
}
