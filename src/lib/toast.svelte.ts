import { labelFor } from './labels.js';

/** The built-in text of the toasts a helper raises. `Toaster`'s `labels.undo` is the same key, read from `configureLabels` (a helper has no component context). */
export const TOAST_DEFAULTS = { undo: 'Undo' };

export type ToastIntent = 'primary' | 'success' | 'warning' | 'danger';
export type ToastAction = {
	label: string;
	/** May return a Promise: the toast then stays up, busy (Undo disabled), until it settles. A rejection shows an error toast. */
	run: () => unknown;
	/** Text of the error toast shown when `run` rejects. Defaults to the error's message. */
	errorMessage?: (error: unknown) => string;
};
/** `busy` is set while an async `run` (of `undoable`) or action is in flight. */
export type Toast = { id: number; intent: ToastIntent; message: string; timeout: number; action?: ToastAction; busy?: boolean };
export type UndoableOptions = {
	message: string;
	/** Runs now. May return a Promise: the toast shows a busy state until it settles, and becomes an error toast if it rejects. */
	run: () => unknown;
	/** Called by the Undo button. May return a Promise: the toast stays busy until it settles, and an error toast follows a rejection. */
	undo: () => unknown;
	/** Auto-dismiss delay once `run` has finished. Default 8000. */
	timeout?: number;
	intent?: ToastIntent;
	/** Text of the error toast when `run` or `undo` rejects. Defaults to the error's message. */
	errorMessage?: (error: unknown) => string;
};

const thenable = (v: unknown): v is PromiseLike<unknown> => typeof (v as { then?: unknown } | null | undefined)?.then === 'function';

const errorText = (e: unknown, custom?: (e: unknown) => string) => custom?.(e) ?? (e instanceof Error ? e.message : String(e));

type Timer = { handle?: ReturnType<typeof setTimeout>; remaining: number; started: number };

class ToastStore {
	items = $state<Toast[]>([]);
	#next = 1;
	#timers = new Map<number, Timer>();

	/**
	 * Show a toast. `timeout: 0` keeps it until dismissed. `action` adds a button that runs its
	 * `run` callback and dismisses the toast. Returns its id.
	 */
	push(message: string, opts: { intent?: ToastIntent; timeout?: number; action?: ToastAction } = {}) {
		const toast: Toast = { id: this.#next++, intent: opts.intent ?? 'primary', message, timeout: opts.timeout ?? 5000, action: opts.action };
		this.items.push(toast);
		if (toast.timeout > 0) this.#arm(toast.id, toast.timeout);
		return toast.id;
	}
	success = (message: string, timeout?: number) => this.push(message, { intent: 'success', timeout });
	warning = (message: string, timeout?: number) => this.push(message, { intent: 'warning', timeout });
	danger = (message: string, timeout?: number) => this.push(message, { intent: 'danger', timeout });

	/**
	 * Run `run()` now and show a toast with an Undo action that calls `undo()` if pressed before
	 * the toast times out. Returns its id, immediately.
	 *
	 * `run` and `undo` may be async. While an async `run` is in flight the toast is shown at once with
	 * `aria-busy`, a spinner and a disabled Undo button, and does not time out; when it resolves the
	 * timeout starts. If it rejects the toast is replaced by a danger toast with the error message
	 * (see `errorMessage`). A rejecting `undo` likewise dismisses the toast and shows an error toast.
	 * Synchronous callers behave exactly as before. Use `undoableAsync` to await the outcome.
	 */
	undoable(o: UndoableOptions): number {
		return this.#undoable(o).id;
	}

	/** Like `undoable`, but returns a promise of whether `run` succeeded (`false` after its error toast). Never rejects. */
	async undoableAsync(o: UndoableOptions): Promise<boolean> {
		return this.#undoable(o).done;
	}

	#undoable({ message, run, undo, timeout = 8000, intent = 'primary', errorMessage }: UndoableOptions) {
		const action: ToastAction = { label: labelFor('Toaster', 'undo', TOAST_DEFAULTS.undo), run: undo, errorMessage };
		const r = run();
		if (!thenable(r)) return { id: this.push(message, { intent, timeout, action }), done: Promise.resolve(true) };
		const id = this.push(message, { intent, timeout: 0, action });
		this.#busy(id, true);
		const done = Promise.resolve(r).then(
			() => {
				if (this.#busy(id, false)) {
					const t = this.items.find((x) => x.id === id)!;
					t.timeout = timeout;
					if (timeout > 0) this.#arm(id, timeout);
				}
				return true;
			},
			(e) => {
				this.dismiss(id);
				this.danger(errorText(e, errorMessage), 8000);
				return false;
			}
		);
		return { id, done };
	}

	/**
	 * Press a toast's action: runs it, then dismisses the toast. When the action returns a promise the
	 * toast stays up, busy, until it settles; a rejection dismisses it and shows an error toast.
	 */
	runAction(id: number) {
		const action = this.items.find((x) => x.id === id)?.action;
		const r = action?.run();
		if (!thenable(r)) return this.dismiss(id);
		this.pause(id);
		this.#busy(id, true);
		Promise.resolve(r).then(
			() => this.dismiss(id),
			(e) => {
				this.dismiss(id);
				this.danger(errorText(e, action?.errorMessage), 8000);
			}
		);
	}

	#busy(id: number, busy: boolean) {
		const t = this.items.find((x) => x.id === id);
		if (!t) return false;
		t.busy = busy;
		return true;
	}

	/** Stop the auto-dismiss timer, remembering the time that is left. No-op if not timed or already paused. */
	pause(id: number) {
		const t = this.#timers.get(id);
		if (!t?.handle) return;
		clearTimeout(t.handle);
		t.handle = undefined;
		t.remaining -= Date.now() - t.started;
	}

	/** Restart the auto-dismiss timer with the time that was left when it was paused. */
	resume(id: number) {
		const t = this.#timers.get(id);
		if (!t || t.handle || this.items.find((x) => x.id === id)?.busy) return;
		t.started = Date.now();
		t.handle = setTimeout(() => this.dismiss(id), Math.max(0, t.remaining));
	}

	dismiss(id: number) {
		const t = this.#timers.get(id);
		if (t?.handle) clearTimeout(t.handle);
		this.#timers.delete(id);
		this.items = this.items.filter((x) => x.id !== id);
	}

	#arm(id: number, ms: number) {
		const timer: Timer = { remaining: ms, started: Date.now() };
		timer.handle = setTimeout(() => this.dismiss(id), ms);
		this.#timers.set(id, timer);
	}
}

export const toasts = new ToastStore();
