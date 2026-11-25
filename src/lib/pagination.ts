/** Pure helpers behind `Pagination`. */
import { labelFor } from './labels.js';

/** A page number, or `'gap'` where pages are left out (rendered as an ellipsis). */
export type PageItem = number | 'gap';

/**
 * The page buttons to show for `page` of `count` (1-based): the first and last `boundary` pages, `siblings` pages either side of the
 * current one, and a gap between them. A gap that would hide a single page shows that page instead, so the list never gets longer by gapping.
 */
export function pageItems(page: number, count: number, siblings = 1, boundary = 1): PageItem[] {
	const last = Math.max(1, Math.floor(count));
	const cur = Math.min(Math.max(1, Math.floor(page)), last);
	const keep = new Set<number>();
	for (let i = 1; i <= Math.min(boundary, last); i++) keep.add(i);
	for (let i = Math.max(1, last - boundary + 1); i <= last; i++) keep.add(i);
	for (let i = Math.max(1, cur - siblings); i <= Math.min(last, cur + siblings); i++) keep.add(i);
	const out: PageItem[] = [];
	let prev = 0;
	for (const n of [...keep].sort((a, b) => a - b)) {
		if (n - prev === 2) out.push(prev + 1);
		else if (n - prev > 2) out.push('gap');
		out.push(n);
		prev = n;
	}
	return out;
}

const SUMMARY_DEFAULTS = { summary: (from: number, to: number, total: number): string => `${from}–${to} of ${total}` };
/** The default text of `Pagination`'s `labels.summary` (the item range). */
export const defaultPageSummary = SUMMARY_DEFAULTS.summary;

/** `1–10 of 123` (or what `format` makes of the range): the range of items on `page`, `0–0 of 0` when there are none. */
export function pageSummary(page: number, pageSize: number, total: number, format: (from: number, to: number, total: number) => string = labelFor('Pagination', 'summary', SUMMARY_DEFAULTS.summary)): string {
	return format(total ? (page - 1) * pageSize + 1 : 0, Math.min(page * pageSize, total), total);
}

/** The number of pages for `total` items, at least 1. */
export function pagesFor(total: number, pageSize: number): number {
	return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/** The page that still shows the first item of `page` after the page size changes from `from` to `to`. */
export function pageAfterResize(page: number, from: number, to: number): number {
	return Math.floor(((page - 1) * from) / Math.max(1, to)) + 1;
}
