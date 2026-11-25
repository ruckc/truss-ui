/** Pure helpers behind `PasswordInput`. */
import { labelFor } from './labels.js';

export type PasswordStrength = { /** 0 (empty or trivial) to 4 (strong). */ score: 0 | 1 | 2 | 3 | 4; label: string };

const STRENGTH_DEFAULTS = { level: (score: PasswordStrength['score']): string => (['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const)[score] };
/** The default words of the strength labels (`PasswordInput`'s `labels.level`). */
export const defaultStrengthLevel = STRENGTH_DEFAULTS.level;

/**
 * A rough strength estimate from length and character variety, with a cap for a password of one or two distinct characters.
 * It is a hint for the person typing, not a security check: enforce the real policy on the server.
 * `level` names a score (the app-wide `PasswordStrength` label `level` by default: "Too weak" to "Strong"); `PasswordInput` passes its own.
 */
export function passwordStrength(password: string, level: (score: PasswordStrength['score']) => string = labelFor('PasswordStrength', 'level', STRENGTH_DEFAULTS.level)): PasswordStrength {
	if (!password) return { score: 0, label: level(0) };
	const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
	let points = (password.length >= 8 ? 1 : 0) + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0) + (classes >= 3 ? 1 : 0) + (classes >= 2 ? 1 : 0);
	if (new Set(password).size <= 2) points = Math.min(points, 1);
	const score = Math.max(0, Math.min(4, points - 1)) as PasswordStrength['score'];
	return { score, label: level(score) };
}
