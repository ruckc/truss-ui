/**
 * Caret-safe input masks. Every mask here is "format the significant characters": the characters the user typed that
 * count (digits, letters) are extracted from the edited text, formatted, and the caret is put back after the same
 * number of significant characters it followed before, so typing, pasting and deleting in the middle of a formatted
 * value never throws the caret to the end. Pure functions plus an attachment (`maskInput`) and its action form (`mask`);
 * nothing is logged or stored.
 */

import { fromAction, type Attachment } from 'svelte/attachments';

/** Formatted text and where the caret goes in it. */
export type Caret = { text: string; caret: number };

/** Which edit produced the text, so a deleted separator removes the character beside it instead of doing nothing. */
export type EditDirection = 'back' | 'forward';

/** The significant characters of `text` (those `isSig` accepts), in order. */
export const significant = (text: string, isSig: (ch: string) => boolean): string => [...text].filter(isSig).join('');

/** Index in `formatted` just after its `count`-th significant character (0 when `count` is 0). */
export function caretAfter(formatted: string, count: number, isSig: (ch: string) => boolean): number {
	if (count <= 0) return 0;
	let seen = 0;
	for (let i = 0; i < formatted.length; i++) {
		if (isSig(formatted[i]) && ++seen === count) return i + 1;
	}
	return formatted.length;
}

/**
 * Re-formats an edited `text` with the caret at `caret`. `format` receives only the significant characters and returns
 * the display text (which may drop the ones that do not fit). With `prev` (the text before the edit) and `dir`, an edit that
 * only removed a separator removes the significant character before (`back`) or after (`forward`) it too, so Backspace over
 * the space in "(555) 123" still deletes.
 */
export function reformat(text: string, caret: number, format: (sig: string) => string, isSig: (ch: string) => boolean, prev?: string, dir?: EditDirection): Caret {
	let sig = significant(text, isSig);
	let before = significant(text.slice(0, caret), isSig).length;
	if (prev !== undefined && dir && text.length < prev.length && sig === significant(prev, isSig)) {
		if (dir === 'back' && before > 0) { sig = sig.slice(0, before - 1) + sig.slice(before); before--; }
		else if (dir === 'forward' && before < sig.length) sig = sig.slice(0, before) + sig.slice(before + 1);
	}
	const out = format(sig);
	// the formatter may have dropped characters that did not fit
	const kept = significant(out, isSig).length;
	return { text: out, caret: caretAfter(out, Math.min(before, kept), isSig) };
}

const KINDS: Record<string, (ch: string) => boolean> = {
	'9': (ch) => ch >= '0' && ch <= '9',
	a: (ch) => /^\p{L}$/u.test(ch),
	'*': (ch) => /^[\p{L}\p{N}]$/u.test(ch)
};

/** A compiled pattern: its slots (an input slot has a `kind`, a separator only `lit`) and the number of input slots. */
export type MaskPattern = { slots: { kind: string | null; lit: string }[]; size: number };

/** Compiles a pattern: `9` is a digit, `a` a letter, `*` a letter or digit; every other character is a literal separator, `\` escapes the next one. Separators should not be letters or digits. */
export function compileMask(pattern: string): MaskPattern {
	const slots: MaskPattern['slots'] = [];
	for (let i = 0; i < pattern.length; i++) {
		const ch = pattern[i];
		if (ch === '\\' && i + 1 < pattern.length) slots.push({ kind: null, lit: pattern[++i] });
		else if (ch in KINDS) slots.push({ kind: ch, lit: ch });
		else slots.push({ kind: null, lit: ch });
	}
	return { slots, size: slots.filter((s) => s.kind).length };
}

/** Characters a user can type into a slot, as opposed to separators. */
const typed = (ch: string) => /^[\p{L}\p{N}]$/u.test(ch);

/** The result of masking: display text, caret, the entered characters without separators, and whether every slot is filled. */
export type Masked = Caret & { raw: string; complete: boolean };

/**
 * Applies a pattern mask to `text`: input a slot does not accept is skipped, separators are inserted only before the character that follows them
 * (no trailing separator while typing) and extra input is dropped. `prev` and `dir` are for {@link reformat}.
 */
export function applyMask(text: string, pattern: string | MaskPattern, caret = text.length, prev?: string, dir?: EditDirection): Masked {
	const mask = typeof pattern === 'string' ? compileMask(pattern) : pattern;
	const format = (sig: string) => {
		let out = '';
		let si = 0;
		let lits = '';
		for (const s of mask.slots) {
			if (!s.kind) { lits += s.lit; continue; }
			while (si < sig.length && !KINDS[s.kind](sig[si])) si++;
			if (si >= sig.length) break;
			out += lits + sig[si++];
			lits = '';
		}
		return out;
	};
	const r = reformat(text, caret, format, typed, prev, dir);
	const raw = significant(r.text, typed);
	return { ...r, raw, complete: raw.length >= mask.size };
}

/** Options of the {@link maskInput} attachment and the {@link mask} action. */
export type MaskOptions = {
	/** The pattern (`9` digit, `a` letter, `*` either; anything else is a separator). */
	pattern: string;
	/** Called with the masked result after every edit. */
	onmask?: (m: Masked) => void;
};

/**
 * The action form of {@link maskInput}: masks a text `<input>` as the user types, pastes or deletes, keeping the caret where
 * they were typing (`<input use:mask={{ pattern: '99/99/9999' }} />`). It also masks the initial value. Svelte 5.63 deprecates
 * actions in favour of attachments; this stays exported, unchanged, for apps that still use `use:mask`.
 * @deprecated Use the {@link maskInput} attachment: `<input {@attach maskInput(() => ({ pattern: '99/99/9999' }))} />`.
 */
export function mask(node: HTMLInputElement, options: MaskOptions) {
	let opts = options;
	let compiled = compileMask(opts.pattern);
	let prev = '';
	const run = (e?: Event) => {
		const t = (e as InputEvent | undefined)?.inputType;
		const dir: EditDirection | undefined = t === 'deleteContentBackward' ? 'back' : t === 'deleteContentForward' ? 'forward' : undefined;
		const at = node.selectionStart; // null on input types that have no selection (email, number)
		const m = applyMask(node.value, compiled, at ?? node.value.length, prev, dir);
		if (node.value !== m.text) node.value = m.text;
		if (at !== null && document.activeElement === node) node.setSelectionRange(m.caret, m.caret);
		prev = m.text;
		opts.onmask?.(m);
	};
	node.addEventListener('input', run);
	run();
	return {
		update(next: MaskOptions) { opts = next; compiled = compileMask(next.pattern); run(); },
		destroy() { node.removeEventListener('input', run); }
	};
}

/**
 * An attachment that masks a text `<input>` as the user types, pastes or deletes, keeping the caret where they were typing
 * (`<input {@attach maskInput(() => ({ pattern: '99/99/9999' }))} />`). It also masks the initial value. `get` is read
 * reactively: when the options it returns change (a new object, or a field of a `$state` object edited in place), the pattern is
 * recompiled and the value re-masked, without re-attaching.
 */
export function maskInput(get: () => MaskOptions): Attachment<HTMLInputElement> {
	// Spreading reads every field, so an in-place edit of a $state options object is tracked and reaches `update`.
	return fromAction(mask, () => ({ ...get() }));
}
