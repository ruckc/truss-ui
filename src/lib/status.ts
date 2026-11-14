import type { Intent } from './types.js';

/** Common lifecycle words and the intent `Badge status` gives each. Keys are lower-case. */
export const statusIntents: Record<string, Intent> = {
	passed: 'success', succeeded: 'success', success: 'success', merged: 'success', ready: 'success', live: 'success',
	failed: 'danger', error: 'danger',
	pending: 'warning', building: 'warning', skipped: 'warning',
	open: 'primary', running: 'primary',
	closed: 'neutral', stopped: 'neutral', queued: 'neutral'
};

/** The intent for a status word: looked up case-insensitively in `map` (default `statusIntents`), `neutral` when unknown. */
export function intentOfStatus(status: string, map: Record<string, Intent> = statusIntents): Intent {
	return map[status.trim().toLowerCase()] ?? 'neutral';
}
