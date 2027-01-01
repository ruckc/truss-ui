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

/**
 * Calls `fn` after a form holding `el()` was reset, once the browser and Svelte's bindings have put the reset values in (a
 * reset the app cancels calls nothing). For state a reset does not reach, such as a field's "could not parse" flag. Listens
 * on the document, so a field moved into a form later is covered. Returns the remover (return it from an `$effect`).
 */
export function onFormReset(el: () => Node | null | undefined, fn: () => void): () => void {
	const h = (e: Event) => {
		const f = e.target;
		// contains() reads a missing element (undefined) as null: false
		if (!(f instanceof HTMLFormElement) || !f.contains(el() as Node | null)) return;
		// Svelte restores bound values a microtask (or, mid-dispatch, a task) later: run after it
		setTimeout(() => setTimeout(() => { if (!e.defaultPrevented) fn(); }));
	};
	document.addEventListener('reset', h);
	return () => document.removeEventListener('reset', h);
}
