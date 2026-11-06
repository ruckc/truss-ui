export type ToastIntent = 'primary' | 'success' | 'warning' | 'danger';
export type Toast = { id: number; intent: ToastIntent; message: string; timeout: number };

class ToastStore {
	items = $state<Toast[]>([]);
	#next = 1;

	/** Show a toast. `timeout: 0` keeps it until dismissed. Returns its id. */
	push(message: string, opts: { intent?: ToastIntent; timeout?: number } = {}) {
		const toast: Toast = { id: this.#next++, intent: opts.intent ?? 'primary', message, timeout: opts.timeout ?? 5000 };
		this.items.push(toast);
		if (toast.timeout > 0) setTimeout(() => this.dismiss(toast.id), toast.timeout);
		return toast.id;
	}
	success = (message: string, timeout?: number) => this.push(message, { intent: 'success', timeout });
	warning = (message: string, timeout?: number) => this.push(message, { intent: 'warning', timeout });
	danger = (message: string, timeout?: number) => this.push(message, { intent: 'danger', timeout });
	dismiss(id: number) {
		this.items = this.items.filter((t) => t.id !== id);
	}
}

export const toasts = new ToastStore();
