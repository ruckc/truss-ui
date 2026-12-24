import { untrack } from 'svelte';
import { DEV } from 'esm-env';
import { matches, parseSequence, type Combo } from './keys.js';

export type HotkeyOptions = {
	/** Where the binding is live. `'global'` (default) is suppressed while a modal scope is on top (see `hotkeys.pushScope`). */
	scope?: string;
	/** Fire even while the user is typing in an input, textarea, select or contenteditable element. Off by default. */
	allowInInput?: boolean;
	/** Human-readable label; bindings with one are listed by `<ShortcutSheet>`. */
	description?: string;
	/** Heading to list the shortcut under in `<ShortcutSheet>`. */
	group?: string;
	/** Checked on every key press; return false to leave the binding inactive. */
	when?: () => boolean;
	/** Call `preventDefault()` on the event when the binding fires. Default true. */
	preventDefault?: boolean;
};

export type Hotkey = Required<Pick<HotkeyOptions, 'scope' | 'allowInInput' | 'preventDefault'>> &
	Pick<HotkeyOptions, 'description' | 'group' | 'when'> & {
		id: number;
		/** The shortcut as registered, e.g. `mod+k` or `g h`. */
		shortcut: string;
		steps: Combo[];
		handler: (e: KeyboardEvent) => void;
	};

/** How long a sequence waits for its next key. */
const SEQUENCE_TIMEOUT = 1000;
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);
type Snap = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;
const snap = (e: KeyboardEvent): Snap => ({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey });

/**
 * Whether keystrokes from this element are text entry: a text field, a contenteditable, an element with `role="textbox"`,
 * an EditContext host (`element.editContext`), anything inside a Monaco editor (0.57 types into a
 * `div.native-edit-context[role=textbox]`, not a textarea), or anything inside an element marked `data-typing`.
 */
export function isTyping(t: EventTarget | null): boolean {
	if (!(t instanceof HTMLElement)) return false;
	if (t.isContentEditable || (t as HTMLElement & { editContext?: unknown }).editContext) return true;
	if (t.closest('[role="textbox"], .monaco-editor, [data-typing]')) return true;
	if (t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return true;
	return t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(t.type);
}

/**
 * The single keyboard shortcut registry. One `keydown` listener on `window` is installed when the first binding is registered
 * and removed with the last. Safe to import during SSR: nothing touches `window` until `register` runs in the browser.
 */
class HotkeyStore {
	/** Every live binding, in registration order. */
	bindings = $state.raw<Hotkey[]>([]);
	/** Modal scopes, innermost last. Empty means only `'global'` bindings are live. */
	scopes = $state.raw<string[]>([]);
	#next = 1;
	#buffer: Snap[] = [];
	#timer: ReturnType<typeof setTimeout> | undefined;
	#installed = false;

	/** The scope currently receiving shortcuts. */
	get scope(): string { return this.scopes[this.scopes.length - 1] ?? 'global'; }

	/** Bindings that have a description, for display (`<ShortcutSheet>`). */
	get described(): Hotkey[] { return this.bindings.filter((b) => b.description); }

	/** Bind a shortcut (`mod+k`, `shift+/`, or a sequence like `g h`). Returns the function that removes it. */
	register(shortcut: string, handler: (e: KeyboardEvent) => void, o: HotkeyOptions = {}): () => void {
		const steps = parseSequence(shortcut);
		if (!steps.length || steps.some((s) => !s.key)) throw new Error(`Invalid shortcut: "${shortcut}"`);
		const b: Hotkey = { id: this.#next++, shortcut, steps, handler, scope: o.scope ?? 'global', allowInInput: o.allowInInput ?? false, preventDefault: o.preventDefault ?? true, description: o.description, group: o.group, when: o.when };
		const key = JSON.stringify(steps);
		// register/pushScope are called from effects: reading the lists they then write must not subscribe the caller
		const cur = untrack(() => this.bindings);
		if (isDev() && cur.some((x) => x.scope === b.scope && JSON.stringify(x.steps) === key))
			console.warn(`[truss] shortcut "${shortcut}" is already bound in scope "${b.scope}"; the most recent binding wins.`);
		this.bindings = [...cur, b];
		this.#install();
		return () => {
			this.bindings = untrack(() => this.bindings).filter((x) => x !== b);
			if (!this.bindings.length) this.#uninstall();
		};
	}

	/** Make `name` the active scope (for a modal, say): `'global'` bindings pause until the returned function is called. */
	pushScope(name: string): () => void {
		this.scopes = [...untrack(() => this.scopes), name];
		return () => {
			const cur = untrack(() => this.scopes);
			const i = cur.lastIndexOf(name);
			if (i >= 0) this.scopes = cur.filter((_, j) => j !== i);
		};
	}

	#install() {
		if (this.#installed || typeof window === 'undefined') return;
		window.addEventListener('keydown', this.#onKey);
		this.#installed = true;
	}
	#uninstall() {
		if (!this.#installed) return;
		window.removeEventListener('keydown', this.#onKey);
		this.#installed = false;
		this.#reset();
	}
	#reset() { clearTimeout(this.#timer); this.#buffer = []; }

	#onKey = (e: KeyboardEvent) => {
		if (e.isComposing || e.repeat || MODIFIER_KEYS.has(e.key)) return;
		const typing = isTyping(e.target);
		const scope = this.scope;
		const live = this.bindings.filter((b) => b.scope === scope && (!typing || b.allowInInput) && (!b.when || b.when()));
		const candidates = (buf: Snap[]) => live.filter((b) => b.steps.length >= buf.length && buf.every((s, i) => matches(s, b.steps[i])));
		let buf = [...this.#buffer, snap(e)];
		let found = candidates(buf);
		if (!found.length && this.#buffer.length) { buf = [snap(e)]; found = candidates(buf); } // a stray key restarts the sequence
		clearTimeout(this.#timer);
		const exact = found.filter((b) => b.steps.length === buf.length);
		if (exact.length) {
			this.#buffer = [];
			const b = exact[exact.length - 1];
			if (b.preventDefault) e.preventDefault();
			b.handler(e);
		} else if (found.length) {
			this.#buffer = buf;
			this.#timer = setTimeout(() => (this.#buffer = []), SEQUENCE_TIMEOUT);
		} else this.#buffer = [];
	};
}

const isDev = () => DEV;

export const hotkeys = new HotkeyStore();
