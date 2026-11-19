/** Pure helpers behind `PasswordInput`. */

export type PasswordStrength = { /** 0 (empty or trivial) to 4 (strong). */ score: 0 | 1 | 2 | 3 | 4; label: string };

const LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const;

/**
 * A rough strength estimate from length and character variety, with a cap for a password of one or two distinct characters.
 * It is a hint for the person typing, not a security check: enforce the real policy on the server.
 */
export function passwordStrength(password: string): PasswordStrength {
	if (!password) return { score: 0, label: LABELS[0] };
	const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
	let points = (password.length >= 8 ? 1 : 0) + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0) + (classes >= 3 ? 1 : 0) + (classes >= 2 ? 1 : 0);
	if (new Set(password).size <= 2) points = Math.min(points, 1);
	const score = Math.max(0, Math.min(4, points - 1)) as PasswordStrength['score'];
	return { score, label: LABELS[score] };
}
