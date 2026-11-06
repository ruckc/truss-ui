export type DurationUnit = 'd' | 'h' | 'm' | 's';
export const UNIT_SECONDS: Record<DurationUnit, number> = { d: 86400, h: 3600, m: 60, s: 1 };
export const UNIT_NAMES: Record<DurationUnit, string> = { d: 'days', h: 'hours', m: 'minutes', s: 'seconds' };
const ORDER: DurationUnit[] = ['d', 'h', 'm', 's'];
const sorted = (units: DurationUnit[]) => ORDER.filter((u) => units.includes(u));

/**
 * Parses "1h 30m", "2d 3h", "90m", "1:30" (h:mm), "1:30:15" (h:mm:ss), ISO "PT1H30M".
 * A bare number counts in the smallest enabled unit. Returns seconds or null.
 */
export function parseDuration(text: string, units: DurationUnit[] = ['d', 'h', 'm']): number | null {
	const t = text.trim().toLowerCase();
	if (!t) return null;
	const iso = /^p(?:(\d+)d)?(?:t(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?)?$/.exec(t);
	if (iso && t.length > 1) return (+(iso[1] ?? 0)) * 86400 + (+(iso[2] ?? 0)) * 3600 + (+(iso[3] ?? 0)) * 60 + Math.round(+(iso[4] ?? 0));
	if (/^\d+(:\d{1,2}){1,2}$/.test(t)) {
		const p = t.split(':').map(Number);
		return p.length === 2 ? p[0] * 3600 + p[1] * 60 : p[0] * 3600 + p[1] * 60 + p[2];
	}
	if (/^\d+(\.\d+)?$/.test(t)) return Math.round(+t * UNIT_SECONDS[sorted(units).at(-1) ?? 'm']);
	if (!/^(?:\s*\d+(?:\.\d+)?\s*[dhms]\s*,?)+\s*$/.test(t)) return null;
	let total = 0;
	for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/g)) total += +m[1] * UNIT_SECONDS[m[2] as DurationUnit];
	return Math.round(total);
}

/** Splits seconds across the enabled units (largest first); remainder below the smallest unit is dropped. */
export function decompose(seconds: number, units: DurationUnit[]): Record<DurationUnit, number> {
	const out = { d: 0, h: 0, m: 0, s: 0 } as Record<DurationUnit, number>;
	let rest = Math.max(0, Math.round(seconds));
	for (const u of sorted(units)) { out[u] = Math.floor(rest / UNIT_SECONDS[u]); rest -= out[u] * UNIT_SECONDS[u]; }
	return out;
}

export function formatDuration(seconds: number, units: DurationUnit[] = ['d', 'h', 'm']): string {
	const us = sorted(units);
	const parts = decompose(seconds, us);
	const s = us.filter((u) => parts[u]).map((u) => `${parts[u]}${u}`).join(' ');
	return s || `0${us.at(-1) ?? 'm'}`;
}
