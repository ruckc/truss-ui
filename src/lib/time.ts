import { pad } from './date.js';

/** Parses "14:30", "1430", "2:30 pm", "9a", "7" into a 24h "HH:MM" string, or null. */
export function parseTime(text: string): string | null {
	const m = /^(\d{1,2})(?::?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i.exec(text.trim());
	if (!m) return null;
	let h = +m[1];
	const min = +(m[2] ?? 0);
	const ap = m[3]?.toLowerCase();
	if (min > 59) return null;
	if (ap) {
		if (h < 1 || h > 12) return null;
		h = (h % 12) + (ap === 'p' ? 12 : 0);
	} else if (h > 23) return null;
	return `${pad(h)}:${pad(min)}`;
}

export function formatTime(value: string, hour12: boolean): string {
	if (!hour12) return value;
	const [h, m] = value.split(':').map(Number);
	return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

export const splitTime = (value?: string) => {
	const [h, m] = (value ?? '00:00').split(':').map(Number);
	return { h, m };
};
