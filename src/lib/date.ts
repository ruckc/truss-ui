/** Dependency-free local-date helpers. Dates travel as ISO strings (YYYY-MM-DD) so they sort lexicographically. */
export const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseISO(s: string): Date | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (!m) return null;
	const d = new Date(+m[1], +m[2] - 1, +m[3]);
	return toISO(d) === s ? d : null;
}

export const today = () => toISO(new Date());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Month arithmetic that clamps the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: Date, n: number): Date {
	const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
	const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
	t.setDate(Math.min(d.getDate(), last));
	return t;
}

/** Six weeks of ISO dates covering the month, starting on `weekStart` (0 = Sunday). */
export function monthGrid(year: number, month: number, weekStart = 0): string[][] {
	const first = new Date(year, month, 1);
	const start = addDays(first, -((first.getDay() - weekStart + 7) % 7));
	return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => toISO(addDays(start, w * 7 + d))));
}

/** Accepts YYYY-MM-DD, YYYY/MM/DD and M/D/YYYY. Returns ISO or null. */
export function parseDateInput(text: string): string | null {
	const t = text.trim();
	let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
	let y: number, mo: number, d: number;
	if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
	else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) [y, mo, d] = [+m[3], +m[1], +m[2]];
	else return null;
	const iso = `${String(y).padStart(4, '0')}-${pad(mo)}-${pad(d)}`;
	return parseISO(iso) ? iso : null;
}

/** "YYYY-MM-DDTHH:MM" helpers (local, no timezone). */
export const joinDateTime = (date: string, time: string) => `${date}T${time}`;
export const splitDateTime = (v?: string) => ({ date: v?.slice(0, 10), time: v && v.length >= 16 ? v.slice(11, 16) : undefined });
