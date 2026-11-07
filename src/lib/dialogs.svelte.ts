export type DialogIntent = 'primary' | 'warning' | 'danger';
export type DialogKind = 'alert' | 'confirm' | 'prompt';

type Base = {
	/** Heading shown in the dialog header. Defaults to "Notice", "Confirm" or "Input". */
	title?: string;
	intent?: DialogIntent;
	/** Label of the confirming button. Defaults to "OK". */
	okLabel?: string;
};
export type AlertOptions = Base;
type Dismissable = Base & {
	/** Label of the dismissing button. Defaults to "Cancel". */
	cancelLabel?: string;
};
export type ConfirmOptions = Dismissable & {
	/**
	 * Work to do on OK. May return a Promise: the dialog then stays open with OK busy, and Cancel, Escape, the close
	 * button and a backdrop click disabled, until it settles. If it throws or rejects, the dialog stays open and shows
	 * the error inline so the user can retry or cancel. On success the dialog closes and `confirm` resolves `true`.
	 */
	onconfirm?: () => unknown;
};
export type PromptOptions = Dismissable & {
	/** Like `confirm`'s `onconfirm`, receiving the (validated) value; on success `prompt` resolves that value. */
	onconfirm?: (value: string) => unknown;
	/** Label above the field. */
	label?: string;
	defaultValue?: string;
	placeholder?: string;
	type?: 'text' | 'password' | 'email' | 'url' | 'number' | 'tel';
	/** Use a multi-line field (Ctrl/Cmd+Enter submits). */
	multiline?: boolean;
	/** Return an error message to keep the dialog open, or nothing when the value is acceptable. */
	validate?: (value: string) => string | null | undefined | false | void;
};

export type DialogRequest = {
	id: number;
	kind: DialogKind;
	message: string;
	title: string;
	intent: DialogIntent;
	okLabel: string;
	cancelLabel: string;
	label?: string;
	defaultValue?: string;
	placeholder?: string;
	type?: PromptOptions['type'];
	multiline?: boolean;
	validate?: PromptOptions['validate'];
	onconfirm?: (value: string) => unknown;
	resolve: (value: any) => void;
};

const titles = { alert: 'Notice', confirm: 'Confirm', prompt: 'Input' } as const;

/**
 * Promise-based replacements for the browser's `alert()`, `confirm()` and `prompt()`.
 * Requests are shown one at a time, in order, by a single `<DialogHost />`.
 */
class DialogStore {
	queue = $state<DialogRequest[]>([]);
	#next = 1;

	/** The request currently on screen. */
	get current(): DialogRequest | undefined {
		return this.queue[0];
	}

	#ask<T>(kind: DialogKind, message: string, o: PromptOptions): Promise<T> {
		return new Promise<T>((resolve) => {
			this.queue.push({
				...o,
				id: this.#next++,
				kind,
				message,
				title: o.title ?? titles[kind],
				intent: o.intent ?? 'primary',
				okLabel: o.okLabel ?? 'OK',
				cancelLabel: o.cancelLabel ?? 'Cancel',
				resolve
			});
		});
	}

	/** Show a message; resolves when it is acknowledged (or dismissed). */
	alert(message: string, opts: AlertOptions = {}): Promise<void> {
		return this.#ask<void>('alert', message, opts);
	}
	/**
	 * Ask a yes/no question; resolves `true` on OK and `false` on Cancel, Escape or backdrop click.
	 * With `onconfirm` the work runs before the dialog closes (see `ConfirmOptions`).
	 */
	confirm(message: string, opts: ConfirmOptions = {}): Promise<boolean> {
		return this.#ask<boolean>('confirm', message, opts);
	}
	/** Ask for text; resolves the entered string on OK and `null` on Cancel, Escape or backdrop click. */
	prompt(message: string, opts: PromptOptions = {}): Promise<string | null> {
		return this.#ask<string | null>('prompt', message, opts);
	}

	/** Resolve a request and move on to the next one. Used by `<DialogHost />`; safe to call twice. */
	settle(id: number, value: unknown) {
		const r = this.queue.find((q) => q.id === id);
		if (!r) return;
		this.queue = this.queue.filter((q) => q.id !== id);
		r.resolve(value);
	}
	/** Dismiss every pending dialog as if cancelled. */
	clear() {
		for (const r of [...this.queue]) this.settle(r.id, r.kind === 'confirm' ? false : r.kind === 'prompt' ? null : undefined);
	}
}

export const dialogs = new DialogStore();
