export type ToastIntent = 'primary' | 'success' | 'warning' | 'danger';
export type ToastAction = { label: string; run: () => void };
export type Toast = { id: number; intent: ToastIntent; message: string; timeout: number; action?: ToastAction };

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
	 * the toast times out. Returns its id.
	 */
	undoable({ message, run, undo, timeout = 8000, intent = 'primary' }: { message: string; run: () => void; undo: () => void; timeout?: number; intent?: ToastIntent }) {
		run();
		return this.push(message, { intent, timeout, action: { label: 'Undo', run: undo } });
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
		if (!t || t.handle) return;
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
