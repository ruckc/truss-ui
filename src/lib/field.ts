/** A validation issue as SvelteKit's remote `form()` reports it (`fields.x.issues()`); only `message` is read. */
export type FieldIssue = { message: string };

/** The text shown for a field's `issues` (all messages, joined), or `undefined` when there are none. */
export function issueText(issues?: readonly FieldIssue[]): string | undefined {
	const t = issues?.map((i) => i.message).filter(Boolean).join(' ');
	return t || undefined;
}

/** Whether an `aria-invalid` value (a boolean, or the `'true'` SvelteKit's `.as()` sets) marks the field invalid. */
export const ariaInvalid = (v: unknown): boolean => v === true || v === 'true';

/** Joins `aria-describedby` id lists, dropping empties. */
export const describe = (...ids: (string | null | undefined | false)[]): string | undefined => ids.filter(Boolean).join(' ') || undefined;
