export type ReviewGrade = 'again' | 'known';
export interface ReviewItem {
  label: string;
  date: string;
  step: number;
  due: number;
}

const intervals = [0, 1, 3, 7, 14, 30];
export const reviewPrefix = 'japan-it-ai-daily:review:v1:';
export const reviewDay = (now = Date.now()) => Math.floor((now + 9 * 3600000) / 86400000);

export function gradeReview(previous: ReviewItem | undefined, grade: ReviewGrade, label: string, date: string, today: number): ReviewItem {
  // Repeated clicks before a scheduled review cannot advance the interval.
  if (grade === 'known' && previous && previous.due > today) return previous;
  const step = grade === 'again' ? 0 : Math.min((previous?.step ?? 0) + 1, intervals.length - 1);
  return { label, date, step, due: today + intervals[step] };
}

export function readReviews(storage: Storage) {
  const items = new Map<string, ReviewItem>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(reviewPrefix)) continue;
    try {
      const item = JSON.parse(storage.getItem(key) ?? 'null');
      if (item && typeof item.label === 'string' && typeof item.date === 'string'
        && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isSafeInteger(item.due)
        && Number.isInteger(item.step) && item.step >= 0 && item.step < intervals.length) {
        items.set(key.slice(reviewPrefix.length), item);
      }
    } catch {
      // A damaged entry must not block the rest of the queue.
    }
  }
  return items;
}

export function dueReviews(items: Map<string, ReviewItem>, today: number) {
  return [...items.entries()]
    .filter(([, item]) => item.due <= today)
    .sort(([, a], [, b]) => Number(a.step > 0) - Number(b.step > 0) || a.due - b.due || a.label.localeCompare(b.label, 'ja'));
}
